// src/ui/views/challenge-view.js — one challenge: task, Check/Hint/Reset/Give up, results, and its own lab. [P3-05]
CT.define('ui/views/challenge-view', ['ui/dom', 'ui/views/sandbox-view'], function (dom, sandboxView) {
  'use strict';

  var TYPE_LABELS = { config: 'Config', troubleshoot: 'Troubleshoot', recall: 'Recall', quiz: 'Quiz' };

  function stars(n) {
    var out = '';
    for (var i = 1; i <= 3; i++) out += i <= n ? '★' : '☆';
    return out;
  }

  function button(label) { return dom.h('button', { className: 'ct-btn', type: 'button' }, label); }

  // deps: { onBack(), onCheck(), onHint(), onGiveUp(), onReset(), labOpts(state) -> sandbox-view opts,
  //         setAbortVisible(bool), overlayHost }
  function create(host, deps) {
    var root = dom.h('div', { className: 'ct-challenge' });
    host.appendChild(root);
    var lab = null;
    var abortHandler = null;
    var shown = null; // the controller state being displayed

    var head = dom.h('div', { className: 'ct-challenge-head' });
    var back = button('← Challenges');
    var titleEl = dom.h('h2', { className: 'ct-challenge-title' });
    var badges = dom.h('span', { className: 'ct-challenge-badges' });
    head.appendChild(back);
    head.appendChild(titleEl);
    head.appendChild(badges);

    var taskEl = dom.h('p', { className: 'ct-task' });
    var actions = dom.h('div', { className: 'ct-challenge-actions' });
    var checkBtn = button('Check');
    var hintBtn = button('Hint');
    var resetBtn = button('Reset');
    var giveUpBtn = button('Give up');
    [checkBtn, hintBtn, resetBtn, giveUpBtn].forEach(function (b) { actions.appendChild(b); });

    var hintsEl = dom.h('div', { className: 'ct-hints' });
    var resultsEl = dom.h('ul', { className: 'ct-results' });
    var outcomeEl = dom.h('div', { className: 'ct-outcome' });
    var labHost = dom.h('div', { className: 'ct-challenge-lab' });
    var choicesEl = dom.h('div', { className: 'ct-choices' });

    [head, taskEl, choicesEl, actions, hintsEl, resultsEl, outcomeEl, labHost].forEach(function (el) { root.appendChild(el); });

    back.addEventListener('click', function () { deps.onBack(); });
    checkBtn.addEventListener('click', function () { deps.onCheck(); render(); });
    hintBtn.addEventListener('click', function () { deps.onHint(); render(); });
    resetBtn.addEventListener('click', function () { deps.onReset(); mountLab(); render(); });
    giveUpBtn.addEventListener('click', function () { deps.onGiveUp(); render(); });

    function mountLab() {
      if (lab) { lab.destroy(); lab = null; }
      dom.clear(labHost);
      if (shown && shown.challenge.type === 'quiz') return; // a quiz has no console
      lab = sandboxView.mount(
        { content: labHost, overlayHost: deps.overlayHost, setAbortVisible: deps.setAbortVisible, onAbort: function (fn) { abortHandler = fn; } },
        Object.assign({ showResets: false }, deps.labOpts(shown))
      );
    }

    function renderOutcome() {
      dom.clear(outcomeEl);
      var a = shown.attempt;
      if (!a.outcome || a.outcome === 'abandoned') return;
      var passed = a.outcome === 'pass';
      outcomeEl.appendChild(dom.h('h3', { className: passed ? 'ct-pass' : 'ct-gaveup' },
        passed ? 'Passed  ' + stars(a.stars) : 'Gave up  ' + stars(0)));
      outcomeEl.appendChild(dom.h('p', null, shown.challenge.explanation));
      if (shown.challenge.type === 'quiz') outcomeEl.appendChild(dom.h('p', { className: 'ct-quiz-answer' }, 'Correct answer: ' + String.fromCharCode(65 + shown.challenge.answer) + '. ' + shown.challenge.choices[shown.challenge.answer]));
      if (shown.solution) {
        outcomeEl.appendChild(dom.h('h4', null, 'Solution'));
        Object.keys(shown.solution).forEach(function (role) {
          outcomeEl.appendChild(dom.h('div', { className: 'ct-solution-role' }, role));
          outcomeEl.appendChild(dom.h('pre', { className: 'ct-solution' }, shown.solution[role].join('\n')));
        });
      }
    }

    function render() {
      if (!shown) return;
      var c = shown.challenge;
      var a = shown.attempt;
      var done = !!a.outcome;
      titleEl.textContent = c.title;
      dom.clear(badges);
      badges.appendChild(dom.h('span', { className: 'ct-badge ct-badge-day' }, 'Day ' + c.day));
      badges.appendChild(dom.h('span', { className: 'ct-badge ct-badge-' + c.type }, TYPE_LABELS[c.type]));
      badges.appendChild(dom.h('span', { className: 'ct-card-diff', title: 'Difficulty' }, stars(c.difficulty)));
      taskEl.textContent = c.task;

      hintBtn.textContent = 'Hint (' + a.hintsUsed + '/' + c.hints.length + ')';
      hintBtn.disabled = done || a.hintsUsed >= c.hints.length;
      var quiz = c.type === 'quiz';
      checkBtn.hidden = c.type === 'recall' || quiz;
      resetBtn.hidden = quiz;
      dom.clear(choicesEl);
      if (quiz) {
        c.choices.forEach(function (text, i) {
          var b = dom.h('button', { className: 'ct-btn ct-choice' + (shown.selected === i && i !== c.answer ? ' ct-choice-wrong' : '') + (done && i === c.answer ? ' ct-choice-right' : ''), type: 'button' }, String.fromCharCode(65 + i) + '. ' + text);
          b.disabled = done;
          b.addEventListener('click', function () { deps.onAnswer(i); render(); });
          choicesEl.appendChild(b);
        });
      }
      checkBtn.disabled = done;
      resetBtn.disabled = done;
      giveUpBtn.disabled = done;

      dom.clear(hintsEl);
      shown.hints.forEach(function (h) { hintsEl.appendChild(dom.h('p', { className: 'ct-hint' }, 'Hint ' + h.number + ': ' + h.text)); });

      dom.clear(resultsEl);
      if (shown.lastCheck) {
        shown.lastCheck.results.forEach(function (r) {
          var li = dom.h('li', { className: r.pass ? 'ct-check-pass' : 'ct-check-fail' });
          li.appendChild(dom.h('span', { className: 'ct-check-mark' }, r.pass ? '✓' : '✗'));
          li.appendChild(dom.h('span', null, ' ' + r.label));
          resultsEl.appendChild(li);
        });
      }
      renderOutcome();
      if (lab) lab.render();
    }

    // Show a challenge the controller just started.
    function open(state) {
      shown = state;
      mountLab();
      render();
      if (lab) lab.focus();
    }

    function abort() { if (abortHandler) abortHandler(); }

    return {
      open: open, render: render, abort: abort,
      focus: function () { if (lab) lab.focus(); },
      close: function () { if (lab) { lab.destroy(); lab = null; } }
    };
  }

  return { create: create };
});
