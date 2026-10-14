// src/modes/priv-exec.js — privileged EXEC mode definition (data only). [P1-05]
CT.define('modes/priv-exec', [], function () {
  'use strict';
  return {
    id: 'priv-exec',
    level: 'exec',
    promptSuffix: '#',
    parent: null,
    fallbackTo: null,
    helpHeader: 'Exec commands:',
    exitTo: null,
    historyBucket: 'exec'
  };
});
