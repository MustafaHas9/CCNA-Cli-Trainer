// src/modes/config-ext-nacl.js — Extended named access list configuration mode definition (data only). [P4-09]
CT.define('modes/config-ext-nacl', [], function () {
  'use strict';
  return {
    id: 'config-ext-nacl',
    level: 'config',
    promptSuffix: '(config-ext-nacl)#',
    parent: 'global-config',
    fallbackTo: 'global-config',
    helpHeader: 'Extended Access List configuration commands:',
    exitTo: 'global-config',
    historyBucket: 'exec'
  };
});
