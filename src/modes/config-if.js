// src/modes/config-if.js — interface configuration mode definition (data only). [P1-05]
CT.define('modes/config-if', [], function () {
  'use strict';
  return {
    id: 'config-if',
    level: 'config',
    promptSuffix: '(config-if)#',
    parent: 'global-config',
    fallbackTo: 'global-config',
    helpHeader: 'Interface configuration commands:',
    exitTo: 'global-config',
    historyBucket: 'config'
  };
});
