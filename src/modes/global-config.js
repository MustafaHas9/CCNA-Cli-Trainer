// src/modes/global-config.js — global configuration mode definition (data only). [P1-05]
CT.define('modes/global-config', [], function () {
  'use strict';
  return {
    id: 'global-config',
    level: 'config',
    promptSuffix: '(config)#',
    parent: 'priv-exec',
    fallbackTo: null,
    helpHeader: 'Configure commands:',
    exitTo: 'priv-exec',
    historyBucket: 'config'
  };
});
