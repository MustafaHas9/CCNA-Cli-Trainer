// tests/unit/engine-pager.test.js — pager page-slicing and pipe output-modifier unit tests. [P1-09]
CT.define('tests/unit/engine-pager.test', ['engine/pager', 'engine/pipe'], function (pager, pipe) {
  'use strict';

  function lines(n) {
    var out = [];
    for (var i = 1; i <= n; i++) out.push('line' + i);
    return out;
  }

  var SAMPLE = [
    'interface GigabitEthernet0/0',
    ' description to SW1',
    ' ip address 192.168.1.1 255.255.255.0',
    'interface GigabitEthernet0/1',
    ' shutdown',
    '!',
    'line con 0',
    ' login',
    'line vty 0 4',
    ' login'
  ];

  return {
    suite: 'engine-pager',
    env: 'any',
    cases: [
      { name: 'firstPage splits at length-1, with a nonempty rest', run: function (t) {
        var page = pager.firstPage(lines(10), 5);
        t.deepEqual(page.shown, ['line1', 'line2', 'line3', 'line4']);
        t.deepEqual(page.rest, ['line5', 'line6', 'line7', 'line8', 'line9', 'line10']);
      } },

      { name: 'firstPage shows everything when it fits in one screen', run: function (t) {
        var page = pager.firstPage(lines(4), 24);
        t.deepEqual(page.shown, lines(4));
        t.deepEqual(page.rest, []);
      } },

      { name: 'length 0 disables paging entirely', run: function (t) {
        var page = pager.firstPage(lines(100), 0);
        t.equal(page.shown.length, 100);
        t.deepEqual(page.rest, []);
      } },

      { name: 'spacePage takes another full page from the remainder', run: function (t) {
        var page = pager.spacePage(lines(6), 5);
        t.deepEqual(page.shown, ['line1', 'line2', 'line3', 'line4']);
        t.deepEqual(page.rest, ['line5', 'line6']);
      } },

      { name: 'onePage (Enter) takes exactly one line', run: function (t) {
        var page = pager.onePage(lines(3));
        t.deepEqual(page.shown, ['line1']);
        t.deepEqual(page.rest, ['line2', 'line3']);
        t.deepEqual(pager.onePage([]).shown, []);
      } },

      { name: 'pipe include keeps only matching lines', run: function (t) {
        var res = pipe.apply(SAMPLE, 'include', 'login');
        t.deepEqual(res.lines, [' login', ' login']);
      } },

      { name: 'pipe exclude drops matching lines', run: function (t) {
        var res = pipe.apply(SAMPLE, 'exclude', 'line');
        t.deepEqual(res.lines, [
          'interface GigabitEthernet0/0', ' description to SW1', ' ip address 192.168.1.1 255.255.255.0',
          'interface GigabitEthernet0/1', ' shutdown', '!', ' login', ' login'
        ]);
      } },

      { name: 'pipe begin starts at the first match', run: function (t) {
        var res = pipe.apply(SAMPLE, 'begin', 'GigabitEthernet0/1');
        t.deepEqual(res.lines, ['interface GigabitEthernet0/1', ' shutdown', '!', 'line con 0', ' login', 'line vty 0 4', ' login']);
      } },

      { name: 'pipe section keeps a matching line plus its indented children', run: function (t) {
        var res = pipe.apply(SAMPLE, 'section', 'GigabitEthernet0/0');
        t.deepEqual(res.lines, ['interface GigabitEthernet0/0', ' description to SW1', ' ip address 192.168.1.1 255.255.255.0']);
      } },

      { name: 'a bad regex is reported as an error with no output', run: function (t) {
        var res = pipe.apply(SAMPLE, 'include', '(');
        t.equal(res.error, true);
        t.equal(res.lines, undefined);
      } }
    ]
  };
});
