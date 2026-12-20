// src/engine/session.js — one console session: mode stack, prompt, submit/help/tab, output. [P1-08]
CT.define('engine/session', [
  'engine/tokenizer', 'engine/matcher', 'engine/help', 'engine/complete',
  'engine/errors', 'engine/line-editor', 'engine/history', 'engine/jobs', 'engine/context',
  'engine/pager', 'engine/pipe', 'engine/running-config', 'util/hash', 'model/config', 'model/aaa', 'util/time', 'engine/windows-shell'
], function (tokenizer, matcher, help, complete, errors, editorLib, historyLib, jobs, context, pager, pipeLib, runningConfig, hash, modelConfig, aaaModel, timeUtil, windows) {
  'use strict';

  // opts: { device, registry: {roots, modes, paramTypes, specsById}, clock, deviceKind, hooks, lab }
  function create(opts) {
    var device = opts.device;
    var registry = opts.registry;
    var clock = opts.clock;
    var deviceKind = opts.deviceKind;
    var hooks = opts.hooks || {};
    var isPc = device.profile.model === 'pc'; // a Windows Command Prompt, not an IOS console
    // Phase 2's app/lab-controller.js will pass a real multi-device facade (CDP, ping, ARP...).
    // Until then, give every session a single-device fallback so "show running-config" works
    // (P1-10; ARCHITECTURE §6.13's ctx.lab.renderRunning()) without touching that later layer now.
    var lab = opts.lab || {
      renderRunning: function () {
        var specs = Object.keys(registry.specsById).map(function (id) { return registry.specsById[id]; });
        return runningConfig.render(device.profile, device.running, specs);
      }
    };

    var state = {
      screenText: '',
      editor: { buffer: '', cursor: 0 },
      examLevel: 'user',
      configStack: [],
      histories: { exec: historyLib.create(10), config: historyLib.create(10) },
      settings: { length: 24, historySize: 10, realisticDelays: false, honorExecTimeout: true },
      attached: false,
      pendingReturn: false,
      awaiting: null,
      paging: null,
      pendingMessages: [],
      tailLen: 0,
      tailEnd: -1,
      activeJob: null,
      idleTimerId: null
    };

    // rawLine lets the "line" param type (and similar) recover the exact text and spacing after
    // its keyword, by column, from the full typed line rather than just its own matched token.
    function env(rawLine) {
      var e = { roots: registry.roots, modes: registry.modes, paramTypes: registry.paramTypes, deviceKind: deviceKind, profile: device.profile, rawLine: rawLine };
      var modeContext = currentModeContext();
      var scope = modeContext && modeContext.interfaces ? modelConfig.interfaceScope(modeContext.interfaces, device.profile, device.running) : null;
      if (scope) { e.ifKinds = scope.ifKinds; e.ifSpeeds = scope.ifSpeeds; }
      return e;
    }

    function currentModeId() {
      if (state.configStack.length) return state.configStack[state.configStack.length - 1].modeId;
      return state.examLevel === 'priv' ? 'priv-exec' : 'user-exec';
    }

    function currentModeContext() {
      return state.configStack.length ? state.configStack[state.configStack.length - 1].context : null;
    }

    function isInConfig() { return state.configStack.length > 0; }
    function hostname() { return device.running.hostname; }
    function promptText() {
      if (isPc) return windows.PROMPT;
      var context = currentModeContext();
      return hostname() + (context && context.promptSuffix || registry.modes[currentModeId()].promptSuffix);
    }

    function write(text) { state.screenText += text; }
    // Password entry is never echoed (IOS-BEHAVIOR §1): hide the live buffer while awaiting one.
    function screen() {
      var liveBuf = state.awaiting && state.awaiting.opts.kind === 'password' ? '' : state.editor.buffer;
      return state.screenText + liveBuf;
    }
    function committedText() { return state.screenText; }
    function editorState() { return { buffer: state.editor.buffer, cursor: state.editor.cursor }; }

    // ---- mode transitions, exposed to handlers via ctx ----
    function enterMode(modeId, modeContext) {
      if (modeId === 'priv-exec') { state.examLevel = 'priv'; state.configStack = []; return; }
      if (modeId === 'user-exec') { state.examLevel = 'user'; state.configStack = []; return; }
      state.configStack.push({ modeId: modeId, context: modeContext || null });
    }
    function exitModeFn() { if (state.configStack.length) state.configStack.pop(); }
    function endConfigFn() { state.configStack = []; }
    // Every console message is counted, and kept (with a time stamp) while "logging buffered" is on.
    function record(text) {
      if (!device.runtime) return;
      var log = device.runtime.syslog || (device.runtime.syslog = { count: 0, lines: [] });
      log.count++;
      var buffered = device.running && device.running.logging && device.running.logging.buffered;
      if (buffered !== null && buffered !== undefined) {
        log.lines.push(timeUtil.logStamp(clock.now()) + ': ' + text);
        if (log.lines.length > 200) log.lines.shift();
      }
    }
    function logMessage(text) { record(text); state.pendingMessages.push(text); }

    function applyFallback(targetModeId) {
      while (state.configStack.length && state.configStack[state.configStack.length - 1].modeId !== targetModeId) {
        state.configStack.pop();
      }
    }

    // ---- idle exec-timeout (IOS-BEHAVIOR §1, con 0's exec-timeout) ----
    // Uses scheduleRepeating, not schedule: the harness (and a live keystroke) drains the one-shot
    // queue up to 10 real minutes after every key via clock.runUntilIdle, which would otherwise fire
    // the default (also 10-minute) timeout on every keystroke. A periodic entry is untouched by that
    // drain (sim/clock.js) and only fires via an explicit clock.advance(), matching how idle time is
    // actually simulated in tests.
    function clearIdleTimer() {
      if (state.idleTimerId != null) { clock.cancel(state.idleTimerId); state.idleTimerId = null; }
    }
    function scheduleIdleTimer() {
      clearIdleTimer();
      if (isPc || !state.settings.honorExecTimeout) return;
      var line = device.running.lines['con 0'];
      var et = (line && line.execTimeout) || [10, 0];
      var ms = et[0] * 60000 + et[1] * 1000;
      if (ms <= 0) return;
      state.idleTimerId = clock.scheduleRepeating(ms, function () {
        clock.cancel(state.idleTimerId);
        state.idleTimerId = null;
        endSession();
      });
    }

    // ---- prompt / async-message burst flushing (IOS-BEHAVIOR §11.2) ----
    function showPrompt() { write(promptText()); scheduleIdleTimer(); }

    function flushAfterCommand() {
      var burst = state.pendingMessages;
      state.pendingMessages = [];
      showPrompt();
      if (burst.length) flushBurst(burst, 0);
    }

    // The "\n<prompt>" that closes a burst. Remembered so a message arriving right after can slot in
    // before it, keeping one contiguous burst (IOS-BEHAVIOR §11.2).
    function writeTail() {
      var tail = '\n' + promptText();
      write(tail);
      state.tailLen = tail.length;
      state.tailEnd = state.screenText.length;
    }

    function flushBurst(list, idx) {
      if (idx >= list.length) {
        clock.schedule(0, writeTail);
        return;
      }
      clock.schedule(0, function () {
        write('\n' + list[idx] + '\n');
        flushBurst(list, idx + 1);
      });
    }

    // A console message from outside this session's own command (a peer's link change, a finished boot).
    // Busy sessions (paging, a prompt awaiting an answer, a running job) hold it until that ends.
    function deliver(text) {
      record(text);
      if (isPc) return; // IOS console messages have no place in a Command Prompt
      if (state.pendingReturn) { write('\n' + text + '\n'); return; }
      if (state.paging || state.awaiting || (state.activeJob && state.activeJob.active())) {
        state.pendingMessages.push(text);
        return;
      }
      if (state.tailEnd === state.screenText.length) {
        state.screenText = state.screenText.slice(0, state.screenText.length - state.tailLen);
      }
      write('\n' + text + '\n');
      writeTail();
    }

    // ---- attach / end session ----
    function attach(attachOpts) {
      if (state.attached) return;
      state.attached = true;
      if (isPc) { write(windows.BANNER.replace('{host}', hostname())); showPrompt(); return; }
      if (attachOpts && attachOpts.skipBanner) {
        // startMode lets a challenge open the console already in privileged EXEC or global configuration.
        var start = attachOpts.startMode;
        if (start === 'priv-exec' || start === 'global-config') state.examLevel = 'priv';
        if (start === 'global-config') state.configStack.push({ modeId: 'global-config', context: null });
        showPrompt();
      } else {
        write('Press RETURN to get started!\n');
        state.pendingReturn = true;
      }
    }

    function endSession() {
      clearIdleTimer();
      write('\n\n\n\n\n');
      write(hostname() + ' con0 is now available\n');
      write('\n\n\n\n\n\n');
      write('Press RETURN to get started.\n');
      state.examLevel = 'user';
      state.configStack = [];
      state.pendingReturn = true;
    }

    // Back to the boot banner, as if the device had just been reloaded: any running job is cut short and the
    // session waits for RETURN (used by the sandbox's Reset device).
    function reboot() {
      if (state.activeJob && state.activeJob.active()) state.activeJob.interrupt();
      state.awaiting = null;
      state.paging = null;
      state.pendingMessages = [];
      state.editor = editorLib.clear();
      write('\n\nPress RETURN to get started!\n');
      awaitReturnAfterBoot();
    }

    // Used by "reload" (ARCHITECTURE §4.5 step 6): the command prints its own "Press RETURN to
    // get started!" via ctx.out, then calls this instead of ending the session outright, so the
    // next Enter goes through resumeAfterReturn() (console login rules included) rather than an
    // immediate prompt.
    function awaitReturnAfterBoot() {
      clearIdleTimer();
      state.examLevel = 'user';
      state.configStack = [];
      state.pendingReturn = true;
    }

    // ---- console login (IOS-BEHAVIOR §1): "line con 0" with login + a password gates the
    // first "Router>" after every "Press RETURN to get started{!,.}", three tries then re-banner ----
    function checkLinePassword(line, answer) {
      var expected = line.passwordEncrypted ? hash.type7Decode(line.password) : line.password;
      return answer === expected;
    }

    function attemptConsoleLogin(line, attempt) {
      _awaitInput({ kind: 'password', prompt: 'Password: ' }, function (answer) {
        if (checkLinePassword(line, answer)) { showPrompt(); return; }
        if (attempt + 1 >= 3) {
          write('% Bad passwords\n\n');
          write('Press RETURN to get started.\n');
          state.pendingReturn = true;
          return;
        }
        attemptConsoleLogin(line, attempt + 1);
      });
    }

    // aaa new-model: the console login follows the line's method list. A server group is never reachable, so it is skipped.
    function checkUser(user, answer) {
      if (user.kind === 'secret') return hash.verifyMd5Crypt(answer, user.value);
      return answer === (user.enc === 7 ? hash.type7Decode(user.value) : user.value);
    }

    function aaaFailed(line, methods, attempt) {
      write('\n% Authentication failed\n\n');
      if (attempt + 1 >= 3) {
        write('Press RETURN to get started.\n');
        state.pendingReturn = true;
        return;
      }
      aaaTry(line, methods, 0, attempt + 1);
    }

    function aaaTry(line, methods, at, attempt) {
      if (at >= methods.length) { aaaFailed(line, methods, attempt); return; }
      var method = methods[at];
      var running = device.running;
      if (method === 'none' || method === 'if-authenticated') { showPrompt(); return; }
      if (method.indexOf('group ') === 0) { aaaTry(line, methods, at + 1, attempt); return; }
      if (method === 'local' || method === 'local-case') {
        _awaitInput({ kind: 'line', prompt: 'Username: ' }, function (name) {
          _awaitInput({ kind: 'password', prompt: 'Password: ' }, function (answer) {
            var user = running.users.filter(function (u) { return u.name === name; })[0];
            if (user && checkUser(user, answer)) { showPrompt(); return; }
            aaaFailed(line, methods, attempt);
          });
        });
        return;
      }
      _awaitInput({ kind: 'password', prompt: 'Password: ' }, function (answer) {
        var ok;
        if (method === 'enable') ok = running.enable.secret ? hash.verifyMd5Crypt(answer, running.enable.secret) : (!!running.enable.password && answer === (running.enable.passwordEncrypted ? hash.type7Decode(running.enable.password) : running.enable.password));
        else ok = !!line && !!line.password && checkLinePassword(line, answer);
        if (ok) { showPrompt(); return; }
        aaaFailed(line, methods, attempt);
      });
    }

    function resumeAfterReturn() {
      var line = device.running.lines['con 0'];
      var methods = aaaModel.loginMethods(device.running, line);
      if (methods) {
        write('\nUser Access Verification\n\n');
        aaaTry(line, methods, 0, 0);
      } else if (line && line.login && line.password) {
        write('\nUser Access Verification\n\n');
        attemptConsoleLogin(line, 0);
      } else {
        showPrompt();
      }
    }

    // ---- running a resolved command ----
    function specById(id) { return registry.specsById[id]; }

    function acceptEntryFor(node) {
      for (var i = 0; i < node.accepts.length; i++) if (!node.accepts[i].stub) return node.accepts[i];
      return node.accepts[0];
    }

    // A stub's syntax always ends in the swallow-tail "[<line:rest>]"; strip that placeholder
    // from the displayed canonical command (it's a grammar artifact, not something to show).
    function describeCanonical(spec) {
      if (!spec.syntax) return spec.id;
      return spec.syntax
        .replace(/<[^:>]+:([a-zA-Z0-9_]+)>/g, '<$1>')
        .replace(/[[\]{}]/g, '')
        .replace(/\|[a-zA-Z0-9_|-]*:/g, '')
        .replace(/\s*<rest>$/, '');
    }

    // Plain handlers buffer their output into outBuf, piped/paginated once as a unit after they
    // return (writePaged). Generator handlers write directly: they can interleave ctx.ask prompts
    // with output across multiple steps, and buffering would hold everything back until the whole
    // job finishes, showing later asks' prompts before earlier, still-buffered print()s (no
    // generator command needs piping or pages a few short lines, so this loses neither).
    function buildCtxFor(modeId, args, negated, raw, outBuf) {
      var direct = !outBuf;
      return context.build({
        args: args,
        negated: negated,
        raw: raw,
        modeId: modeId,
        modeContext: currentModeContext(),
        device: device,
        session: publicSessionForCtx(),
        clock: clock,
        out: direct ? {
          print: function (text) { write(text + '\n'); },
          write: function (text) { write(text); },
          lines: function (arr) { arr.forEach(function (l) { write(l + '\n'); }); }
        } : {
          print: function (text) { outBuf.push(text); },
          lines: function (arr) { arr.forEach(function (l) { outBuf.push(l); }); }
        },
        lab: lab,
        enterMode: enterMode,
        exitMode: exitModeFn,
        endConfig: endConfigFn,
        configChanged: function (kind) { if (hooks.configChanged) hooks.configChanged(device, kind, logMessage); },
        log: logMessage
      });
    }

    // ---- pager (IOS-BEHAVIOR §10, ARCHITECTURE §6.11): shared by command output and help ----
    function writePaged(lines, onDone) {
      var page = pager.firstPage(lines, state.settings.length);
      if (page.shown.length) write(page.shown.join('\n') + '\n');
      if (page.rest.length) {
        var morePos = state.screenText.length;
        write(pager.MORE_TEXT);
        state.paging = { rest: page.rest, morePos: morePos, onDone: onDone };
      } else {
        onDone();
      }
    }

    // mode: 'space' (next page), 'line' (one more line), 'stop' (any other key).
    function continuePaging(mode) {
      var p = state.paging;
      state.screenText = state.screenText.slice(0, p.morePos);
      state.paging = null;
      if (mode === 'stop') { p.onDone(); return; }
      var page = mode === 'space' ? pager.spacePage(p.rest, state.settings.length) : pager.onePage(p.rest);
      if (page.shown.length) write(page.shown.join('\n') + '\n');
      if (page.rest.length) {
        var morePos = state.screenText.length;
        write(pager.MORE_TEXT);
        state.paging = { rest: page.rest, morePos: morePos, onDone: p.onDone };
      } else {
        p.onDone();
      }
    }

    function runOk(resolved, raw, pipeSpec) {
      var result = resolved.result;
      var accept = acceptEntryFor(result.node);
      state.pendingMessages = [];

      if (resolved.fallback) applyFallback(resolved.modeId);

      if (accept.stub) {
        var stubSpec = specById(accept.specId);
        writePaged(['% Trainer: "' + (stubSpec ? describeCanonical(stubSpec) : accept.specId) + '" is not implemented yet.'], flushAfterCommand);
        return;
      }

      var spec = specById(accept.specId);
      if (!spec) {
        writePaged(['% Trainer: internal error (unknown spec "' + accept.specId + '")'], flushAfterCommand);
        return;
      }

      // Challenge validators read this log (ARCH §8.3): what resolved, not what was typed.
      var log = device.runtime.commandLog;
      log.push({ specId: accept.specId, negated: !!accept.negated, raw: raw, modeId: resolved.modeId, at: clock.now() });
      if (log.length > 500) log.shift();

      var isGenerator = jobs.isGeneratorFunction(spec.run);
      var outBuf = isGenerator ? null : [];
      var ctx = buildCtxFor(resolved.modeId, result.args, accept.negated, raw, outBuf);

      state.activeJob = jobs.run(spec.run, ctx, function (err) {
        state.activeJob = null;
        if (isGenerator) {
          if (err && err.name !== 'Interrupt') write('% Trainer: internal error (' + (err.message || err) + ')\n');
          if (!state.pendingReturn) flushAfterCommand();
          return;
        }
        if (err && err.name !== 'Interrupt') {
          outBuf.push('% Trainer: internal error (' + (err.message || err) + ')');
        }
        var lines = outBuf;
        if (pipeSpec && spec.pipe) {
          var piped = pipeLib.apply(lines, pipeSpec.modifier, pipeSpec.pattern);
          lines = piped.error ? ['% Invalid regular expression'] : piped.lines;
        }
        writePaged(lines, function () { if (!state.pendingReturn) flushAfterCommand(); });
      });
    }

    function runUnknownHost(host) {
      var lookupOn = device.running.ip.domainLookup;
      write('Translating "' + host + '"' + (lookupOn ? '...domain server (255.255.255.255)' : '') + '\n');
      var delay = lookupOn && state.settings.realisticDelays ? 3000 : 0;
      // A job, so that Break and the Abort button can cut the wait short (IOS-BEHAVIOR §5.2).
      state.activeJob = jobs.run(function* () {
        try { yield { kind: 'sleep', ms: delay }; } catch (e) { if (e.name !== 'Interrupt') throw e; }
        write('% Unknown command or computer name, or unable to find computer address\n');
      }, { clock: clock }, function () {
        state.activeJob = null;
        flushAfterCommand();
      });
    }

    // "show" with nothing after it gets its own message (IOS-BEHAVIOR §5.2) rather than
    // the generic "% Incomplete command." — detected without touching engine/matcher.js by
    // re-walking the same tokens through its already-exported advanceTokens.
    function isBareShowNode(modeId, tokens, raw) {
      var root = registry.roots[modeId];
      if (!root) return false;
      var adv = matcher.advanceTokens(root, tokens, env(raw));
      return adv.status === 'complete' && adv.node.kind === 'keyword' && adv.node.text === 'show';
    }

    function handleResolved(resolved, raw, tok) {
      var r = resolved.result;
      var promptLen = promptText().length;
      if (r.type !== 'ok') device.runtime.commandErrors = (device.runtime.commandErrors || 0) + 1;

      if (r.type === 'invalid') {
        write(errors.caretLine(promptLen, r.column) + '\n' + errors.invalidInput() + '\n\n');
        showPrompt();
        return;
      }
      if (r.type === 'incomplete') {
        var msg = isBareShowNode(resolved.modeId, tok.tokens, raw) ? errors.showNoSubcommands() : errors.incompleteCommand();
        write(msg + '\n\n');
        showPrompt();
        return;
      }
      if (r.type === 'ambiguous') {
        write(errors.ambiguousCommand(raw) + '\n');
        showPrompt();
        return;
      }
      if (r.type === 'unknown-host') {
        runUnknownHost(r.host);
        return;
      }
      runOk(resolved, raw, tok.pipe);
    }

    // ---- Command Prompt (lab PCs) ----
    function submitWindows(raw) {
      write(raw + '\n');
      if (!raw.trim()) { showPrompt(); return; }
      historyLib.push(state.histories.exec, raw);
      var command = windows.resolve(raw);
      // Lab checks count "ping" and "arp -a" as their IOS equivalents.
      if (command.logAs) device.runtime.commandLog.push({ specId: command.logAs, negated: false, raw: raw, modeId: 'user-exec', at: clock.now() });
      var cleared = false;
      var shellEnv = {
        device: device, lab: lab,
        print: function (text) { write(text + '\n'); },
        clear: function () { state.screenText = ''; cleared = true; },
        changed: function () { if (hooks.configChanged) hooks.configChanged(device, 'config', logMessage); },
        macOf: function (port) { return lab.ifaceMac(port); },
        isHost: function (id) { return lab.isHost(id); }
      };
      var handler = command.generator ? function* () { yield* command.run(shellEnv); } : function () { command.run(shellEnv); };
      state.activeJob = jobs.run(handler, { clock: clock, session: publicSessionForCtx() }, function (err) {
        state.activeJob = null;
        if (err && err.name !== 'Interrupt') write('Internal error (' + (err.message || err) + ')\n');
        state.pendingMessages = [];
        if (cleared) state.screenText = '';
        showPrompt();
      });
    }

    // ---- submit (Enter) ----
    function submit() {
      if (state.paging) { continuePaging('line'); return; }

      if (state.awaiting) {
        var answer = state.editor.buffer.length ? state.editor.buffer : (state.awaiting.opts.default || '');
        var echoed = state.awaiting.opts.kind === 'password' ? '' : state.editor.buffer;
        write(echoed + '\n');
        state.editor = editorLib.clear();
        var resolve = state.awaiting.resolve;
        state.awaiting = null;
        resolve(answer);
        return;
      }

      if (state.pendingReturn) {
        state.pendingReturn = false;
        state.editor = editorLib.clear();
        resumeAfterReturn();
        return;
      }

      clearIdleTimer();
      var raw = state.editor.buffer;
      if (isPc) {
        // One command at a time: Enter waits until the running one finishes or is stopped with Ctrl+C.
        if (state.activeJob && state.activeJob.active()) return;
        state.editor = editorLib.clear();
        submitWindows(raw);
        return;
      }
      write(raw + '\n');
      state.editor = editorLib.clear();

      var tok = tokenizer.tokenize(raw);
      if (tok.comment || tok.tokens.length === 0) { showPrompt(); return; }

      var bucket = registry.modes[currentModeId()].historyBucket;
      historyLib.push(state.histories[bucket], raw);

      var resolved = matcher.resolve(tok.tokens, currentModeId(), env(raw));
      handleResolved(resolved, raw, tok);
    }

    // ---- key handling ----
    function editable() { return !state.pendingReturn && !state.paging; }
    function applyEditor(fn) { if (editable()) state.editor = fn(state.editor); }

    function insertChar(ch) {
      if (state.paging) { continuePaging(ch === ' ' ? 'space' : 'stop'); return; }
      clearIdleTimer();
      applyEditor(function (s) { return editorLib.insert(s, ch); });
    }
    function backspaceKey() { applyEditor(editorLib.backspace); }
    function deleteKey() { applyEditor(editorLib.deleteChar); }
    function moveHome() { applyEditor(editorLib.home); }
    function moveEnd() { applyEditor(editorLib.end); }
    function moveLeft() { applyEditor(editorLib.left); }
    function moveRight() { applyEditor(editorLib.right); }
    function wordLeftKey() { applyEditor(editorLib.wordLeft); }
    function wordRightKey() { applyEditor(editorLib.wordRight); }
    function killToEndKey() { applyEditor(editorLib.killToEnd); }
    function killToStartKey() { applyEditor(editorLib.killToStart); }
    function deleteWordLeftKey() { applyEditor(editorLib.deleteWordLeft); }

    function historyUp() {
      if (!editable()) return;
      var bucket = registry.modes[currentModeId()].historyBucket;
      state.editor = editorLib.setBuffer(historyLib.prev(state.histories[bucket], state.editor.buffer));
    }
    function historyDown() {
      if (!editable()) return;
      var bucket = registry.modes[currentModeId()].historyBucket;
      var line = historyLib.next(state.histories[bucket]);
      if (line !== null) state.editor = editorLib.setBuffer(line);
    }

    function tabKey() {
      if (!editable() || isPc) return;
      var result = complete.complete(env(state.editor.buffer), currentModeId(), state.editor.buffer);
      if (result == null) return 'bell';
      state.editor = editorLib.setBuffer(result);
    }

    function normalizeHelpResult(out, column, bufferForAmbiguous) {
      if (!out.error) return out.lines;
      if (out.error === 'unrecognized') return ['% Unrecognized command'];
      if (out.error === 'ambiguous') return [errors.ambiguousCommand(bufferForAmbiguous)];
      return [errors.caretLine(0, column), errors.invalidInput()];
    }

    function helpKey() {
      if (!editable()) return;
      if (isPc) { insertChar('?'); return; }
      var buffer = state.editor.buffer;
      var tok = tokenizer.tokenize(buffer);
      var modeId = currentModeId();
      var endsWithSpace = buffer.length === 0 || /\s$/.test(buffer);

      var lines;
      if (tok.tokens.length === 0) {
        lines = help.fullList(env(buffer), modeId);
      } else if (endsWithSpace) {
        lines = normalizeHelpResult(help.nextTokenList(env(buffer), modeId, tok.tokens), 0, buffer);
      } else {
        var partial = tok.tokens[tok.tokens.length - 1];
        var prior = tok.tokens.slice(0, -1);
        lines = normalizeHelpResult(help.partialWordList(env(buffer), modeId, prior, partial.text), partial.start, buffer);
      }

      // The "?" itself is the terminal's own echo of the keystroke, completing the line that's
      // already on screen as prompt+buffer; it is never inserted into the buffer (ARCH §6.8).
      // The buffer itself is left untouched, so screen()'s live getter re-appends it after the
      // freshly committed prompt below — writing it here too would show it twice.
      write(buffer + '?\n');
      writePaged(lines, function () { write('\n' + promptText()); });
    }

    function controlZKey() {
      if (!editable() || !isInConfig()) return;
      write(state.editor.buffer + '^Z\n');
      state.editor = editorLib.clear();
      endConfigFn();
      logMessage('%SYS-5-CONFIG_I: Configured from console by console');
      flushAfterCommand();
    }

    function controlCKey() {
      if (!editable()) return;
      if (isPc && state.activeJob && state.activeJob.active()) { state.activeJob.interrupt(); return; }
      write(state.editor.buffer + '^C\n');
      state.editor = editorLib.clear();
      showPrompt();
    }

    function breakKey() {
      if (state.activeJob && state.activeJob.active()) state.activeJob.interrupt();
    }

    function _awaitInput(askOpts, callback) {
      state.awaiting = { opts: askOpts, resolve: callback };
      write(askOpts.prompt);
      state.editor = editorLib.clear();
    }

    function setSetting(name, value) { state.settings[name] = value; }

    function publicSessionForCtx() {
      return {
        isInConfig: isInConfig,
        endSession: endSession,
        awaitReturnAfterBoot: awaitReturnAfterBoot,
        _awaitInput: _awaitInput,
        settings: state.settings,
        historyFor: function (bucket) { return historyLib.list(state.histories[bucket]); },
        setHistorySize: function (n) {
          historyLib.setMaxSize(state.histories.exec, n);
          historyLib.setMaxSize(state.histories.config, n);
        },
        setSetting: setSetting
      };
    }

    return {
      shell: isPc ? 'windows' : 'ios',
      attach: attach,
      deliver: deliver,
      reboot: reboot,
      screen: screen,
      committedText: committedText,
      editorState: editorState,
      promptText: promptText,
      currentModeId: currentModeId,
      isInConfig: isInConfig,
      insertChar: insertChar,
      backspace: backspaceKey,
      deleteChar: deleteKey,
      moveHome: moveHome,
      moveEnd: moveEnd,
      moveLeft: moveLeft,
      moveRight: moveRight,
      wordLeft: wordLeftKey,
      wordRight: wordRightKey,
      killToEnd: killToEndKey,
      killToStart: killToStartKey,
      deleteWordLeft: deleteWordLeftKey,
      historyUp: historyUp,
      historyDown: historyDown,
      tab: tabKey,
      help: helpKey,
      submit: submit,
      controlZ: controlZKey,
      controlC: controlCKey,
      breakKey: breakKey,
      setSetting: setSetting,
      settings: state.settings,
      _awaitInput: _awaitInput,
      jobActive: function () { return !!(state.activeJob && state.activeJob.active()); }
    };
  }

  return { create: create };
});
