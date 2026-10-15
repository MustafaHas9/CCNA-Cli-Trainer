// tests/transcripts/phase2/range-status.test.js — interface range, show interfaces status, mismatch counters (P2-05). [P2-05]
CT.define('tests/transcripts/phase2/range-status.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function fa(n) { return 'FastEthernet0/' + n; }

  function sw() {
    var h = harness.create({ preset: 'sw1-only' });
    h.open('SW1');
    return h;
  }

  function pair() {
    var h = harness.create({ preset: 'r1-sw1' });
    h.open('R1');
    h.open('SW1');
    return h;
  }

  function adminDownBurst(from, to) {
    var out = [];
    for (var n = from; n <= to; n++) out.push('%LINK-5-CHANGED: Interface ' + fa(n) + ', changed state to administratively down\n');
    return out.join('\n');
  }

  function expectInvalid(t, keys, caretCol) {
    var h = sw();
    h.type('SW1', 'enable\nconf t\n' + keys + '\n');
    t.screen(h.screen('SW1'), '\n' + new Array(caretCol + 1).join(' ') + '^\n% Invalid input detected at \'^\' marker.\n\nSwitch(config)#', { match: 'tail' });
  }

  return {
    suite: 'phase2-range-status',
    env: 'any',
    cases: [
      { name: 'interface range + description + shutdown: one LINK-5 per port, in order, then status shows disabled and the name', run: function (t) {
        var h = sw();
        h.type('SW1', 'enable\nterminal length 0\nconf t\ninterface range f0/5 - 12\ndescription ## not in use ##\nshutdown\n');
        t.screen(h.screen('SW1'), `
Switch(config-if-range)#shutdown
Switch(config-if-range)#
${adminDownBurst(5, 12)}
Switch(config-if-range)#`, { match: 'tail' });

        h.type('SW1', 'end\nshow interfaces status\n');
        var screen = h.screen('SW1');
        t.ok(screen.indexOf('Fa0/5     ## not in use ##   disabled     1            auto   auto 10/100BaseTX') !== -1, 'Fa0/5 disabled with its name');
        t.ok(screen.indexOf('Fa0/12    ## not in use ##   disabled     1            auto   auto 10/100BaseTX') !== -1, 'Fa0/12 too');
        t.ok(screen.indexOf('Fa0/4                        notconnect') !== -1, 'Fa0/4 untouched');
        t.ok(screen.indexOf('Fa0/13                       notconnect') !== -1, 'Fa0/13 untouched');
      } },

      { name: 'the range prompt is Switch(config-if-range)#', run: function (t) {
        var h = sw();
        h.type('SW1', 'enable\nconf t\ninterface range f0/5 - 12\n');
        t.ok(h.screen('SW1').indexOf('Switch(config-if-range)#') !== -1);
        t.equal(h.session('SW1').promptText(), 'Switch(config-if-range)#');
      } },

      { name: 'comma lists and the abbreviated "int ra f0/1-2" form are accepted', run: function (t) {
        var h = sw();
        h.type('SW1', 'enable\nconf t\ninterface range f0/5 - 6 , f0/9 - 12\n');
        t.equal(h.session('SW1').promptText(), 'Switch(config-if-range)#');
        h.type('SW1', 'exit\nint ra f0/1-2\n');
        t.equal(h.session('SW1').promptText(), 'Switch(config-if-range)#');
        h.type('SW1', 'shutdown\nend\nshow running-config | section FastEthernet0/[12]$\n');
        t.ok(h.screen('SW1').indexOf('%LINK-5-CHANGED: Interface FastEthernet0/1, changed state to administratively down') !== -1);
        t.ok(h.screen('SW1').indexOf('%LINK-5-CHANGED: Interface FastEthernet0/2, changed state to administratively down') !== -1);
      } },

      { name: '"interface range f0/1 - 30" is invalid with the caret under 30', run: function (t) {
        expectInvalid(t, 'interface range f0/1 - 30', 'Switch(config)#interface range f0/1 - '.length);
      } },

      { name: 'a bad type or a backwards range is invalid at the right token', run: function (t) {
        expectInvalid(t, 'interface range x0/1 - 2', 'Switch(config)#interface range '.length);
        expectInvalid(t, 'interface range f0/9 - 3', 'Switch(config)#interface range f0/9 - '.length);
      } },

      { name: 'truth-table row 2 via the CLI: SW1 status shows a-half / a-100 and the counters grow with time', run: function (t) {
        var h = pair();
        h.type('R1', 'enable\nconf t\nint g0/0\nspeed 100\nduplex full\nno shutdown\nend\n');
        h.advance(1000);
        h.type('SW1', 'enable\nterminal length 0\nshow interfaces status\n');
        t.ok(h.screen('SW1').indexOf('Fa0/1                        connected    1          a-half  a-100 10/100BaseTX') !== -1);

        h.advance(120000);
        h.type('SW1', 'show interfaces f0/1 | include collision\n');
        t.ok(/[1-9]\d* late collision/.test(h.screen('SW1')), 'late collisions on the half-duplex side');
        h.type('R1', 'terminal length 0\nshow interfaces g0/0 | include CRC\nshow interfaces g0/0 | include runts\n');
        t.ok(/[1-9]\d* CRC/.test(h.screen('R1')), 'CRC errors on the full-duplex side');
        t.ok(/[1-9]\d* runts/.test(h.screen('R1')), 'runts on the full-duplex side');
      } },

      { name: 'an up autonegotiated port shows a-full / a-100', run: function (t) {
        var h = pair();
        h.type('R1', 'enable\nconf t\nint g0/0\nno shutdown\nend\n');
        h.advance(1000);
        h.type('SW1', 'enable\nterminal length 0\nshow interfaces status\n');
        t.ok(h.screen('SW1').indexOf('Fa0/1                        connected    1          a-full  a-100 10/100BaseTX') !== -1);
        h.advance(120000);
        h.type('SW1', 'show interfaces f0/1 | include late\n');
        t.ok(/\b0 late collision/.test(h.screen('SW1')), 'no mismatch means no errors');
      } },

      { name: 'show interfaces status has a header row and is not offered on a router', run: function (t) {
        var h = sw();
        h.type('SW1', 'enable\nterminal length 0\nshow interfaces status\n');
        t.ok(h.screen('SW1').indexOf('Port      Name               Status       Vlan       Duplex  Speed Type') !== -1);
        var r = harness.create({ preset: 'r1-only' });
        r.open('R1');
        r.type('R1', 'enable\nshow interfaces status\n');
        t.ok(r.screen('R1').indexOf('Port      Name') === -1, 'a router has no status table');
      } }
    ]
  };
});
