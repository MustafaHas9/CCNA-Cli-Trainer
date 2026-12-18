// src/modes/config-pmap.js - config-pmap configuration mode definition (data only). [P4-26]
CT.define('modes/config-pmap', [], function () {
  'use strict';
  return {
    id: 'config-pmap',
    level: 'config',
    promptSuffix: '(config-pmap)#',
    parent: 'global-config',
    fallbackTo: 'global-config',
    helpHeader: 'Policy Map configuration commands:',
    exitTo: 'global-config',
    historyBucket: 'exec'
  };
});
