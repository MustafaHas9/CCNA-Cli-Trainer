// src/modes/config-cmap.js - config-cmap configuration mode definition (data only). [P4-26]
CT.define('modes/config-cmap', [], function () {
  'use strict';
  return {
    id: 'config-cmap',
    level: 'config',
    promptSuffix: '(config-cmap)#',
    parent: 'global-config',
    fallbackTo: 'global-config',
    helpHeader: 'Class Map configuration commands:',
    exitTo: 'global-config',
    historyBucket: 'exec'
  };
});
