// src/modes/user-exec.js — user EXEC mode definition (data only). [P1-05]
CT.define('modes/user-exec', [], function () {
  'use strict';
  return {
    id: 'user-exec',
    level: 'exec',
    promptSuffix: '>',
    parent: null,
    fallbackTo: null,
    helpHeader: 'Exec commands:',
    exitTo: null,
    historyBucket: 'exec'
  };
});
