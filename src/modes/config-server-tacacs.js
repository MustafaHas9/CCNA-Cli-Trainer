// src/modes/config-server-tacacs.js — "tacacs server NAME" configuration mode definition (data only). [P4-21]
CT.define('modes/config-server-tacacs', [], function () {
  'use strict';
  return {
    id: 'config-server-tacacs',
    level: 'config',
    promptSuffix: '(config-server-tacacs)#',
    parent: 'global-config',
    fallbackTo: 'global-config',
    helpHeader: 'TACACS server configuration commands:',
    exitTo: 'global-config',
    historyBucket: 'exec'
  };
});