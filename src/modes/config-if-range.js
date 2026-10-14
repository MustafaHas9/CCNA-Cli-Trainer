// src/modes/config-if-range.js — interface-range configuration mode definition (data only). [P1-05]
CT.define('modes/config-if-range', [], function () {
  'use strict';
  return {
    id: 'config-if-range',
    level: 'config',
    promptSuffix: '(config-if-range)#',
    parent: 'global-config',
    fallbackTo: 'global-config',
    helpHeader: 'Interface configuration commands:',
    exitTo: 'global-config',
    historyBucket: 'config'
  };
});
