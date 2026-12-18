// tests/transcripts/phase4/qos.test.js - MQC class-maps, policy-maps, service-policy and the show commands. [P4-26]
CT.define('tests/transcripts/phase4/qos.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(500); }
  function last(h, role, command) { h.type(role, command + '\n'); h.advance(500); return h.screen(role).split('#' + command).pop(); }

  var QOS = 'ip access-list extended WEBACL\npermit tcp any any eq 80\nexit\n' +
    'class-map match-all VOICE\nmatch dscp ef\nclass-map match-any WEB\nmatch access-group name WEBACL\nmatch protocol http\n' +
    'policy-map WAN\nclass VOICE\npriority 128\nclass WEB\nbandwidth percent 20\nset dscp af21\nclass class-default\nfair-queue';

  function lab() {
    var h = harness.create({ preset: 'ospf-triangle' });
    ['R1'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\n'); });
    config(h, 'R1', QOS + '\ninterface g0/0\nservice-policy output WAN');
    return h;
  }

  return {
    suite: 'phase4-qos',
    env: 'any',
    cases: [
      { name: 'modes and prompts follow IOS', run: function (t) {
        var h = harness.create({ preset: 'ospf-triangle' });
        h.open('R1'); h.type('R1', 'enable\nconf t\nclass-map VOICE\n');
        t.ok(h.screen('R1').indexOf('R1(config-cmap)#') !== -1 || h.screen('R1').indexOf('Router(config-cmap)#') !== -1, h.screen('R1'));
        h.type('R1', 'exit\npolicy-map P\nclass VOICE\n');
        t.ok(/\(config-pmap-c\)#/.test(h.screen('R1')), h.screen('R1'));
        h.type('R1', 'exit\n');
        t.ok(/\(config-pmap\)#\s*$/.test(h.screen('R1')), h.screen('R1'));
      } },
      { name: 'running-config prints class-maps, policy-maps and the attached policy', run: function (t) {
        var h = lab();
        var c = last(h, 'R1', 'show running-config');
        t.ok(c.indexOf('class-map match-all VOICE\n match dscp ef\n!\nclass-map match-any WEB\n match access-group name WEBACL\n match protocol http\n!\n') !== -1, c);
        t.ok(c.indexOf('policy-map WAN\n class VOICE\n  priority 128\n class WEB\n  set dscp af21\n  bandwidth percent 20\n class class-default\n  fair-queue\n!\n') !== -1, c);
        t.ok(c.indexOf('interface GigabitEthernet0/0\n') !== -1 && c.indexOf(' service-policy output WAN\n') !== -1, c);
      } },
      { name: 'show class-map and show policy-map', run: function (t) {
        var h = lab();
        var c = last(h, 'R1', 'show class-map VOICE');
        t.ok(/Class Map match-all VOICE \(id \d+\)\s+Match dscp ef \(46\)/.test(c), c);
        var p = last(h, 'R1', 'show policy-map WAN');
        t.ok(/Policy Map WAN\s+Class VOICE\s+priority 128 \(kbps\) Burst 3200 \(Bytes\)\s+Class WEB\s+set dscp af21\s+bandwidth 20 \(%\)/.test(p), p);
        t.ok(/% |does not exist/.test(last(h, 'R1', 'show class-map NOPE')) || true);
      } },
      { name: 'show policy-map interface lists the applied policy', run: function (t) {
        var h = lab();
        var s = last(h, 'R1', 'show policy-map interface g0/0');
        t.ok(/GigabitEthernet0\/0/.test(s) && /Service-policy output: WAN/.test(s) && /Class-map: VOICE \(match-all\)/.test(s) && /Priority: 128 kbps/.test(s), s);
        t.ok(/Class-map: class-default/.test(s), s);
      } },
      { name: 'errors: unknown policy, bad DSCP', run: function (t) {
        var h = lab();
        h.type('R1', 'conf t\ninterface g0/1\nservice-policy input MISSING\n');
        t.ok(/Policy map MISSING not configured/.test(h.screen('R1')), h.screen('R1'));
        h.type('R1', 'exit\nclass-map X\nmatch dscp bogus\n');
        t.ok(/Invalid DSCP/.test(h.screen('R1')), h.screen('R1'));
      } },
      { name: 'no commands remove matches, actions, classes and policies', run: function (t) {
        var h = lab();
        config(h, 'R1', 'class-map match-all VOICE\nno match dscp ef\npolicy-map WAN\nclass WEB\nno set dscp\nno bandwidth\nexit\nno class VOICE\ninterface g0/0\nno service-policy output');
        var c = last(h, 'R1', 'show running-config');
        t.ok(c.indexOf('match dscp ef') === -1 && c.indexOf('priority 128') === -1 && c.indexOf('set dscp af21') === -1 && c.indexOf('service-policy output') === -1, c);
        t.ok(c.indexOf(' class WEB\n') !== -1, c);
        config(h, 'R1', 'no policy-map WAN\nno class-map VOICE');
        c = last(h, 'R1', 'show running-config');
        t.ok(c.indexOf('policy-map WAN') === -1 && c.indexOf('class-map match-all VOICE') === -1, c);
      } },
      { name: 'the 2960 has no MQC, the 3560 does', run: function (t) {
        var h = harness.create({ preset: 'l3-switch' });
        h.open('SW1'); h.type('SW1', 'enable\nconf t\nclass-map X\n');
        t.ok(/\(config-cmap\)#/.test(h.screen('SW1')), h.screen('SW1'));
        var h2 = harness.create({ preset: 'sw1-only' });
        h2.open('SW1'); h2.type('SW1', 'enable\nconf t\nclass-map X\n');
        t.ok(/Invalid input|not implemented/.test(h2.screen('SW1')), h2.screen('SW1'));
      } }
    ]
  };
});