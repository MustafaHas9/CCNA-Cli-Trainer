// src/ui/views/labs-view.js — the lab list (two groups) and the lab screen: instructions, topology and terminals.
CT.define('ui/views/labs-view', ['ui/dom', 'ui/views/sandbox-view'], function (dom, sandboxView) {
  'use strict';

  var GROUPS = [
    { id: 'exam', title: 'Exam CLI', note: 'v1.1 objectives that say configure, verify or interpret: know the commands and the output.' },
    { id: 'deeper', title: 'Deeper understanding', note: 'Objectives you mostly need to explain. Doing them in the CLI helps the ideas stick.' }
  ];

  function button(label, onClick) {
    var b = dom.h('button', { className: 'ct-btn', type: 'button' }, label);
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }

  function add(parent, tag, className, text) {
    var el = dom.h(tag, { className: className }, text);
    parent.appendChild(el);
    return el;
  }

  // A divider that can be dragged or moved with the arrow keys. apply(x, y) receives a pointer position.
  function splitter(className, label, apply, nudge) {
    var el = dom.h('div', { className: className, role: 'separator', tabindex: '0', title: label, 'aria-label': label });
    el.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      function move(ev) { apply(ev.clientX, ev.clientY); }
      function up() { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); }
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
    });
    el.addEventListener('keydown', function (e) {
      var step = { ArrowLeft: -20, ArrowUp: -20, ArrowRight: 20, ArrowDown: 20 }[e.key];
      if (!step) return;
      e.preventDefault();
      nudge(step);
    });
    return el;
  }

  // deps: { labs, open(lab) -> handle, snapshot(handle), grade(handle), shell: { overlayHost, setAbortVisible }, now() }
  function create(host, deps) {
    var listEl = add(host, 'div', 'ct-lab-list');
    var labEl = add(host, 'div', 'ct-lab');
    labEl.hidden = true;
    var current = null; // { lab, handle, sandbox, answers, results, startedAt }
    var best = {};
    var abortHandler = null;
    var layout = { side: false, hidden: false };
    var taskList, scoreEl, timerEl, body, work;

    function renderList() {
      dom.clear(listEl);
      GROUPS.forEach(function (g) {
        add(listEl, 'h2', 'ct-lab-group', g.title);
        add(listEl, 'p', 'ct-note', g.note);
        var cards = add(listEl, 'div', 'ct-cards');
        deps.labs.filter(function (l) { return l.group === g.id; }).forEach(function (lab) {
          var card = add(cards, 'button', 'ct-lab-card');
          card.setAttribute('type', 'button');
          add(card, 'span', 'ct-badge ct-badge-day', lab.objectives.join(', '));
          add(card, 'span', 'ct-lab-card-title', lab.title);
          add(card, 'span', 'ct-note', lab.tasks.length + ' tasks · ' + lab.minutes + ' min');
          add(card, 'span', 'ct-badge', ['', 'Easy', 'Medium', 'Hard'][lab.level]);
          if (best[lab.id] !== undefined) add(card, 'span', 'ct-badge ct-status-passed', 'Best ' + best[lab.id] + '/' + lab.tasks.length);
          card.addEventListener('click', function () { openLab(lab); });
        });
      });
    }

    function showList() {
      listEl.hidden = false;
      labEl.hidden = true;
      deps.shell.setAbortVisible(false);
      renderList();
    }

    function setVar(name, value) { labEl.style.setProperty(name, value + 'px'); }
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

    function applyLayout() {
      labEl.className = 'ct-lab' + (layout.side ? ' ct-lab-side' : '') + (layout.hidden ? ' ct-lab-noinfo' : '');
    }

    function mountSandbox() {
      var c = current;
      if (c.sandbox) c.sandbox.destroy();
      dom.clear(work);
      c.handle = deps.open(c.lab);
      c.sandbox = sandboxView.mount(
        { content: work, overlayHost: deps.shell.overlayHost, setAbortVisible: deps.shell.setAbortVisible, onAbort: function (fn) { abortHandler = fn; } },
        {
          showResets: false,
          terminals: c.handle.runtime.entries.map(function (e) { return { id: e.id, title: function () { return e.device.running.hostname; }, session: e.session }; }),
          snapshot: function () { return deps.snapshot(c.handle); }
        }
      );
      var root = work.firstChild;
      var canvas = root.querySelector('.ct-canvas-host');
      function size() { return canvas.getBoundingClientRect(); }
      root.insertBefore(splitter('ct-split-topo', 'Resize topology', function (x, y) {
        var r = root.getBoundingClientRect();
        if (layout.side) setVar('--topo-w', clamp(x - r.left, 260, r.width - 420));
        else setVar('--topo-h', clamp(y - r.top, 110, r.height - 200));
      }, function (step) {
        if (layout.side) setVar('--topo-w', clamp(size().width + step, 260, root.clientWidth - 420));
        else setVar('--topo-h', clamp(size().height + step, 110, root.clientHeight - 200));
      }), canvas.nextSibling);
      var start = c.handle.runtime.byRole(c.lab.start);
      if (start) c.sandbox.activate(start.id);
    }

    function renderTasks() {
      var c = current;
      dom.clear(taskList);
      var passed = 0;
      var graded = false;
      c.lab.tasks.forEach(function (task, i) {
        var li = add(taskList, 'li', 'ct-task-item');
        task.text.split('\n').forEach(function (line, n) { add(li, 'p', n ? 'ct-task-line' : 'ct-task-line ct-task-lead', line); });
        var result = c.results && c.results[i];
        if (task.question) {
          var picked = c.answers[i];
          var done = picked !== undefined;
          task.question.choices.forEach(function (text, k) {
            var b = button(String.fromCharCode(65 + k) + '. ' + text, function () { c.answers[i] = k; renderTasks(); c.sandbox.focus(); });
            b.className = 'ct-btn ct-choice' + (done && k === task.question.answer ? ' ct-choice-right' : '') + (picked === k && k !== task.question.answer ? ' ct-choice-wrong' : '');
            b.disabled = done;
            li.appendChild(b);
          });
          if (done) {
            graded = true;
            var right = picked === task.question.answer;
            if (right) { passed++; li.className += ' ct-task-done'; }
            add(li, 'p', right ? 'ct-pass' : 'ct-check-fail', (right ? '✓ Correct. ' : '✗ Not quite. ') + task.question.explain);
          }
        } else if (result) {
          graded = true;
          if (result.pass) { passed++; li.className += ' ct-task-done'; add(li, 'p', 'ct-pass', '✓ Done'); }
          else result.failed.forEach(function (label) { add(li, 'p', 'ct-check-fail', '✗ ' + label); });
        }
        if (task.hint) {
          var d = add(li, 'details', 'ct-hint');
          add(d, 'summary', null, 'Hint');
          add(d, 'p', null, task.hint);
        }
      });
      scoreEl.textContent = graded ? 'Score ' + passed + '/' + c.lab.tasks.length : '';
      if (graded) best[c.lab.id] = Math.max(best[c.lab.id] || 0, passed);
    }

    function openLab(lab) {
      dom.clear(labEl);
      current = { lab: lab, handle: null, sandbox: current && current.sandbox, answers: {}, results: null, startedAt: deps.now() };
      var head = add(labEl, 'div', 'ct-lab-head');
      head.appendChild(button('← Labs', showList));
      add(head, 'h2', 'ct-challenge-title', lab.title);
      timerEl = add(head, 'span', 'ct-lab-timer');
      scoreEl = add(head, 'strong', 'ct-lab-score');
      var spacer = add(head, 'span', 'ct-nav-anchor');
      spacer.setAttribute('aria-hidden', 'true');
      var hide = button(layout.hidden ? 'Show instructions' : 'Hide instructions', function () {
        layout.hidden = !layout.hidden;
        hide.textContent = layout.hidden ? 'Show instructions' : 'Hide instructions';
        applyLayout();
        current.sandbox.focus();
      });
      var side = button(layout.side ? 'Stack windows' : 'Side by side', function () {
        layout.side = !layout.side;
        side.textContent = layout.side ? 'Stack windows' : 'Side by side';
        applyLayout();
        current.sandbox.focus();
      });
      head.appendChild(hide);
      head.appendChild(side);
      head.appendChild(button('Reset lab', function () { openLab(lab); }));
      var check = button('Check lab', function () { current.results = deps.grade(current.handle); renderTasks(); current.sandbox.focus(); });
      check.className = 'ct-btn ct-primary';
      head.appendChild(check);

      body = add(labEl, 'div', 'ct-lab-body');
      var info = add(body, 'div', 'ct-lab-info');
      add(info, 'p', 'ct-lab-scenario', lab.scenario);
      taskList = add(info, 'ol', 'ct-task-list');
      var solution = add(info, 'details', 'ct-lab-solution');
      add(solution, 'summary', null, 'Show solution');
      Object.keys(lab.solution).forEach(function (role) {
        add(solution, 'div', 'ct-solution-role', role);
        add(solution, 'pre', 'ct-solution', lab.solution[role].join('\n'));
      });
      body.appendChild(splitter('ct-split-info', 'Resize instructions', function (x) {
        setVar('--info-w', clamp(x - body.getBoundingClientRect().left, 240, 640));
      }, function (step) { setVar('--info-w', clamp(info.getBoundingClientRect().width + step, 240, 640)); }));
      work = add(body, 'div', 'ct-lab-work');

      listEl.hidden = true;
      labEl.hidden = false;
      applyLayout();
      mountSandbox();
      renderTasks();
      tick();
      current.sandbox.focus();
    }

    function tick() {
      if (!current || labEl.hidden) return;
      var s = Math.floor((deps.now() - current.startedAt) / 1000);
      var sec = s % 60;
      timerEl.textContent = Math.floor(s / 60) + ':' + (sec < 10 ? '0' : '') + sec + ' / ' + current.lab.minutes + ':00';
      current.sandbox.render();
    }

    renderList();
    return {
      tick: tick,
      abort: function () { if (abortHandler && !labEl.hidden) abortHandler(); },
      focus: function () { if (current && !labEl.hidden) current.sandbox.focus(); }
    };
  }

  return { create: create };
});
