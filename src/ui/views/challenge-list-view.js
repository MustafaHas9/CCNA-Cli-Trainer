// src/ui/views/challenge-list-view.js — the browsable, filterable list of challenges. [P3-05]
CT.define('ui/views/challenge-list-view', ['ui/dom'], function (dom) {
  'use strict';

  var TYPE_LABELS = { config: 'Config', troubleshoot: 'Troubleshoot', recall: 'Recall', quiz: 'Quiz' };
  var STATUSES = ['New', 'Due', 'Passed', 'Mastered'];

  function stars(n) {
    var out = '';
    for (var i = 1; i <= 3; i++) out += i <= n ? '★' : '☆';
    return out;
  }

  function select(label, options) {
    var wrap = dom.h('label', { className: 'ct-filter' });
    wrap.appendChild(dom.h('span', null, label));
    var sel = dom.h('select');
    options.forEach(function (o) {
      var opt = dom.h('option', { value: o.value }, o.text);
      sel.appendChild(opt);
    });
    wrap.appendChild(sel);
    return { wrap: wrap, sel: sel };
  }

  // deps: { challenges, maxDay(), statusOf(id) -> 'New'|'Due'|'Passed'|'Mastered', onOpen(id) }
  function create(host, deps) {
    var root = dom.h('div', { className: 'ct-challenge-list' });
    var bar = dom.h('div', { className: 'ct-filters' });
    var list = dom.h('div', { className: 'ct-cards' });
    root.appendChild(bar);
    root.appendChild(list);
    host.appendChild(root);

    var days = [];
    var tags = [];
    deps.challenges.forEach(function (c) {
      if (days.indexOf(c.day) === -1) days.push(c.day);
      c.tags.forEach(function (t) { if (tags.indexOf(t) === -1) tags.push(t); });
    });
    days.sort(function (a, b) { return a - b; });
    tags.sort();

    var f = {
      day: select('Day', [{ value: '', text: 'All' }].concat(days.map(function (d) { return { value: String(d), text: 'Day ' + d }; }))),
      type: select('Type', [{ value: '', text: 'All' }].concat(Object.keys(TYPE_LABELS).map(function (k) { return { value: k, text: TYPE_LABELS[k] }; }))),
      tag: select('Tag', [{ value: '', text: 'All' }].concat(tags.map(function (t) { return { value: t, text: t }; }))),
      status: select('Status', [{ value: '', text: 'All' }].concat(STATUSES.map(function (s) { return { value: s, text: s }; })))
    };
    Object.keys(f).forEach(function (k) {
      bar.appendChild(f[k].wrap);
      f[k].sel.addEventListener('change', render);
    });

    function matches(c) {
      if (c.day > deps.maxDay()) return false;
      if (f.day.sel.value && String(c.day) !== f.day.sel.value) return false;
      if (f.type.sel.value && c.type !== f.type.sel.value) return false;
      if (f.tag.sel.value && c.tags.indexOf(f.tag.sel.value) === -1) return false;
      if (f.status.sel.value && deps.statusOf(c.id) !== f.status.sel.value) return false;
      return true;
    }

    function card(c) {
      var el = dom.h('button', { className: 'ct-card', type: 'button' });
      var status = deps.statusOf(c.id);
      el.appendChild(dom.h('span', { className: 'ct-badge ct-badge-day' }, 'Day ' + c.day));
      el.appendChild(dom.h('span', { className: 'ct-badge ct-badge-' + c.type }, TYPE_LABELS[c.type]));
      el.appendChild(dom.h('span', { className: 'ct-card-title' }, c.title));
      el.appendChild(dom.h('span', { className: 'ct-card-diff', title: 'Difficulty' }, stars(c.difficulty)));
      el.appendChild(dom.h('span', { className: 'ct-badge ct-status ct-status-' + status.toLowerCase() }, status));
      el.addEventListener('click', function () { deps.onOpen(c.id); });
      return el;
    }

    function render() {
      dom.clear(list);
      var shown = deps.challenges.filter(matches);
      if (!shown.length) list.appendChild(dom.h('p', { className: 'ct-note' }, 'No challenges match these filters.'));
      shown.forEach(function (c) { list.appendChild(card(c)); });
    }

    render();
    return {
      render: render,
      // Pre-select a status (used by the Review button).
      setStatus: function (value) { f.status.sel.value = value; render(); }
    };
  }

  return { create: create };
});
