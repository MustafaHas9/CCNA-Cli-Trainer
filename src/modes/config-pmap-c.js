// src/modes/config-pmap-c.js - config-pmap-c configuration mode definition (data only). [P4-26]
CT.define('modes/config-pmap-c', [], function () {
  'use strict';
  return {
    id: 'config-pmap-c',
    level: 'config',
    promptSuffix: '(config-pmap-c)#',
    parent: 'config-pmap',
    fallbackTo: 'config-pmap',
    helpHeader: 'Policy Map class configuration commands:',
    exitTo: 'config-pmap',
    historyBucket: 'exec'
  };
});
