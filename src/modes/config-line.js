// src/modes/config-line.js — line configuration mode definition (data only). [P1-05]
CT.define('modes/config-line', [], function () {
  'use strict';
  return {
    id: 'config-line',
    level: 'config',
    promptSuffix: '(config-line)#',
    parent: 'global-config',
    fallbackTo: 'global-config',
    helpHeader: 'Line configuration commands:',
    exitTo: 'global-config',
    historyBucket: 'config'
  };
});
