// src/challenge/validators/quiz-rules.js - "the answer picked in a quiz challenge is choice N". [P4-27]
CT.define('challenge/validators/quiz-rules', [], function () {
  'use strict';

  return [
    {
      rule: 'quiz.answer',
      params: { choice: 'int' },
      describe: function () { return 'The selected answer is correct'; },
      check: function (view, p) {
        var picked = view.selectedChoice();
        return { pass: picked === p.choice, detail: picked === null ? 'no answer picked yet' : 'picked choice ' + (picked + 1) };
      }
    }
  ];
});