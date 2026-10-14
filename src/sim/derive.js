// src/sim/derive.js — derived (operational) interface state from config. [P1-12]
// Phase 1 only (ARCHITECTURE §9.1): no links exist yet, so a no-shut interface can never reach
// up/up. sim/link-state.js (P2-03) extends deriveInterface with link/peer/speed-duplex rules.
CT.define('sim/derive', [], function () {
  'use strict';

  // { status: 'administratively down'|'down'|'up', protocol: 'down'|'up' }
  function deriveInterface(ifcConfig) {
    if (ifcConfig.shutdown) return { status: 'administratively down', protocol: 'down' };
    return { status: 'down', protocol: 'down' };
  }

  function deriveDevice(device) {
    var result = {};
    Object.keys(device.running.interfaces).forEach(function (name) {
      result[name] = deriveInterface(device.running.interfaces[name]);
    });
    return result;
  }

  return { deriveInterface: deriveInterface, deriveDevice: deriveDevice };
});
