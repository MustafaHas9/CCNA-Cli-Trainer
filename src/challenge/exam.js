// src/challenge/exam.js - mock exam: pick quiz questions with a seeded shuffle, grade the answers per tag. [P4-35]
CT.define('challenge/exam', [], function () {
  'use strict';

  var PASS_PERCENT = 82.5; // the CCNA passing score is about 825 / 1000

  // mulberry32: a tiny seeded generator so an exam can be rebuilt from its seed.
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, rand) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var x = a[i]; a[i] = a[j]; a[j] = x;
    }
    return a;
  }

  // opts: { count, maxDay, seed, tags (optional: only questions with one of them) }
  // -> { seed, questions: [{ id, title, question, choices, correct, tags, day, explanation }] }
  function build(challenges, opts) {
    var rand = rng(opts.seed);
    var pool = challenges.filter(function (c) {
      if (c.type !== 'quiz' || c.day > (opts.maxDay || 999)) return false;
      return !opts.tags || !opts.tags.length || c.tags.some(function (t) { return opts.tags.indexOf(t) !== -1; });
    });
    var picked = shuffle(pool, rand).slice(0, opts.count || pool.length);
    return {
      seed: opts.seed,
      questions: picked.map(function (c) {
        var order = shuffle(c.choices.map(function (x, i) { return i; }), rand);
        return {
          id: c.id, title: c.title, question: c.task, day: c.day, tags: c.tags.filter(function (t) { return t !== 'quiz'; }), explanation: c.explanation,
          choices: order.map(function (i) { return c.choices[i]; }), correct: order.indexOf(c.answer)
        };
      })
    };
  }

  // answers: array of chosen indexes (or null/undefined for unanswered), same order as the questions.
  function grade(exam, answers) {
    var byTag = {};
    var wrong = [];
    var correct = 0;
    exam.questions.forEach(function (q, i) {
      var ok = answers[i] === q.correct;
      if (ok) correct++; else wrong.push({ index: i, question: q, answer: answers[i] === undefined ? null : answers[i] });
      q.tags.forEach(function (t) {
        var e = byTag[t] || (byTag[t] = { correct: 0, total: 0 });
        e.total++;
        if (ok) e.correct++;
      });
    });
    var total = exam.questions.length;
    var percent = total ? Math.round(correct * 1000 / total) / 10 : 0;
    return { correct: correct, total: total, percent: percent, pass: total > 0 && percent >= PASS_PERCENT, byTag: byTag, wrong: wrong, unanswered: exam.questions.filter(function (q, i) { return answers[i] === null || answers[i] === undefined; }).length };
  }

  return { build: build, grade: grade, PASS_PERCENT: PASS_PERCENT };
});