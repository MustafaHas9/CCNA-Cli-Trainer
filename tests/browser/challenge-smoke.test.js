// tests/browser/challenge-smoke.test.js — the Challenges tab: list, filters, a full attempt, give up (P3-05). [P3-05]
CT.define('tests/browser/challenge-smoke.test', ['app/main', 'store/storage', 'app/challenge-env'], function (main, storage, challengeEnv) {
  'use strict';

  var ALL = challengeEnv.collect().challenges;
  function count(fn) { return ALL.filter(fn).length; }

  function press(sink, key) { sink.dispatchEvent(new KeyboardEvent('keydown', { key: key, bubbles: true })); }
  function line(sink, text) { text.split('').forEach(function (ch) { press(sink, ch); }); press(sink, 'Enter'); }

  function wipe() {
    var s = storage.create();
    s.keys().filter(function (k) { return k.indexOf('ccnaTrainer:') === 0; }).forEach(function (k) { s.remove(k); });
  }

  function withApp(fn) {
    wipe();
    var root = document.createElement('div');
    document.body.appendChild(root);
    var app = main.start(root);
    try { fn(root); } finally {
      app.dispose();
      document.body.removeChild(root);
      wipe();
    }
  }

  function all(root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }
  function byText(root, sel, text) { return all(root, sel).filter(function (b) { return b.textContent === text; })[0]; }
  function startsWith(root, sel, text) { return all(root, sel).filter(function (b) { return b.textContent.indexOf(text) === 0; })[0]; }

  function openChallenges(root) { byText(root, '.ct-nav', 'Challenges').click(); }
  function openCard(root, title) {
    all(root, '.ct-card').filter(function (c) { return c.textContent.indexOf(title) !== -1; })[0].click();
  }
  function setFilter(root, label, value) {
    var wrap = all(root, '.ct-filter').filter(function (w) { return w.textContent.indexOf(label) === 0; })[0];
    var sel = wrap.querySelector('select');
    sel.value = value;
    sel.dispatchEvent(new Event('change'));
  }
  function detailSink(root) { return root.querySelector('.ct-challenge .ct-input-sink'); }

  return {
    suite: 'challenge-smoke',
    env: 'browser',
    cases: [
      { name: 'the Challenges tab lists the packs and the filters narrow them', run: function (t) {
        withApp(function (root) {
          openChallenges(root);
          t.equal(all(root, '.ct-card').length, ALL.length, 'every unlocked challenge is listed');
          setFilter(root, 'Type', 'recall');
          t.equal(all(root, '.ct-card').length, count(function (c) { return c.type === 'recall'; }));
          setFilter(root, 'Type', '');
          setFilter(root, 'Status', 'Passed');
          t.equal(all(root, '.ct-card').length, 0, 'nothing is passed yet');
          t.ok(root.textContent.indexOf('No challenges match') !== -1);
          setFilter(root, 'Status', '');
          setFilter(root, 'Day', '8');
          t.equal(all(root, '.ct-card').length, count(function (c) { return c.day === 8; }), 'only Day 8');
        });
      } },

      { name: 'a config attempt: Check fails with a mark per check, a hint, then a pass with stars and the explanation', run: function (t) {
        withApp(function (root) {
          openChallenges(root);
          openCard(root, 'Bring up R1 G0/0');
          t.ok(root.textContent.indexOf('Configure R1 G0/0 with 192.168.1.1/24') !== -1, 'the task is shown');
          t.ok(startsWith(root, '.ct-challenge-actions .ct-btn', 'Hint (0/2)'));

          byText(root, '.ct-challenge-actions .ct-btn', 'Check').click();
          var marks = all(root, '.ct-results li');
          t.equal(marks.length, 3);
          t.ok(marks.every(function (li) { return li.className.indexOf('ct-check-fail') !== -1; }), 'nothing is done yet');

          startsWith(root, '.ct-challenge-actions .ct-btn', 'Hint (').click();
          t.ok(startsWith(root, '.ct-challenge-actions .ct-btn', 'Hint (1/2)'));
          t.ok(root.querySelector('.ct-hint').textContent.indexOf('Hint 1:') === 0);

          var sink = detailSink(root);
          ['enable', 'configure terminal', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0',
            'description ## to SW1 ##', 'no shutdown', 'end'].forEach(function (l) { line(sink, l); });
          byText(root, '.ct-challenge-actions .ct-btn', 'Check').click();

          t.ok(all(root, '.ct-results li').every(function (li) { return li.className.indexOf('ct-check-pass') !== -1; }), 'every check passes');
          var outcome = root.querySelector('.ct-outcome');
          t.ok(outcome.textContent.indexOf('Passed') !== -1);
          t.ok(outcome.textContent.indexOf('★★☆') !== -1, 'two stars after one hint');
          t.ok(outcome.textContent.indexOf('Router interfaces default to administratively down') !== -1, 'the explanation');
          t.ok(outcome.textContent.indexOf('interface g0/0') !== -1, 'the solution');
          t.ok(byText(root, '.ct-challenge-actions .ct-btn', 'Give up').disabled, 'buttons are locked after the pass');
        });
      } },

      { name: 'a quiz: a wrong choice is marked and counted, the right choice passes and shows the explanation (no console)', run: function (t) {
        withApp(function (root) {
          openChallenges(root);
          openCard(root, 'Which layer routes?');
          t.ok(root.querySelector('.ct-challenge .ct-input-sink') === null, 'a quiz has no console');
          var quiz = ALL.filter(function (c) { return c.title === 'Which layer routes?'; })[0];
          var wrong = quiz.answer === 0 ? 1 : 0;
          var choices = all(root, '.ct-choice');
          t.equal(choices.length, 4);
          choices[wrong].click();
          t.ok(all(root, '.ct-choice')[wrong].className.indexOf('ct-choice-wrong') !== -1, 'the wrong choice is marked');
          t.ok(root.querySelector('.ct-outcome').textContent.indexOf('Passed') === -1, 'not passed yet');
          all(root, '.ct-choice')[quiz.answer].click();
          var outcome = root.querySelector('.ct-outcome');
          t.ok(outcome.textContent.indexOf('Passed') !== -1, 'passed');
          t.ok(outcome.textContent.indexOf('Correct answer: ' + String.fromCharCode(65 + quiz.answer) + '. Layer 3 (Network)') !== -1);
          t.ok(all(root, '.ct-choice').every(function (b) { return b.disabled; }), 'choices are locked after the pass');
        });
      } },
      { name: 'the Exam tab: start a 10-question exam, answer, finish and see the score with a review', run: function (t) {
        withApp(function (root) {
          byText(root, '.ct-nav', 'Exam').click();
          t.ok(root.querySelector('.ct-exam-count') !== null, 'setup is shown');
          byText(root, '.ct-exam .ct-btn', 'Start exam').click();
          t.ok(root.textContent.indexOf('Question 1 of 10') !== -1, 'the first question');
          for (var i = 0; i < 10; i++) {
            all(root, '.ct-choice')[0].click();
            if (i < 9) byText(root, '.ct-exam .ct-btn', 'Next').click();
          }
          t.equal(all(root, '.ct-exam-answered').length, 10, 'every question is marked as answered');
          var nativeConfirm = window.confirm;
          window.confirm = function () { return true; };
          byText(root, '.ct-exam .ct-btn', 'Finish exam').click();
          window.confirm = nativeConfirm;
          var text = root.querySelector('.ct-exam').textContent;
          t.ok(/(Pass|Not passed) - \d+ \/ 10 \(/.test(text), text);
          t.ok(text.indexOf('Topic') !== -1 && byText(root, '.ct-exam .ct-btn', 'New exam') !== undefined);
          byText(root, '.ct-exam .ct-btn', 'New exam').click();
          t.ok(root.querySelector('.ct-exam-count') !== null, 'back to setup');
        });
      } },
      { name: 'Give up shows the solution and no stars; Back returns to the list with the status unchanged', run: function (t) {
        withApp(function (root) {
          openChallenges(root);
          openCard(root, 'R1 cannot reach the switch');
          byText(root, '.ct-challenge-actions .ct-btn', 'Give up').click();
          var outcome = root.querySelector('.ct-outcome');
          t.ok(outcome.textContent.indexOf('Gave up') !== -1);
          t.ok(outcome.textContent.indexOf('no shutdown') !== -1, 'solution shown');
          byText(root, '.ct-challenge-head .ct-btn', '← Challenges').click();
          t.equal(all(root, '.ct-card').length, ALL.length);
          setFilter(root, 'Status', 'Passed');
          t.equal(all(root, '.ct-card').length, 0, 'giving up is not a pass');
        });
      } },

      { name: 'giving up makes a challenge due: Review (1) lists it, and the Progress tab shows the attempt', run: function (t) {
        withApp(function (root) {
          t.ok(startsWith(root, '.ct-nav', 'Review (0)'));
          openChallenges(root);
          openCard(root, 'R1 cannot reach the switch');
          byText(root, '.ct-challenge-actions .ct-btn', 'Give up').click();
          t.ok(startsWith(root, '.ct-nav', 'Review (1)'), 'one challenge waits for review');
          startsWith(root, '.ct-nav', 'Review (').click();
          var cards = all(root, '.ct-card');
          t.equal(cards.length, 1);
          t.ok(cards[0].textContent.indexOf('R1 cannot reach the switch') !== -1);
          t.ok(cards[0].textContent.indexOf('Due') !== -1);

          byText(root, '.ct-nav', 'Progress').click();
          var progress = root.querySelector('.ct-progress').textContent;
          t.ok(progress.indexOf('Gave up') !== -1, 'the attempt is in the history table');
          t.ok(progress.indexOf('1 challenge(s) due for review') !== -1);
          t.ok(progress.indexOf('IPv4 addressing') !== -1, 'the day appears in the mastery table');
        });
      } },

      { name: 'a clean pass is Passed (not due), counted as tried on the Progress tab', run: function (t) {
        withApp(function (root) {
          openChallenges(root);
          openCard(root, 'Bring up R1 G0/0');
          var sink = detailSink(root);
          ['enable', 'configure terminal', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0',
            'description ## to SW1 ##', 'no shutdown', 'end'].forEach(function (l) { line(sink, l); });
          byText(root, '.ct-challenge-actions .ct-btn', 'Check').click();
          t.ok(root.querySelector('.ct-outcome').textContent.indexOf('★★★') !== -1, 'three stars with no hints');
          t.ok(startsWith(root, '.ct-nav', 'Review (0)'), 'not due for a day');
          byText(root, '.ct-challenge-head .ct-btn', '← Challenges').click();
          setFilter(root, 'Status', 'Passed');
          t.equal(all(root, '.ct-card').length, 1);
          byText(root, '.ct-nav', 'Progress').click();
          t.ok(root.querySelector('.ct-progress').textContent.indexOf('1/' + count(function (c) { return c.day === 8; })) !== -1, 'tried 1 of the Day 8 challenges');
        });
      } },

      { name: 'Reset gives a fresh lab and keeps the attempt going', run: function (t) {
        withApp(function (root) {
          openChallenges(root);
          openCard(root, 'Bring up R1 G0/0');
          var sink = detailSink(root);
          ['enable', 'configure terminal', 'hostname Changed', 'end'].forEach(function (l) { line(sink, l); });
          t.ok(root.querySelector('.ct-challenge .ct-screen').textContent.indexOf('Changed#') !== -1);
          byText(root, '.ct-challenge-actions .ct-btn', 'Reset').click();
          var screen = root.querySelector('.ct-challenge .ct-screen').textContent;
          t.ok(screen.indexOf('Changed') === -1, 'a clean console');
          t.ok(/R1>\s*$/.test(screen));
        });
      } },

      { name: 'the lab inside a challenge has the topology picture and one tab per device', run: function (t) {
        withApp(function (root) {
          openChallenges(root);
          openCard(root, 'One line per interface');
          t.equal(all(root, '.ct-challenge .ct-device').length, 2);
          t.equal(all(root, '.ct-challenge .ct-tab').length, 2);
          t.ok(/R1#\s*$/.test(root.querySelector('.ct-challenge .ct-screen').textContent), 'a recall challenge opens at the privileged prompt');
        });
      } }
    ]
  };
});
