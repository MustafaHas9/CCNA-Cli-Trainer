// src/modes/config-radius-server.js — "radius server NAME" configuration mode definition (data only). [P4-21]
CT.define('modes/config-radius-server', [], function () {
  'use strict';
  return {
    id: 'config-radius-server',
    level: 'config',
    promptSuffix: '(config-radius-server)#',
    parent: 'global-config',
    fallbackTo: 'global-config',
    helpHeader: 'RADIUS server configuration commands:',
    exitTo: 'global-config',
    historyBucket: 'exec'
  };
});