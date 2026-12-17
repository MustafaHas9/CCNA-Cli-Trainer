// src/modes/config-track.js — tracked object configuration mode definition (data only). [P4-14]
CT.define('modes/config-track', [], function () {
  'use strict';
  return {
    id: 'config-track',
    level: 'config',
    promptSuffix: '(config-track)#',
    parent: 'global-config',
    fallbackTo: 'global-config',
    helpHeader: 'Tracking instance configuration commands:',
    exitTo: 'global-config',
    historyBucket: 'exec'
  };
});