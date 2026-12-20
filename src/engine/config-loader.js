// src/engine/config-loader.js — replays IOS config text through the command tree onto a device. [P1-10]
// Used for page load, reload, "copy startup-config running-config", lab presets and challenge setups
// (ARCHITECTURE §6.15). Silent: no echo, no syslog, no history, no command log — a config command's
// handler never needs those during replay since it only mutates ctx.config / ctx.device.runtime.
CT.define('engine/config-loader', ['engine/tokenizer', 'engine/matcher', 'engine/errors', 'engine/context', 'model/config'], function (tokenizer, matcher, errors, context, modelConfig) {
  'use strict';

  function acceptEntryFor(node) {
    for (var i = 0; i < node.accepts.length; i++) if (!node.accepts[i].stub) return node.accepts[i];
    return node.accepts[0];
  }

  function messageFor(result, raw) {
    if (result.type === 'ambiguous') return errors.ambiguousCommand(raw);
    if (result.type === 'incomplete') return errors.incompleteCommand();
    return errors.invalidInput();
  }

  function applyBaseline(device, baseline) {
    if (!baseline) return;
    device.running = modelConfig.createDefaultTree(device.profile);
    if (baseline === 'all-up') {
      // A full config dump lists "shutdown" for every interface that is shut and omits it otherwise.
      Object.keys(device.running.interfaces).forEach(function (name) {
        device.running.interfaces[name].shutdown = false;
      });
    }
  }

  // replay(device, text, registry, opts): registry = { roots, modes, paramTypes, specsById }.
  // opts.baseline: 'factory' resets the running tree first; 'all-up' resets it and unshuts every
  // physical interface (ARCHITECTURE §5.4's replay baseline rule); omitted merges onto the tree as-is.
  function replay(device, text, registry, opts) {
    applyBaseline(device, opts && opts.baseline);

    var baseEnv = { roots: registry.roots, modes: registry.modes, paramTypes: registry.paramTypes, deviceKind: device.profile.kind, profile: device.profile };
    var modeStack = [];
    function currentModeId() { return modeStack.length ? modeStack[modeStack.length - 1].modeId : 'global-config'; }
    function currentModeContext() { return modeStack.length ? modeStack[modeStack.length - 1].context : null; }

    var errorList = [];
    var rawLines = text.split('\n');

    rawLines.forEach(function (line, idx) {
      var trimmed = line.replace(/^[ \t]+/, '');
      if (trimmed === '' || trimmed.charAt(0) === '!') return;

      var tok = tokenizer.tokenize(trimmed);
      if (tok.comment || tok.tokens.length === 0) return;

      var modeId = currentModeId();
      var env = { roots: baseEnv.roots, modes: baseEnv.modes, paramTypes: baseEnv.paramTypes, deviceKind: baseEnv.deviceKind, profile: baseEnv.profile, rawLine: trimmed };
      var modeContext = currentModeContext();
      var scope = modeContext && modeContext.interfaces ? modelConfig.interfaceScope(modeContext.interfaces, device.profile, device.running) : null;
      if (scope) { env.ifKinds = scope.ifKinds; env.ifSpeeds = scope.ifSpeeds; }
      var resolved = matcher.resolve(tok.tokens, modeId, env);
      var r = resolved.result;

      if (r.type === 'unknown-host' || r.type !== 'ok') {
        errorList.push({ lineNo: idx + 1, text: trimmed, message: messageFor(r, trimmed) });
        return;
      }

      if (resolved.fallback) {
        while (modeStack.length && modeStack[modeStack.length - 1].modeId !== resolved.modeId) modeStack.pop();
      }

      var accept = acceptEntryFor(r.node);
      if (accept.stub) {
        // Normally a stub line is skipped; strict callers (challenge setup) want to hear about it.
        if (opts && opts.strict) errorList.push({ lineNo: idx + 1, text: trimmed, message: '% Trainer: this command is not implemented yet.' });
        return;
      }

      var spec = registry.specsById[accept.specId];
      if (!spec || !spec.run) return;

      var ctx = context.build({
        args: r.args,
        negated: accept.negated,
        raw: trimmed,
        modeId: resolved.modeId,
        modeContext: currentModeContext(),
        device: device,
        session: { isInConfig: function () { return true; } },
        clock: null,
        out: { print: function () {}, lines: function () {} },
        lab: null,
        enterMode: function (id, modeContext) {
          modeStack.push({ modeId: id, context: modeContext || null });
          // A VLAN interface is created shut, and a config dump never says "no shutdown": unshut it here.
          // Its own "shutdown" line, if it has one, comes after and shuts it again.
          if (opts && opts.baseline === 'all-up' && modeContext && modeContext.interfaces) {
            modeContext.interfaces.forEach(function (name) { device.running.interfaces[name].shutdown = false; });
          }
        },
        exitMode: function () { if (modeStack.length) modeStack.pop(); },
        endConfig: function () { modeStack = []; },
        configChanged: function () {},
        log: function () {}
      });

      try {
        spec.run(ctx);
      } catch (e) {
        errorList.push({ lineNo: idx + 1, text: trimmed, message: '% Trainer: internal error (' + (e.message || e) + ')' });
      }
    });

    return { errors: errorList };
  }

  return { replay: replay };
});
