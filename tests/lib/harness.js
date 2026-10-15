// tests/lib/harness.js — builds a lab + sessions from a preset and drives them via a keys-DSL. [P1-08]
// See docs/TESTING.md §3 for the keys-DSL notation and the full API contract.
CT.define('tests/lib/harness', ['app/plugins', 'model/lab', 'engine/session', 'sim/clock'], function (plugins, labLib, session, clockLib) {
  'use strict';

  function hasModule(id) { return !!CT._registry[id]; }

  function collectByKey(prefix, keyFn) {
    var map = {};
    CT.requireAll(prefix).forEach(function (e) { map[keyFn(e.exports)] = e.exports; });
    return map;
  }

  var SPECIAL = {
    UP: 'historyUp', DOWN: 'historyDown', LEFT: 'moveLeft', RIGHT: 'moveRight',
    HOME: 'moveHome', END: 'moveEnd', BACKSPACE: 'backspace', DELETE: 'deleteChar',
    SPACE: function (s) { s.insertChar(' '); },
    'CTRL-A': 'moveHome', 'CTRL-B': 'moveLeft', 'CTRL-C': 'controlC', 'CTRL-D': 'deleteChar',
    'CTRL-E': 'moveEnd', 'CTRL-F': 'moveRight', 'CTRL-K': 'killToEnd', 'CTRL-L': function () {},
    'CTRL-N': 'historyDown', 'CTRL-P': 'historyUp', 'CTRL-R': function () {}, 'CTRL-U': 'killToStart',
    'CTRL-X': 'killToStart', 'CTRL-Z': 'controlZ', 'CTRL-BACKSPACE': 'deleteWordLeft',
    'CTRL-LEFT': 'wordLeft', 'CTRL-RIGHT': 'wordRight', 'CTRL-SHIFT-6': 'breakKey', ESC: function () {}
  };

  function create(opts) {
    opts = opts || {};
    var presets = collectByKey('content/presets/', function (p) { return p.id; });
    var profiles = collectByKey('devices/', function (p) { return p.model; });

    var theLab = opts.lab;
    if (!theLab) {
      var preset = presets[opts.preset || 'r1-only'];
      if (!preset) throw new Error('harness: unknown preset "' + opts.preset + '"');
      theLab = labLib.createFromPreset(preset, profiles);
    }
    var registry = plugins.collect();
    var clock = clockLib.createVirtualClock(0);
    var sessions = {};
    var labCtrl = null;

    function deviceOf(role) { return labLib.deviceByRole(theLab, role); }

    function sessionFor(role) {
      if (!sessions[role]) {
        var device = deviceOf(role);
        if (!device) throw new Error('harness: unknown device role "' + role + '"');
        var sessionOpts = { device: device, registry: registry, clock: clock, deviceKind: device.profile.kind, lab: null };
        if (hasModule('app/lab-controller')) {
          if (!labCtrl) labCtrl = CT.require('app/lab-controller').createLab(theLab, registry, clock);
          var parts = labCtrl.forDevice(device.id);
          sessionOpts.lab = parts.lab;
          sessionOpts.hooks = parts.hooks;
        }
        var s = session.create(sessionOpts);
        if (labCtrl) labCtrl.attach(device.id, s);
        if (opts.settings) {
          Object.keys(opts.settings).forEach(function (k) { s.setSetting(k, opts.settings[k]); });
        }
        sessions[role] = s;
      }
      return sessions[role];
    }

    if (opts.setup) {
      if (!hasModule('engine/config-loader')) {
        throw new Error('harness: opts.setup requires engine/config-loader, which is not implemented yet (added in P1-10)');
      }
      var configLoader = CT.require('engine/config-loader');
      Object.keys(opts.setup).forEach(function (role) {
        var device = deviceOf(role);
        var result = configLoader.replay(device, opts.setup[role].join('\n'));
        if (result.errors && result.errors.length) {
          throw new Error('harness setup for ' + role + ' failed: ' + JSON.stringify(result.errors));
        }
      });
    }

    // Only work due right now: delayed events (e.g. LINEPROTO +1000 ms) wait for an explicit advance().
    function run() { clock.runUntilIdle(0); }
    function advance(ms) { clock.advance(ms); }

    function open(role, startMode) {
      var s = sessionFor(role);
      s.attach({ skipBanner: true, startMode: startMode });
      return s;
    }

    function applySpecial(s, name) {
      var action = SPECIAL[name];
      if (!action) throw new Error('harness: unknown special key {' + name + '}');
      if (typeof action === 'function') action(s); else s[action]();
    }

    function type(role, keys) {
      var s = sessionFor(role);
      var i = 0;
      while (i < keys.length) {
        var ch = keys.charAt(i);
        if (ch === '\n') { s.submit(); i++; run(); continue; }
        if (ch === '\t') { s.tab(); i++; run(); continue; }
        if (ch === '?') { s.help(); i++; run(); continue; }
        if (ch === '{') {
          var close = keys.indexOf('}', i);
          if (close === -1) throw new Error('harness: unterminated "{" in keys string');
          var name = keys.slice(i + 1, close);
          if (name === '{') { s.insertChar('{'); i = close + 1; run(); continue; }
          applySpecial(s, name);
          i = close + 1;
          run();
          continue;
        }
        s.insertChar(ch);
        i++;
        run();
      }
    }

    return {
      lab: theLab,
      clock: clock,
      open: open,
      type: type,
      run: run,
      advance: advance,
      screen: function (role) { return sessionFor(role).screen(); },
      device: deviceOf,
      session: sessionFor,
      registry: registry,
      // The read-only window challenge validators use (challenge/view.js).
      view: function () {
        sessionFor(Object.keys(theLab.devices).map(function (id) { return theLab.devices[id].role; })[0]);
        return CT.require('challenge/view').create({
          lab: theLab, registry: registry,
          deviceId: function (role) { return deviceOf(role).id; },
          facade: function (role) { return labCtrl.forDevice(deviceOf(role).id).lab; },
          modeOf: function (role) { return sessionFor(role).currentModeId(); }
        });
      }
    };
  }

  return { create: create };
});
