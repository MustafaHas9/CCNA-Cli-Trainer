// src/sim/events.js — diffs derived interface state into console messages. [P1-12]
// Phase 1 only (single device, no links): the only transitions that occur are admin
// up<->down (ARCHITECTURE §9.1, §9.3). P2-03/P2-04 extend this once link state exists.
CT.define('sim/events', ['sim/syslog'], function (syslog) {
  'use strict';

  // diffInterface(prev, next, ifcName) -> [{ text, delayMs }], delayMs 0 for every Phase-1 case
  // (same-device, during the triggering command; ARCHITECTURE §9.3's peer delays are Phase 2).
  function diffInterface(prev, next, ifcName) {
    var out = [];
    if (prev.status !== next.status) {
      if (next.status === 'administratively down') {
        out.push({ text: syslog.linkChanged(ifcName, 'administratively down'), delayMs: 0 });
      } else if (next.status === 'up') {
        out.push({ text: syslog.linkUpdown(ifcName, 'up'), delayMs: 0 });
      } else {
        out.push({ text: syslog.linkUpdown(ifcName, 'down'), delayMs: 0 });
      }
    }
    if (prev.protocol !== next.protocol) {
      out.push({ text: syslog.lineproto(ifcName, next.protocol), delayMs: next.protocol === 'up' ? 1000 : 0 });
    }
    return out;
  }

  // diffDevice(prevByName, nextByName) -> [{ text, delayMs }] across every interface, in profile order.
  function diffDevice(prevByName, nextByName, order) {
    var out = [];
    order.forEach(function (name) {
      if (!prevByName[name] || !nextByName[name]) return;
      diffInterface(prevByName[name], nextByName[name], name).forEach(function (e) { out.push(e); });
    });
    return out;
  }

  return { diffInterface: diffInterface, diffDevice: diffDevice };
});
