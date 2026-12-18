// src/modes/config-router-eigrp.js - EIGRP router configuration mode definition (data only). [P4-33]
CT.define('modes/config-router-eigrp', [], function () {
  'use strict';
  return {
    id: 'config-router-eigrp',
    level: 'config',
    promptSuffix: '(config-router)#',
    parent: 'global-config',
    fallbackTo: 'global-config',
    helpHeader: 'Router configuration commands:',
    exitTo: 'global-config',
    historyBucket: 'exec'
  };
});
