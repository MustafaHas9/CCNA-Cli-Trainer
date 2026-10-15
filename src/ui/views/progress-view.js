// src/ui/views/progress-view.js — mastery per day, accuracy per tag, and the most recent attempts. [P3-06]
CT.define('ui/views/progress-view', ['ui/dom', 'util/time'], function (dom, time) {
  'use strict';

  var OUTCOME_LABELS = { pass: 'Passed', 'gave-up': 'Gave up', abandoned: 'Abandoned' };

  function stars(n) {
    var out = '';
    for (var i = 1; i <= 3; i++) out += i <= n ? '★' : '☆';
    return out;
  }

  function when(ms) {
    return ms ? time.stamp(ms) : '';
  }

  function seconds(ms) {
    var s = Math.round((ms || 0) / 1000);
    return s >= 60 ? Math.floor(s / 60) + 'm ' + (s % 60) + 's' : s + 's';
  }

  function table(headers, rows) {
    var t = dom.h('table', { className: 'ct-table' });
    var head = dom.h('tr');
    headers.forEach(function (h) { head.appendChild(dom.h('th', null, h)); });
    t.appendChild(head);
    rows.forEach(function (r) {
      var tr = dom.h('tr');
      r.forEach(function (cell) { tr.appendChild(dom.h('td', null, String(cell))); });
      t.appendChild(tr);
    });
    return t;
  }

  // deps: { summary() -> actions.progressSummary }
  function create(host, deps) {
    var root = dom.h('div', { className: 'ct-progress' });
    host.appendChild(root);

    function render() {
      var s = deps.summary();
      dom.clear(root);

      root.appendChild(dom.h('h2', null, 'Progress'));
      root.appendChild(dom.h('p', { className: 'ct-note' }, s.due ? s.due + ' challenge(s) due for review.' : 'Nothing is due for review.'));

      root.appendChild(dom.h('h3', null, 'Mastery by day'));
      root.appendChild(s.perDay.length
        ? table(['Day', 'Topic', 'Tried', 'Mastered', 'Mastery'], s.perDay.map(function (d) {
          return ['Day ' + d.day, d.title, d.tried + '/' + d.total, d.mastered + '/' + d.total, d.percent + '%'];
        }))
        : dom.h('p', { className: 'ct-note' }, 'No challenge packs are unlocked.'));

      root.appendChild(dom.h('h3', null, 'Accuracy by topic'));
      root.appendChild(s.perTag.length
        ? table(['Topic', 'Attempts', 'Passed', 'Accuracy'], s.perTag.map(function (t) { return [t.tag, t.attempts, t.passes, t.percent + '%']; }))
        : dom.h('p', { className: 'ct-note' }, 'Finish a challenge to see your accuracy.'));

      root.appendChild(dom.h('h3', null, 'Last attempts'));
      root.appendChild(s.recent.length
        ? table(['When', 'Challenge', 'Day', 'Result', 'Stars', 'Hints', 'Time'], s.recent.map(function (a) {
          return [when(a.endedAt), a.title, a.day, OUTCOME_LABELS[a.outcome] || a.outcome, a.outcome === 'pass' ? stars(a.stars) : '', a.hintsUsed, seconds(a.durationMs)];
        }))
        : dom.h('p', { className: 'ct-note' }, 'No attempts yet.'));
    }

    return { render: render };
  }

  return { create: create };
});
