// src/modes/config-rtr.js — IPv6 routing process (OSPFv3) configuration mode definition (data only). [P4-16]
CT.define('modes/config-rtr', [], function () {
  'use strict';
  return {
    id: 'config-rtr',
    level: 'config',
    promptSuffix: '(config-rtr)#',
    parent: 'global-config',
    fallbackTo: 'global-config',
    helpHeader: 'Router configuration commands:',
    exitTo: 'global-config',
    historyBucket: 'exec'
  };
});
