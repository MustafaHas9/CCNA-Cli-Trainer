// src/app/actions.js — the few mutations and view-models app/main.js's composition root uses. [P1-14, P1-15, P2-06, P3-05]
// App actions (ARCHITECTURE §5.2): distinct from command handlers, which mutate ctx.config instead.
CT.define('app/actions', ['engine/running-config', 'engine/config-loader', 'store/backup', 'sim/derive', 'model/ifname'], function (runningConfig, configLoader, backup, derive, ifname) {
  'use strict';

  // Applies state.settings onto a freshly created session (its own settings object is separate
  // from app/state's, since a session has no persistence of its own).
  function applySettings(state, session) {
    Object.keys(state.settings).forEach(function (key) {
      var sessionKey = key === 'terminalLength' ? 'length' : key;
      session.setSetting(sessionKey, state.settings[key]);
    });
  }

  function specsList(registry) {
    return Object.keys(registry.specsById).map(function (id) { return registry.specsById[id]; });
  }

  // ---- LabSave: config is stored as IOS text, never as the tree ----
  function captureLab(lab, registry) {
    var specs = specsList(registry);
    return {
      presetId: lab.presetId,
      devices: Object.keys(lab.devices).map(function (id) {
        var d = lab.devices[id];
        return {
          id: d.id, role: d.role, model: d.model,
          runningText: runningConfig.renderBody(d.profile, d.running, specs).join('\n'),
          startupText: d.startupText, flash: {}
        };
      }),
      links: lab.links.map(function (l) { return { id: l.id, a: l.a, b: l.b }; }),
      layout: lab.layout,
      nextIds: lab.nextIds
    };
  }

  // Replays saved text onto the freshly built devices, matched by device id (so a save made with an
  // older preset still restores the devices it shares with the current one).
  function restoreLab(lab, save, registry) {
    if (!save || !Array.isArray(save.devices)) return false;
    save.devices.forEach(function (saved) {
      var d = lab.devices[saved.id];
      if (!d || typeof saved.runningText !== 'string') return;
      d.startupText = typeof saved.startupText === 'string' ? saved.startupText : null;
      configLoader.replay(d, saved.runningText, registry, { baseline: 'all-up' });
    });
    return true;
  }

  // Calls onChange after anything that alters the saved lab (config commands, NVRAM commands, reload).
  function watchLab(controller, onChange) {
    ['saveStartup', 'eraseStartup', 'reload', 'mergeStartupIntoRunning'].forEach(function (name) {
      var original = controller.lab[name];
      controller.lab[name] = function () {
        var result = original.apply(controller.lab, arguments);
        onChange();
        return result;
      };
    });
    var originalChanged = controller.hooks.configChanged;
    controller.hooks.configChanged = function () {
      originalChanged.apply(null, arguments);
      onChange();
    };
  }

  // Reset one device: "reload" keeps its startup config, "factory" erases it first. Its console returns to the boot banner.
  function resetDevice(parts, session, factory) {
    if (factory) parts.lab.eraseStartup();
    parts.lab.reload();
    session.reboot();
  }

  // What the topology picture draws: positions, live hostnames and a light colour per cable end.
  function topologySnapshot(lab) {
    var derived = derive.deriveLab(lab);
    function end(e) {
      var st = derived[e.device][e.port];
      return { device: e.device, port: ifname.short(e.port, lab.devices[e.device].profile), light: st.status === 'up' ? 'up' : (st.admin === 'down' ? 'admin' : 'down') };
    }
    return {
      devices: Object.keys(lab.devices).map(function (id) {
        var d = lab.devices[id];
        return { id: id, label: d.running.hostname, kind: d.profile.kind, x: lab.layout[id].x, y: lab.layout[id].y };
      }),
      links: lab.links.map(function (l) { return { id: l.id, a: end(l.a), b: end(l.b) }; })
    };
  }

  // ---- challenge history ----
  // Adds a finished attempt to the saved history (newest 500 kept).
  function recordAttempt(persist, attempt) {
    var attempts = persist.get('history').attempts.concat([JSON.parse(JSON.stringify(attempt))]);
    if (attempts.length > 500) attempts = attempts.slice(attempts.length - 500);
    persist.set('history', { attempts: attempts });
  }

  // 'New' until attempted; 'Passed' once any attempt passed. (P3-06 refines this with the review schedule.)
  function challengeStatus(persist, id) {
    var passed = persist.get('history').attempts.some(function (a) { return a.challengeId === id && a.outcome === 'pass'; });
    return passed ? 'Passed' : 'New';
  }

  // ---- backup glue ----
  function prepareExport(persist, appVersion, now) {
    var file = backup.exportObject(persist.snapshot(), { appVersion: appVersion, installId: persist.installId(), now: now });
    return { filename: backup.filename(now), url: backup.dataUrl(file), text: JSON.stringify(file, null, 2) };
  }

  // The previewed backup is held here between "Preview" and "Apply".
  function importSession(persist, onApplied) {
    var pending = null;
    return {
      preview: function (text) {
        var r = backup.importObject(text);
        pending = r.ok ? r.backup : null;
        return r;
      },
      apply: function (mode, alsoLabs) {
        if (!pending) return { ok: false, message: 'Nothing to import — preview a backup first.' };
        persist.savePreImport();
        var snap = mode === 'replace' ? backup.replace(pending) : backup.merge(persist.snapshot(), pending, { alsoLabs: alsoLabs });
        persist.restoreSnapshot(snap);
        persist.flush();
        pending = null;
        onApplied();
        return { ok: true, message: 'Imported. Reloading to load the restored data…' };
      }
    };
  }

  return {
    applySettings: applySettings, captureLab: captureLab, restoreLab: restoreLab, watchLab: watchLab,
    topologySnapshot: topologySnapshot, resetDevice: resetDevice, recordAttempt: recordAttempt, challengeStatus: challengeStatus,
    prepareExport: prepareExport, importSession: importSession
  };
});
