// src/app/main.js — composition root: single-router sandbox with saved state (ARCHITECTURE §4.1, §7). [P1-01, P1-14, P1-15]
CT.define('app/main', [
  'app/lab-catalog', 'app/lab-progress', 'app/lab-variant', 'util/hash', 'ui/views/labs-view', 'app/plugins', 'app/state', 'app/actions', 'app/lab-controller', 'app/version',
  'model/lab', 'content/presets/lab-full', 'devices/cisco-2911', 'devices/cisco-2960', 'devices/cisco-3560',
  'engine/session', 'sim/clock', 'store/storage', 'store/persist',
  'ui/app-shell', 'ui/banners', 'ui/views/sandbox-view', 'ui/dialogs/backup-dialog', 'ui/dialogs/settings-dialog', 'ui/appearance',
  'app/challenge-env', 'app/challenge-area', 'ui/dom', 'ui/views/progress-view', 'ui/views/exam-view', 'challenge/exam'
], function (labCatalog, labProgress, labVariant, hash, labsView, plugins, stateLib, actions, labController, version, labLib, preset, cisco2911, cisco2960, cisco3560,
  session, clockLib, storageLib, persistLib, appShell, bannersLib, sandboxView, backupDialog, settingsDialog, appearance, challengeEnv, challengeArea, dom, progressView, examView, examLib) {
  'use strict';

  function bannerFor(ev) {
    if (ev.type === 'quarantine') {
      return { level: 'warn', text: 'Saved data (' + ev.key.replace('ccnaTrainer:', '') + ') was damaged. It was set aside and defaults were restored.' };
    }
    if (ev.type === 'newer-version') return { level: 'error', text: ev.message, dismissible: false };
    if (ev.type === 'memory-mode') {
      return { level: 'error', text: 'Progress will not be saved. Use Backup → Download before closing.', dismissible: false };
    }
    if (ev.type === 'migrated') return { level: 'info', text: 'Saved data was upgraded to the latest format.' };
    if (ev.type === 'quota-exceeded') {
      return { level: 'error', text: 'Browser storage is full. Use Backup → Download to export your data.' };
    }
    return null;
  }

  function start(root, opts) {
    var reload = opts && opts.reload || function () { window.location.reload(); };
    var persist = persistLib.create({ storage: storageLib.create(), appVersion: version.version });
    var loaded = persist.load();
    var state = stateLib.create(persist.get('settings'));
    function look(settings) { appearance.apply(settings, document.documentElement); }
    look(state.settings);
    var registry = plugins.collect();
    var clock = clockLib.createRealClock();
    var lab = labLib.createFromPreset(preset, { 'cisco-2911': cisco2911, 'cisco-2960': cisco2960, 'cisco-3560': cisco3560 });
    actions.restoreLab(lab, persist.get('labSandbox'), registry);
    var controller = labController.createLab(lab, registry, clock);

    function syncLab() { persist.set('labSandbox', actions.captureLab(lab, registry)); }

    var sessions = [];
    var parts = {};
    Object.keys(lab.devices).forEach(function (id) {
      var device = lab.devices[id];
      parts[id] = controller.forDevice(id);
      actions.watchLab(parts[id], syncLab);
      var ses = session.create({
        device: device, registry: registry, clock: clock, deviceKind: device.profile.kind,
        lab: parts[id].lab, hooks: parts[id].hooks
      });
      controller.attach(id, ses);
      actions.applySettings(state, ses);
      sessions.push({ id: id, title: function () { return actions.deviceLabel(lab, id); }, session: ses });
    });

    var shell = appShell.create(root);
    var skipUnloadGuard = false;
    var hosts = {
      sandbox: dom.h('div', { className: 'ct-view' }),
      challenges: dom.h('div', { className: 'ct-view' }),
      challenge: dom.h('div', { className: 'ct-view' }),
      labs: dom.h('div', { className: 'ct-view' }),
      progress: dom.h('div', { className: 'ct-view' }),
      exam: dom.h('div', { className: 'ct-view' })
    };
    Object.keys(hosts).forEach(function (k) { shell.content.appendChild(hosts[k]); });
    var currentView = 'sandbox';
    var navs = {};
    function showView(name) {
      if (currentView === 'labs' && name !== 'labs') labs.save();
      currentView = name;
      Object.keys(hosts).forEach(function (k) { hosts[k].hidden = k !== name; });
      navs.sandbox.setActive(name === 'sandbox');
      navs.challenges.setActive(name === 'challenges' || name === 'challenge');
      navs.progress.setActive(name === 'progress');
      navs.labs.setActive(name === 'labs');
      if (name === 'labs') labs.focus();
      navs.exam.setActive(name === 'exam');
      if (name === 'exam') exam.reset();
      if (name === 'progress') progress.render();
      if (name === 'sandbox') sandbox.focus();
      if (name === 'challenge') area.focus();
      if (name !== 'sandbox' && name !== 'challenge') shell.setAbortVisible(false);
    }

    var sandbox = sandboxView.mount({ content: hosts.sandbox, overlayHost: shell.overlayHost, setAbortVisible: shell.setAbortVisible, onAbort: shell.onAbort }, {
      terminals: sessions,
      snapshot: function () { return actions.topologySnapshot(lab); },
      onResetDevice: function (id, factory) {
        var entry = sessions.filter(function (t) { return t.id === id; })[0];
        actions.resetDevice(parts[id], entry.session, factory);
      },
      onResetLab: function () {
        persist.set('labSandbox', null);
        persist.flush();
        skipUnloadGuard = true;
        reload();
      }
    });
    // Messages from the other device arrive on timers, not keystrokes, so the screens refresh on a short tick.
    var env = challengeEnv.collect();
    var area = challengeArea.create({
      shell: shell, listHost: hosts.challenges, detailHost: hosts.challenge, env: env, clock: clock,
      state: state, persist: persist, showView: showView, onProgress: refreshReview
    });
    var labs = labsView.create(hosts.labs, {
      labs: labCatalog.collect(),
      open: function (lab, work) { return labCatalog.open(lab, { env: env, clock: clock, settings: state.settings, saved: work }); },
      capture: function (handle) {
        var work = labProgress.capture(handle, env.registry);
        return { devices: work.devices, touched: labProgress.touched(work) };
      },
      records: labProgress.store(persist),
      newSeed: function () { return state.settings.varyLabs ? 1 + Math.floor(hash.mulberry32(persist.now() % 2147483647)() * 1000000) : 0; },
      vary: labVariant.apply,
      snapshot: labCatalog.snapshot,
      grade: function (handle) { return labCatalog.grade(handle, env); },
      shell: shell,
      now: function () { return persist.now(); }
    });
    var progress = progressView.create(hosts.progress, {
      summary: function () { return actions.progressSummary(persist, env, state.settings.courseDay); }
    });
    var exam = examView.create(hosts.exam, {
      // The quiz packs are theory filed under the late course days (65 and up), so the course-day setting would hide all of them.
      // The Exam therefore draws from every quiz; the setting still limits the challenge list and the Progress tab.
      available: function () { return env.challenges.filter(function (c) { return c.type === 'quiz'; }).length; },
      build: function (o) { return examLib.build(env.challenges, { count: o.count, seed: persist.now() % 2147483647 }); },
      grade: function (e, answers) { return examLib.grade(e, answers); },
      now: function () { return persist.now(); }
    });
    function refreshReview() {
      var n = actions.reviewQueue(persist, env, state.settings.courseDay).length;
      navs.review.button.textContent = 'Review (' + n + ')';
    }
    navs.sandbox = shell.addNav('Sandbox', function () { showView('sandbox'); });
    navs.labs = shell.addNav('Labs', function () { showView('labs'); });
    navs.challenges = shell.addNav('Challenges', function () {
      if (currentView === 'challenge') { showView('challenge'); return; }
      area.renderList();
      showView('challenges');
    });
    navs.progress = shell.addNav('Progress', function () { showView('progress'); });
    navs.exam = shell.addNav('Exam', function () { showView('exam'); });
    navs.review = shell.addNav('Review (0)', function () {
      area.showStatus('Due');
      showView('challenges');
    });
    refreshReview();
    shell.onAbort(function () { if (currentView === 'challenge') area.abort(); else if (currentView === 'labs') labs.abort(); });
    showView('sandbox');

    var refreshId = clock.scheduleRepeating(250, function () {
      if (currentView === 'sandbox') sandbox.render();
      else if (currentView === 'challenge') area.tick();
      else if (currentView === 'labs') labs.tick();
      else if (currentView === 'exam') exam.tick();
    });

    // ---- banners ----
    var banners = bannersLib.create(shell.bannerHost);
    function showEvent(ev, i) {
      var spec = bannerFor(ev);
      if (spec) banners.show('event-' + ev.type + '-' + i, spec);
    }
    loaded.events.forEach(showEvent);
    persist.on(function (ev) { if (ev.type !== 'status') showEvent(ev, 'live'); });

    // ---- toolbar: Backup indicator + Settings ----
    var backupBtn = shell.addButton('Backup', function () {
      syncLab();
      var imports = actions.importSession(persist, function () {
        skipUnloadGuard = true;
        reload();
      });
      backupDialog.open(shell.overlayHost, {
        prepareExport: function () { syncLab(); return actions.prepareExport(persist, version.version, persist.now()); },
        exportDone: function () { persist.recordBackup(); },
        previewImport: imports.preview,
        applyImport: imports.apply,
        canUndo: function () { return persist.canUndoImport(); },
        undo: function () {
          if (!persist.undoImport()) return 'Nothing to undo.';
          persist.flush();
          skipUnloadGuard = true;
          reload();
          return 'Undone. Reloading…';
        }
      });
    });
    function refreshBackupButton() {
      var s = persist.backupStatus();
      backupBtn.textContent = s.text;
      backupBtn.className = 'ct-btn' + (s.level === 'warn' ? ' ct-backup-warn' : s.level === 'error' ? ' ct-backup-error' : '');
    }
    persist.on(function (ev) { if (ev.type === 'status') refreshBackupButton(); });
    refreshBackupButton();

    shell.addButton('Settings', function () {
      settingsDialog.open(shell.overlayHost, {
        settings: state.settings,
        onPreview: look,
        onSave: function (next) {
          state.settings = next;
          look(next);
          persist.set('settings', next);
          sessions.forEach(function (t) { actions.applySettings(state, t.session); });
          persist.flush();
        }
      });
    });

    // ---- autosave triggers: a debounced write after each change, plus tab hide / page leave ----
    // After an import the restored data is already saved; the live lab must not overwrite it on the way out.
    function flushNow() {
      if (skipUnloadGuard) return;
      labs.save();
      syncLab();
      persist.flush();
    }
    function onHide() { if (document.visibilityState === 'hidden') flushNow(); }
    // Edge won't let a page intercept Ctrl-W, so this is the only guard against an accidental
    // close (ARCH §4.2 risk R3); the browser's own dialog text is used, not a custom message.
    function onBeforeUnload(e) {
      if (skipUnloadGuard || !state.settings.confirmBeforeClose) return;
      e.preventDefault();
      e.returnValue = '';
    }
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', onBeforeUnload);

    return {
      dispose: function () {
        clock.cancel(refreshId);
        shell.dispose();
        document.removeEventListener('visibilitychange', onHide);
        window.removeEventListener('pagehide', flushNow);
        window.removeEventListener('beforeunload', onBeforeUnload);
      }
    };
  }

  return { start: start };
});
