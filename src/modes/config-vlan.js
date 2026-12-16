// src/modes/config-vlan.js — VLAN configuration mode definition (data only). [P4-04]
CT.define('modes/config-vlan', [], function () {
  'use strict';
  return {
    id: 'config-vlan',
    level: 'config',
    promptSuffix: '(config-vlan)#',
    parent: 'global-config',
    fallbackTo: 'global-config',
    helpHeader: 'VLAN configuration commands:',
    exitTo: 'global-config',
    historyBucket: 'exec'
  };
});
