// tests/unit/engine-hidden-words.test.js — a hidden command must not hide the words it shares with visible ones. [P1-07]
CT.define('tests/unit/engine-hidden-words.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  return {
    suite: 'hidden-words',
    env: 'any',
    cases: [
      { name: 'Tab completes "ipv" in global configuration, and "ip?" lists ip and ipv6', run: function (t) {
        var h = harness.create({ preset: 'r1-sw1' });
        h.open('R1');
        h.type('R1', 'enable\nconf t\n');
        var s = h.session('R1');
        'ipv'.split('').forEach(function (c) { s.insertChar(c); });
        s.tab();
        t.equal(s.editorState().buffer, 'ipv6 ');
        while (s.editorState().buffer.length) s.backspace();
        h.type('R1', 'ip?');
        t.ok(/\nip +ipv6/.test(h.screen('R1')), h.screen('R1').slice(-120));
      } }
    ]
  };
});
