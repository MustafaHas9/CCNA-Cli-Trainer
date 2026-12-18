// src/modes/config-router-bgp.js - BGP router configuration mode definition (data only). [P4-34]
CT.define('modes/config-router-bgp', [], function () {
  'use strict';
  return {
    id: 'config-router-bgp',
    level: 'config',
    promptSuffix: '(config-router)#',
    parent: 'global-config',
    fallbackTo: 'global-config',
    helpHeader: 'Router configuration commands:',
    exitTo: 'global-config',
    historyBucket: 'exec'
  };
});
