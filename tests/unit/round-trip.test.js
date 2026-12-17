// tests/unit/round-trip.test.js — render(replay(render(x))) === render(x), for the factory device
// and for every spec's examples (ARCHITECTURE §6.15). Also exercises config-loader's per-line
// error reporting directly. [P1-10]
CT.define('tests/unit/round-trip.test', ['app/plugins', 'model/device', 'devices/cisco-2911', 'devices/cisco-2960', 'devices/cisco-3560', 'engine/running-config', 'engine/config-loader'], function (plugins, device, profile, switchProfile, l3Profile, runningConfig, configLoader) {
  'use strict';

  function allSpecs(registry) {
    return Object.keys(registry.specsById).map(function (id) { return registry.specsById[id]; });
  }

  function bodyText(dev, registry) {
    return runningConfig.renderBody(dev.profile, dev.running, allSpecs(registry)).join('\n');
  }

  return {
    suite: 'round-trip',
    env: 'any',
    cases: [
      { name: 'the factory device round-trips through replay with no errors', run: function (t) {
        var registry = plugins.collect();
        var dev1 = device.create(profile, 'dev-a', 'A');
        var text = bodyText(dev1, registry);

        var dev2 = device.create(profile, 'dev-b', 'B');
        var result = configLoader.replay(dev2, text, registry);

        t.deepEqual(result.errors, []);
        t.equal(bodyText(dev2, registry), text);
      } },

      { name: "every spec's examples round-trip (applied on top of the factory default)", run: function (t) {
        var registry = plugins.collect();
        Object.keys(registry.specsById).forEach(function (id) {
          var spec = registry.specsById[id];
          (spec.examples || []).forEach(function (example) {
            var model = spec.examplesOn === 'l3' ? l3Profile : (spec.examplesOn === 'switch' ? switchProfile : profile);
            var dev1 = device.create(model, 'dev-a', 'A');
            var setup = configLoader.replay(dev1, example, registry);
            t.deepEqual(setup.errors, [], 'example "' + example + '" (' + id + ') applies cleanly');

            var text = bodyText(dev1, registry);
            var dev2 = device.create(model, 'dev-b', 'B');
            var result = configLoader.replay(dev2, text, registry);

            t.deepEqual(result.errors, [], 'round-trip of "' + example + '" (' + id + ') replays with no errors');
            t.equal(bodyText(dev2, registry), text, 'round-trip of "' + example + '" (' + id + ') is stable');
          });
        });
      } },

      { name: 'replay keeps applying later lines after an earlier one errors, and reports the error', run: function (t) {
        var registry = plugins.collect();
        var dev = device.create(profile, 'dev-c', 'C');
        var result = configLoader.replay(dev, 'hostname R9\nfoo bar\n', registry);

        t.deepEqual(result.errors, [{ lineNo: 2, text: 'foo bar', message: "% Invalid input detected at '^' marker." }]);
        t.equal(dev.running.hostname, 'R9');
      } }
    ]
  };
});
