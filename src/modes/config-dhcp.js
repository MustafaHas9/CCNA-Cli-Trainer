// src/modes/config-dhcp.js — DHCP pool configuration mode definition (data only). [P4-11]
CT.define('modes/config-dhcp', [], function () {
  'use strict';
  return {
    id: 'config-dhcp',
    level: 'config',
    promptSuffix: '(dhcp-config)#',
    parent: 'global-config',
    fallbackTo: 'global-config',
    helpHeader: 'DHCP pool configuration commands:',
    exitTo: 'global-config',
    historyBucket: 'exec'
  };
});
