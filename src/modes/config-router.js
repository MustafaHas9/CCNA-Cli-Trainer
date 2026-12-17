// src/modes/config-router.js — routing process configuration mode definition (data only). [P4-08]
CT.define('modes/config-router', [], function () {
  'use strict';
  return {
    id: 'config-router',
    level: 'config',
    promptSuffix: '(config-router)#',
    parent: 'global-config',
    fallbackTo: 'global-config',
    helpHeader: 'Router configuration commands:',
    exitTo: 'global-config',
    historyBucket: 'exec'
  };
});
