// src/challenge/scoring.js — stars for a finished attempt (ARCH §8.5). [P3-04]
CT.define('challenge/scoring', [], function () {
  'use strict';

  // Pass: max(1, 3 - hintsUsed), one less if the Check button was pressed more than 3 times (never below 1).
  // Giving up scores 0; an abandoned attempt has no score.
  function stars(outcome, hintsUsed, checkPresses) {
    if (outcome !== 'pass') return 0;
    var s = Math.max(1, 3 - hintsUsed);
    if (checkPresses > 3) s = Math.max(1, s - 1);
    return s;
  }

  return { stars: stars };
});
