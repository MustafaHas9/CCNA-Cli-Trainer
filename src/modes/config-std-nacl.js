// src/modes/config-std-nacl.js — Standard named access list configuration mode definition (data only). [P4-09]
CT.define('modes/config-std-nacl', [], function () {
  'use strict';
  return {
    id: 'config-std-nacl',
    level: 'config',
    promptSuffix: '(config-std-nacl)#',
    parent: 'global-config',
    fallbackTo: 'global-config',
    helpHeader: 'Standard Access List configuration commands:',
    exitTo: 'global-config',
    historyBucket: 'exec'
  };
});
