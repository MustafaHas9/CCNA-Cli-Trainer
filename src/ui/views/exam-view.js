// src/ui/views/exam-view.js - mock exam screen: setup, question by question with a countdown, and the results. [P4-35]
CT.define('ui/views/exam-view', ['ui/dom'], function (dom) {
  'use strict';

  function button(label) { return dom.h('button', { className: 'ct-btn', type: 'button' }, label); }
  function clockText(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    var m = Math.floor(s / 60);
    return (m < 10 ? '0' : '') + m + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
  }

  // deps: { available(): how many questions can be drawn, build({ count, minutes }) -> exam, grade(exam, answers) -> result, now() }
  function create(host, deps) {
    var root = dom.h('div', { className: 'ct-exam' });
    host.appendChild(root);
    var state = null; // { exam, answers, flagged, index, endsAt, result }

    function setup() {
      state = null;
      dom.clear(root);
      root.appendChild(dom.h('h2', null, 'Mock exam'));
      var n = deps.available();
      root.appendChild(dom.h('p', { className: 'ct-note' }, 'Multiple-choice questions drawn at random from the quiz packs you have unlocked (' + n + ' available). Answers are only marked when you finish.'));
      var counts = [10, 20, 30, 50].filter(function (c) { return c < n; }).concat([n]);
      var row = dom.h('div', { className: 'ct-exam-setup' });
      var sel = dom.h('select', { className: 'ct-exam-count' });
      counts.forEach(function (c) { sel.appendChild(dom.h('option', { value: String(c) }, c === n ? 'All ' + c + ' questions' : c + ' questions')); });
      row.appendChild(dom.h('label', null, 'Length '));
      row.appendChild(sel);
      var mins = dom.h('select', { className: 'ct-exam-minutes' });
      [['0', 'No time limit'], ['15', '15 minutes'], ['30', '30 minutes'], ['60', '60 minutes']].forEach(function (o) { mins.appendChild(dom.h('option', { value: o[0] }, o[1])); });
      row.appendChild(dom.h('label', null, ' Time '));
      row.appendChild(mins);
      var start = button('Start exam');
      start.disabled = n === 0;
      start.addEventListener('click', function () {
        var minutes = Number(mins.value);
        var exam = deps.build({ count: Number(sel.value), minutes: minutes });
        state = { exam: exam, answers: exam.questions.map(function () { return null; }), flagged: exam.questions.map(function () { return false; }), index: 0, endsAt: minutes ? deps.now() + minutes * 60000 : null, result: null };
        render();
      });
      row.appendChild(start);
      root.appendChild(row);
      if (n === 0) root.appendChild(dom.h('p', { className: 'ct-note' }, 'No quiz questions are unlocked yet (see Settings: course day).'));
    }

    function finish() {
      state.result = deps.grade(state.exam, state.answers);
      render();
    }

    function question() {
      var q = state.exam.questions[state.index];
      var top = dom.h('div', { className: 'ct-exam-head' });
      top.appendChild(dom.h('span', { className: 'ct-badge' }, 'Question ' + (state.index + 1) + ' of ' + state.exam.questions.length));
      var timer = dom.h('span', { className: 'ct-exam-timer' }, state.endsAt ? clockText(state.endsAt - deps.now()) : 'No time limit');
      top.appendChild(timer);
      root.appendChild(top);
      root.appendChild(dom.h('p', { className: 'ct-task' }, q.question));
      var choices = dom.h('div', { className: 'ct-choices' });
      q.choices.forEach(function (text, i) {
        var b = dom.h('button', { className: 'ct-btn ct-choice' + (state.answers[state.index] === i ? ' ct-choice-picked' : ''), type: 'button' }, String.fromCharCode(65 + i) + '. ' + text);
        b.addEventListener('click', function () { state.answers[state.index] = i; render(); });
        choices.appendChild(b);
      });
      root.appendChild(choices);
      var nav = dom.h('div', { className: 'ct-challenge-actions' });
      var prev = button('Previous');
      prev.disabled = state.index === 0;
      prev.addEventListener('click', function () { state.index--; render(); });
      var next = button('Next');
      next.disabled = state.index === state.exam.questions.length - 1;
      next.addEventListener('click', function () { state.index++; render(); });
      var flag = button(state.flagged[state.index] ? 'Unflag' : 'Flag for review');
      flag.addEventListener('click', function () { state.flagged[state.index] = !state.flagged[state.index]; render(); });
      var done = button('Finish exam');
      done.addEventListener('click', function () {
        var open = state.answers.filter(function (a) { return a === null; }).length;
        if (open && !window.confirm(open + ' question(s) are unanswered. Finish anyway?')) return;
        finish();
      });
      [prev, next, flag, done].forEach(function (b) { nav.appendChild(b); });
      root.appendChild(nav);
      var palette = dom.h('div', { className: 'ct-exam-palette' });
      state.exam.questions.forEach(function (x, i) {
        var b = dom.h('button', { className: 'ct-btn ct-exam-q' + (i === state.index ? ' ct-nav-active' : '') + (state.answers[i] !== null ? ' ct-exam-answered' : '') + (state.flagged[i] ? ' ct-exam-flagged' : ''), type: 'button' }, String(i + 1));
        b.addEventListener('click', function () { state.index = i; render(); });
        palette.appendChild(b);
      });
      root.appendChild(palette);
    }

    function results() {
      var r = state.result;
      root.appendChild(dom.h('h2', { className: r.pass ? 'ct-pass' : 'ct-gaveup' }, (r.pass ? 'Pass' : 'Not passed') + ' - ' + r.correct + ' / ' + r.total + ' (' + r.percent + '%)'));
      root.appendChild(dom.h('p', { className: 'ct-note' }, 'The passing mark in this trainer is 82.5%.' + (r.unanswered ? ' ' + r.unanswered + ' question(s) were left unanswered.' : '')));
      var table = dom.h('table', { className: 'ct-table' });
      var head = dom.h('tr');
      ['Topic', 'Correct', 'Total'].forEach(function (h) { head.appendChild(dom.h('th', null, h)); });
      table.appendChild(head);
      Object.keys(r.byTag).sort().forEach(function (t) {
        var tr = dom.h('tr');
        [t, r.byTag[t].correct, r.byTag[t].total].forEach(function (c) { tr.appendChild(dom.h('td', null, String(c))); });
        table.appendChild(tr);
      });
      root.appendChild(table);
      if (r.wrong.length) root.appendChild(dom.h('h3', null, 'Review (' + r.wrong.length + ')'));
      r.wrong.forEach(function (w) {
        var card = dom.h('div', { className: 'ct-exam-review' });
        card.appendChild(dom.h('p', { className: 'ct-task' }, (w.index + 1) + '. ' + w.question.question));
        card.appendChild(dom.h('p', { className: 'ct-check-fail' }, 'Your answer: ' + (w.answer === null ? '(none)' : String.fromCharCode(65 + w.answer) + '. ' + w.question.choices[w.answer])));
        card.appendChild(dom.h('p', { className: 'ct-check-pass' }, 'Correct: ' + String.fromCharCode(65 + w.question.correct) + '. ' + w.question.choices[w.question.correct]));
        card.appendChild(dom.h('p', null, w.question.explanation));
        root.appendChild(card);
      });
      var again = button('New exam');
      again.addEventListener('click', setup);
      root.appendChild(again);
    }

    function render() {
      if (!state) return;
      dom.clear(root);
      if (state.result) results(); else question();
    }

    // Called on the app's short timer: the countdown, and the exam ends by itself when time is up.
    function tick() {
      if (!state || state.result || !state.endsAt) return;
      var left = state.endsAt - deps.now();
      if (left <= 0) { finish(); return; }
      var el = root.querySelector('.ct-exam-timer');
      if (el) el.textContent = clockText(left);
    }

    setup();
    return { tick: tick, reset: function () { if (!state || state.result) setup(); } };
  }

  return { create: create };
});