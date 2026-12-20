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

  // deps: { labs, open(lab, work) -> handle, capture(handle) -> work or null, records: { get(id), saveBest(id, n), saveWork(id, work) }, newSeed(), vary(lab, seed), snapshot(handle), grade(handle), shell: { overlayHost, setAbortVisible }, now() }
  function create(host, deps) {
    var listEl = add(host, 'div', 'ct-lab-list');
    var labEl = add(host, 'div', 'ct-lab');
    labEl.hidden = true;
    var current = null; // { lab, handle, sandbox, answers, results, startedAt }
    var abortHandler = null;
    var layout = { side: false, hidden: false };
    var taskList, scoreEl, timerEl, body, work;

    // The ways a finish was not clean: [text]. Used by the list and by the lab header.
    function doneFlags(d) {
      var out = [];
      if (d.overTime) out.push('Over time');
      if (d.hints) out.push('Hint used');
      if (d.solution) out.push('Solution viewed');
      return out;
    }

    function clock(ms) {
      var s = Math.floor(ms / 1000);
      return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
    }

    // The badges in the lab header: finished, over time, hint used, solution viewed. Redrawn only when they change.
    function renderFlags() {
      var c = current;
      if (!c || !c.flagsEl) return;
      var elapsed = c.finished ? c.finished.elapsed : deps.now() - c.startedAt;
      var over = c.finished ? c.finished.overTime : elapsed > c.lab.minutes * 60000;
      var shown = [];
      if (c.finished) shown.push(['ct-status-passed', '✓ Complete in ' + clock(c.finished.elapsed)]);
      doneFlags({ overTime: over, hints: c.flags.hint, solution: c.flags.solution }).forEach(function (f) { shown.push(['ct-badge-warn', f]); });
      var key = JSON.stringify(shown);
      if (key === c.flagsKey) return;
      c.flagsKey = key;
      dom.clear(c.flagsEl);
      shown.forEach(function (s) { add(c.flagsEl, 'span', 'ct-badge ' + s[0], s[1]); });
    }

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
          var record = deps.records.get(lab.id);
          if (record.done) {
            add(card, 'span', 'ct-badge ct-status-passed', 'Completed');
            doneFlags(record.done).forEach(function (f) { var b = add(card, 'span', 'ct-badge ct-badge-warn', f); b.title = 'On the last completed run'; });
          }
          if (record.work) {
            add(card, 'span', 'ct-badge ct-status-due', 'In progress');
            var w = record.work;
            doneFlags({ overTime: (w.elapsed || 0) > lab.minutes * 60000, hints: w.flags && w.flags.hint, solution: w.flags && w.flags.solution }).forEach(function (f) { add(card, 'span', 'ct-badge ct-badge-warn', f); });
          }
          if (record.best !== undefined) add(card, 'span', 'ct-badge ct-status-passed', 'Best ' + record.best + '/' + lab.tasks.length);
          card.addEventListener('click', function () { openLab(lab); });
        });
      });
    }

    // Keeps the open lab's configuration, answers and time, so closing the page loses nothing.
    function save() {
      if (!current || !current.handle || labEl.hidden || host.hidden || current.finished) return;
      var work = deps.capture(current.handle);
      var answered = Object.keys(current.answers).length > 0;
      if (!current.restored && !answered && !work.touched) return;
      var elapsed = deps.now() - current.startedAt;
      var last = deps.records.get(current.lab.id).work;
      var next = { devices: work.devices, answers: current.answers, elapsed: elapsed, seed: current.seed, flags: current.flags };
      // The clock alone is not worth a write; it is stored along with the next real change or on leaving.
      if (last && JSON.stringify([last.devices, last.answers, last.flags]) === JSON.stringify([next.devices, next.answers, next.flags]) && !current.leaving) return;
      deps.records.saveWork(current.lab.id, next);
    }

    function leave() {
      if (!current) return;
      current.leaving = true;
      save();
      current.leaving = false;
    }

    function showList() {
      leave();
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
      c.handle = deps.open(c.lab, c.saved);
      c.sandbox = sandboxView.mount(
        { content: work, overlayHost: deps.shell.overlayHost, setAbortVisible: deps.shell.setAbortVisible, onAbort: function (fn) { abortHandler = fn; } },
        {
          showResets: false,
          tightDiagram: true,
          // The panel takes the diagram's shape: its height follows the picture's aspect (see --topo-h in zlabs.css).
          onDiagramFit: function (w, h) { labEl.style.setProperty('--topo-aspect', String(h / w)); labEl.style.setProperty('--topo-vh', String(Math.round(h))); },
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
          d.addEventListener('toggle', function () { if (d.open) { c.flags.hint = true; renderFlags(); } });
        }
      });
      scoreEl.textContent = graded ? 'Score ' + passed + '/' + c.lab.tasks.length : '';
      if (graded) deps.records.saveBest(c.lab.id, passed);
      // Every task done after a Check lab: the lab is finished. Record how it went and stop being "in progress".
      if (c.results && passed === c.lab.tasks.length && !c.finished) {
        var spent = deps.now() - c.startedAt;
        c.finished = { elapsed: spent, overTime: spent > c.lab.minutes * 60000 };
        deps.records.saveDone(c.lab.id, { at: deps.now(), elapsed: spent, minutes: c.lab.minutes, overTime: c.finished.overTime, hints: c.flags.hint, solution: c.flags.solution });
      }
      renderFlags();
    }

    function openLab(base) {
      dom.clear(labEl);
      var saved = deps.records.get(base.id).work || null;
      // Saved work keeps the values it was done with; a fresh start gets new ones (seed 0 is the lab as written).
      var seed = saved ? saved.seed || 0 : deps.newSeed();
      var lab = deps.vary(base, seed);
      current = {
        lab: lab, seed: seed, handle: null, sandbox: current && current.sandbox, results: null, saved: saved, restored: !!saved,
        answers: saved ? Object.assign({}, saved.answers) : {},
        flags: saved && saved.flags ? { hint: !!saved.flags.hint, solution: !!saved.flags.solution } : { hint: false, solution: false },
        startedAt: deps.now() - (saved && saved.elapsed || 0)
      };
      var head = add(labEl, 'div', 'ct-lab-head');
      head.appendChild(button('← Labs', showList));
      add(head, 'h2', 'ct-challenge-title', lab.title);
      timerEl = add(head, 'span', 'ct-lab-timer');
      scoreEl = add(head, 'strong', 'ct-lab-score');
      current.flagsEl = add(head, 'span', 'ct-lab-flags');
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
      // Reset throws the saved work away and starts the lab again.
      head.appendChild(button('Reset lab', function () { deps.records.saveWork(lab.id, null); openLab(base); }));
      var check = button('Check lab', function () { current.results = deps.grade(current.handle); renderTasks(); current.sandbox.focus(); });
      check.className = 'ct-btn ct-primary';
      head.appendChild(check);

      body = add(labEl, 'div', 'ct-lab-body');
      var info = add(body, 'div', 'ct-lab-info');
      if (current.restored) add(info, 'p', 'ct-note ct-lab-restored', 'Your saved work was restored. Use Reset lab to start over.');
      add(info, 'p', 'ct-lab-scenario', lab.scenario);
      taskList = add(info, 'ol', 'ct-task-list');
      var solution = add(info, 'details', 'ct-lab-solution');
      add(solution, 'summary', null, 'Show solution');
      solution.addEventListener('toggle', function () { if (solution.open && current) { current.flags.solution = true; renderFlags(); } });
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
      var s = Math.floor((current.finished ? current.finished.elapsed : deps.now() - current.startedAt) / 1000);
      var sec = s % 60;
      timerEl.textContent = Math.floor(s / 60) + ':' + (sec < 10 ? '0' : '') + sec + ' / ' + current.lab.minutes + ':00';
      renderFlags();
      current.sandbox.render();
      if (deps.now() - (current.savedAt || 0) >= 2000) { current.savedAt = deps.now(); save(); }
    }

    renderList();
    return {
      tick: tick,
      save: leave,
      abort: function () { if (abortHandler && !labEl.hidden) abortHandler(); },
      focus: function () { if (current && !labEl.hidden) current.sandbox.focus(); }
    };
  }

  return { create: create };
});
