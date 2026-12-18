// tests/unit/exam.test.js - the mock exam: seeded selection, shuffled choices that keep the right answer, grading per topic. [P4-35]
CT.define('tests/unit/exam.test', ['challenge/exam', 'app/challenge-env'], function (exam, challengeEnv) {
  'use strict';

  var ALL = challengeEnv.collect().challenges;
  var QUIZ = ALL.filter(function (c) { return c.type === 'quiz'; });

  return {
    suite: 'exam',
    env: 'any',
    cases: [
      { name: 'build picks the requested number of distinct quiz questions and is repeatable from the seed', run: function (t) {
        var a = exam.build(ALL, { count: 20, seed: 7 });
        var b = exam.build(ALL, { count: 20, seed: 7 });
        var c = exam.build(ALL, { count: 20, seed: 8 });
        t.equal(a.questions.length, 20);
        t.deepEqual(a.questions.map(function (q) { return q.id; }), b.questions.map(function (q) { return q.id; }));
        t.ok(JSON.stringify(a.questions.map(function (q) { return q.id; })) !== JSON.stringify(c.questions.map(function (q) { return q.id; })), 'a different seed gives a different exam');
        var ids = a.questions.map(function (q) { return q.id; });
        t.equal(ids.filter(function (x, i) { return ids.indexOf(x) === i; }).length, 20, 'no duplicates');
      } },
      { name: 'the shuffled choices still point at the right answer', run: function (t) {
        var e = exam.build(ALL, { count: QUIZ.length, seed: 3 });
        t.equal(e.questions.length, QUIZ.length);
        e.questions.forEach(function (q) {
          var source = QUIZ.filter(function (c) { return c.id === q.id; })[0];
          t.equal(q.choices[q.correct], source.choices[source.answer], q.id + ': the correct text moved with the shuffle');
          t.equal(q.choices.length, source.choices.length);
        });
      } },
      { name: 'maxDay and tags limit the pool', run: function (t) {
        var early = exam.build(ALL, { count: 500, seed: 1, maxDay: 65 });
        t.ok(early.questions.length > 0 && early.questions.every(function (q) { return q.day <= 65; }));
        var v6 = exam.build(ALL, { count: 500, seed: 1, tags: ['ipv6'] });
        t.ok(v6.questions.length > 0 && v6.questions.every(function (q) { return q.tags.indexOf('ipv6') !== -1; }));
      } },
      { name: 'grade counts correct answers, unanswered ones and groups by topic', run: function (t) {
        var e = exam.build(ALL, { count: 10, seed: 5 });
        var answers = e.questions.map(function (q, i) { return i < 8 ? q.correct : (i === 8 ? (q.correct + 1) % q.choices.length : null); });
        var r = exam.grade(e, answers);
        t.equal(r.correct, 8);
        t.equal(r.total, 10);
        t.equal(r.percent, 80);
        t.equal(r.pass, false);
        t.equal(r.unanswered, 1);
        t.equal(r.wrong.length, 2);
        var sum = Object.keys(r.byTag).reduce(function (n, k) { return n + r.byTag[k].total; }, 0);
        t.ok(sum >= 10, 'every question counts in at least one topic');
        var perfect = exam.grade(e, e.questions.map(function (q) { return q.correct; }));
        t.equal(perfect.percent, 100);
        t.equal(perfect.pass, true);
      } }
    ]
  };
});