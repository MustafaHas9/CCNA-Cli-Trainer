// src/commands/show/prefix-help.js — help text for the "show" keyword itself (no accept of its own). [P1-09]
CT.define('commands/show/prefix-help', [], function () {
  'use strict';
  return {
    id: 'show.prefix-help',
    helpOnly: true,
    modes: ['user-exec', 'priv-exec'],
    help: { show: 'Show running system information' }
  };
});
