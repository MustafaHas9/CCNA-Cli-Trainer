// tests/transcripts/phase2/events.test.js — console messages across two cabled devices (P2-04). [P2-04]
CT.define('tests/transcripts/phase2/events.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  var G00 = 'GigabitEthernet0/0';
  var FA1 = 'FastEthernet0/1';

  function pair() {
    var h = harness.create({ preset: 'r1-sw1' });
    h.open('R1');
    h.open('SW1');
    return h;
  }

  function r1NoShut(h) { h.type('R1', 'enable\nconf t\nint g0/0\nno shutdown\n'); }

  return {
    suite: 'phase2-events',
    env: 'any',
    cases: [
      { name: 'R1 "no shutdown" on the cabled port: LINK-5 now, LINEPROTO a second later; SW1 sees LINK-3 up', run: function (t) {
        var h = pair();
        r1NoShut(h);
        t.screen(h.screen('R1'), `
Router(config-if)#no shutdown
Router(config-if)#
%LINK-5-CHANGED: Interface ${G00}, changed state to up

Router(config-if)#`, { match: 'tail' });
        t.screen(h.screen('SW1'), `
Switch>
%LINK-3-UPDOWN: Interface ${FA1}, changed state to up

Switch>`, { match: 'tail' });

        h.advance(1000);
        t.screen(h.screen('R1'), `
Router(config-if)#no shutdown
Router(config-if)#
%LINK-5-CHANGED: Interface ${G00}, changed state to up

%LINEPROTO-5-UPDOWN: Line protocol on Interface ${G00}, changed state to up

Router(config-if)#`, { match: 'tail' });
        t.screen(h.screen('SW1'), `
Switch>
%LINK-3-UPDOWN: Interface ${FA1}, changed state to up

%LINEPROTO-5-UPDOWN: Line protocol on Interface ${FA1}, changed state to up

Switch>`, { match: 'tail' });
      } },

      { name: 'the LINEPROTO up line is absent before 1000 ms and present after', run: function (t) {
        var h = pair();
        r1NoShut(h);
        h.advance(999);
        t.ok(h.screen('R1').indexOf('LINEPROTO') === -1, 'absent at 999 ms');
        t.ok(h.screen('SW1').indexOf('LINEPROTO') === -1);
        h.advance(1);
        t.ok(h.screen('R1').indexOf('LINEPROTO') !== -1, 'present at 1000 ms');
        t.ok(h.screen('SW1').indexOf('LINEPROTO') !== -1);
      } },

      { name: 'SW1 "shutdown" on Fa0/1: LINK-5 down and LINEPROTO down locally, LINK-3 down and LINEPROTO down on R1', run: function (t) {
        var h = pair();
        r1NoShut(h);
        h.advance(1000);
        h.type('SW1', 'enable\nconf t\nint f0/1\nshutdown\n');
        t.screen(h.screen('SW1'), `
Switch(config-if)#shutdown
Switch(config-if)#
%LINK-5-CHANGED: Interface ${FA1}, changed state to administratively down

%LINEPROTO-5-UPDOWN: Line protocol on Interface ${FA1}, changed state to down

Switch(config-if)#`, { match: 'tail' });
        t.screen(h.screen('R1'), `
%LINK-3-UPDOWN: Interface ${G00}, changed state to down

%LINEPROTO-5-UPDOWN: Line protocol on Interface ${G00}, changed state to down

Router(config-if)#`, { match: 'tail' });
      } },

      { name: 'R1 "reload" (saved, Gi0/0 no shut): SW1 sees the link drop, then return after the boot; R1 announces its port after RETURN', run: function (t) {
        var h = pair();
        r1NoShut(h);
        h.advance(1000);
        h.type('R1', 'end\nwrite memory\nreload\n\n');
        t.screen(h.screen('SW1'), `
%LINK-3-UPDOWN: Interface ${FA1}, changed state to down

%LINEPROTO-5-UPDOWN: Line protocol on Interface ${FA1}, changed state to down

Switch>`, { match: 'tail' });
        t.ok(h.screen('R1').indexOf('Press RETURN to get started!') !== -1);

        h.advance(3000);
        t.screen(h.screen('SW1'), `
%LINK-3-UPDOWN: Interface ${FA1}, changed state to up

Switch>`, { match: 'tail' });
        t.screen(h.screen('R1'), `
Press RETURN to get started!

%LINK-5-CHANGED: Interface ${G00}, changed state to up
`, { match: 'tail' });
      } },

      { name: 'a message arriving while R1 shows --More-- appears only after paging ends', run: function (t) {
        var h = pair();
        r1NoShut(h);
        h.advance(1000);
        h.type('R1', 'end\nterminal length 5\nshow version\n');
        t.ok(h.screen('R1').indexOf('--More--') !== -1, 'R1 is paging');
        h.type('SW1', 'enable\nconf t\nint f0/1\nshutdown\n');
        t.ok(h.screen('R1').indexOf('changed state to down') === -1, 'nothing interrupts the page');
        h.type('R1', 'q');
        t.ok(h.screen('R1').indexOf('changed state to down') !== -1, 'the message shows once paging ends');
      } }
    ]
  };
});
