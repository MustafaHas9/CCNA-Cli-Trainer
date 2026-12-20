// src/app/actions.js — the few mutations and view-models app/main.js's composition root uses. [P1-14, P1-15, P2-06, P3-05]
// App actions (ARCHITECTURE §5.2): distinct from command handlers, which mutate ctx.config instead.
CT.define('app/actions', ['engine/running-config', 'engine/config-loader', 'store/backup', 'sim/derive', 'model/ifname', 'challenge/srs'], function (runningConfig, configLoader, backup, derive, ifname, srs) {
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
          startupText: d.startupText, flash: d.flash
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
      d.flash = JSON.parse(JSON.stringify(saved.flash || {}));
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
    if (factory) { parts.lab.eraseStartup(); parts.lab.eraseVlans(); }
    parts.lab.reload();
    session.reboot();
  }

  // A device's name on tabs and the picture: its hostname, plus its lab role while another device shares that name.
  function deviceLabel(lab, id) {
    var name = lab.devices[id].running.hostname;
    var shared = Object.keys(lab.devices).some(function (other) { return other !== id && lab.devices[other].running.hostname === name; });
    return shared ? name + ' (' + lab.devices[id].role + ')' : name;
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
        return { id: id, label: deviceLabel(lab, id), kind: d.profile.icon || (d.profile.l3 ? 'l3switch' : d.profile.kind), x: lab.layout[id].x, y: lab.layout[id].y };
      }),
      links: lab.links.map(function (l) { return { id: l.id, a: end(l.a), b: end(l.b) }; })
    };
  }

  // ---- challenge history and review schedule ----
  // Adds a finished attempt to the saved history (newest 500 kept) and updates that challenge's review record.
  function recordAttempt(persist, attempt) {
    var copy = JSON.parse(JSON.stringify(attempt));
    var attempts = persist.get('history').attempts.concat([copy]);
    if (attempts.length > 500) attempts = attempts.slice(attempts.length - 500);
    persist.set('history', { attempts: attempts });

    var progress = Object.assign({}, persist.get('progress').challenges);
    var next = srs.applyAttempt(progress[copy.challengeId] || null, copy);
    if (next) progress[copy.challengeId] = next;
    persist.set('progress', Object.assign({}, persist.get('progress'), { challenges: progress }));
  }

  // 'New' until a pass or give-up; then Due / Passed / Mastered by the review schedule.
  function challengeStatus(persist, id) {
    return srs.status(persist.get('progress').challenges[id] || null, persist.now());
  }

  // Challenge ids waiting for review, for challenges the player can see (day <= maxDay), at most 10.
  function reviewQueue(persist, env, maxDay) {
    var byId = {};
    env.challenges.forEach(function (c) { byId[c.id] = c; });
    return srs.queue(persist.get('progress').challenges, persist.now(), function (id) { return byId[id] && byId[id].day <= maxDay; });
  }

  // What the Progress tab shows: mastery per day, accuracy per tag, and the last 50 attempts.
  function progressSummary(persist, env, maxDay) {
    var progress = persist.get('progress').challenges;
    var now = persist.now();
    var byId = {};
    env.challenges.forEach(function (c) { byId[c.id] = c; });

    var perDay = env.days.filter(function (d) { return d.day <= maxDay; }).map(function (d) {
      var mastered = d.challenges.filter(function (c) { return progress[c.id] && progress[c.id].box >= srs.MASTERED_BOX; }).length;
      var tried = d.challenges.filter(function (c) { return progress[c.id]; }).length;
      return { day: d.day, title: d.title, total: d.challenges.length, tried: tried, mastered: mastered,
        percent: d.challenges.length ? Math.round(mastered * 100 / d.challenges.length) : 0 };
    });

    var tags = {};
    var attempts = persist.get('history').attempts;
    attempts.forEach(function (a) {
      var c = byId[a.challengeId];
      if (!c || (a.outcome !== 'pass' && a.outcome !== 'gave-up')) return;
      c.tags.forEach(function (tag) {
        var t = tags[tag] || (tags[tag] = { tag: tag, attempts: 0, passes: 0 });
        t.attempts++;
        if (a.outcome === 'pass') t.passes++;
      });
    });
    var perTag = Object.keys(tags).sort().map(function (k) {
      return { tag: k, attempts: tags[k].attempts, passes: tags[k].passes, percent: Math.round(tags[k].passes * 100 / tags[k].attempts) };
    });

    var recent = attempts.slice(-50).reverse().map(function (a) {
      var c = byId[a.challengeId];
      return { title: c ? c.title : a.challengeId, day: a.day, outcome: a.outcome, stars: a.stars, hintsUsed: a.hintsUsed, endedAt: a.endedAt, durationMs: a.durationMs };
    });
    return { perDay: perDay, perTag: perTag, recent: recent, due: reviewQueue(persist, env, maxDay).length, now: now };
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
        var snap = mode === 'replace' ? backup.replace(pending) : backup.merge(persist.snapshot(), pending, { alsoLabs: alsoLabs, recomputeProgress: function (attempts) { return srs.recompute(attempts); } });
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
    topologySnapshot: topologySnapshot, deviceLabel: deviceLabel, resetDevice: resetDevice, recordAttempt: recordAttempt, challengeStatus: challengeStatus, reviewQueue: reviewQueue, progressSummary: progressSummary,
    prepareExport: prepareExport, importSession: importSession
  };
});
