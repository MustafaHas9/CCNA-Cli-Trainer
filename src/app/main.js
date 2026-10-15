// src/app/main.js — composition root: single-router sandbox with saved state (ARCHITECTURE §4.1, §7). [P1-01, P1-14, P1-15]
CT.define('app/main', [
  'app/plugins', 'app/state', 'app/actions', 'app/lab-controller', 'app/version',
  'model/lab', 'content/presets/r1-only', 'devices/cisco-2911',
  'engine/session', 'sim/clock', 'store/storage', 'store/persist',
  'ui/app-shell', 'ui/banners', 'ui/views/sandbox-view', 'ui/dialogs/backup-dialog', 'ui/dialogs/settings-dialog'
], function (plugins, stateLib, actions, labController, version, labLib, preset, cisco2911,
  session, clockLib, storageLib, persistLib, appShell, bannersLib, sandboxView, backupDialog, settingsDialog) {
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
    var registry = plugins.collect();
    var clock = clockLib.createRealClock();
    var lab = labLib.createFromPreset(preset, { 'cisco-2911': cisco2911 });
    var device = labLib.deviceByRole(lab, preset.devices[0].role);
    actions.restoreLab(lab, persist.get('labSandbox'), registry);
    var controller = labController.create(device, registry);

    function syncLab() { persist.set('labSandbox', actions.captureLab(lab, registry)); }
    actions.watchLab(controller, syncLab);

    var ses = session.create({
      device: device, registry: registry, clock: clock, deviceKind: device.profile.kind,
      lab: controller.lab, hooks: controller.hooks
    });
    actions.applySettings(state, ses);

    var shell = appShell.create(root);
    sandboxView.mount(shell, ses);

    // ---- banners ----
    var banners = bannersLib.create(shell.bannerHost);
    function showEvent(ev, i) {
      var spec = bannerFor(ev);
      if (spec) banners.show('event-' + ev.type + '-' + i, spec);
    }
    loaded.events.forEach(showEvent);
    persist.on(function (ev) { if (ev.type !== 'status') showEvent(ev, 'live'); });

    // ---- toolbar: Backup indicator + Settings ----
    var skipUnloadGuard = false;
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
        onSave: function (next) {
          state.settings = next;
          persist.set('settings', next);
          actions.applySettings(state, ses);
          persist.flush();
        }
      });
    });

    // ---- autosave triggers: a debounced write after each change, plus tab hide / page leave ----
    // After an import the restored data is already saved; the live lab must not overwrite it on the way out.
    function flushNow() {
      if (skipUnloadGuard) return;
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
        document.removeEventListener('visibilitychange', onHide);
        window.removeEventListener('pagehide', flushNow);
        window.removeEventListener('beforeunload', onBeforeUnload);
      }
    };
  }

  return { start: start };
});
