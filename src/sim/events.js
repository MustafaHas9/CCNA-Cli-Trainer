// src/sim/events.js — diffs derived interface state into console messages (ARCH §9.3). [P1-12, P2-04]
CT.define('sim/events', ['sim/syslog'], function (syslog) {
  'use strict';

  var LINEPROTO_UP_DELAY_MS = 1000;

  // diffInterface(prev, next, ifcName, boot) -> [{ text, delayMs }].
  // A "local" change is an admin up/down typed on this device, or this device finishing its own boot; those
  // use PT's %LINK-5-CHANGED. A change caused by the peer uses %LINK-3-UPDOWN.
  function diffInterface(prev, next, ifcName, boot) {
    var out = [];
    var local = !!boot || (prev.admin !== undefined && prev.admin !== next.admin);
    if (prev.status !== next.status) {
      if (next.status === 'administratively down') {
        out.push({ text: syslog.linkChanged(ifcName, 'administratively down'), delayMs: 0 });
      } else if (next.status === 'up') {
        out.push({ text: local ? syslog.linkChanged(ifcName, 'up') : syslog.linkUpdown(ifcName, 'up'), delayMs: 0 });
      } else {
        out.push({ text: syslog.linkUpdown(ifcName, 'down'), delayMs: 0 });
      }
    }
    if (prev.protocol !== next.protocol) {
      out.push({ text: syslog.lineproto(ifcName, next.protocol), delayMs: next.protocol === 'up' ? LINEPROTO_UP_DELAY_MS : 0 });
    }
    return out;
  }

  // diffDevice(prevByName, nextByName, order, boot) -> [{ text, delayMs }] across every interface, in profile order.
  function diffDevice(prevByName, nextByName, order, boot) {
    var out = [];
    order.forEach(function (name) {
      if (!prevByName[name] || !nextByName[name]) return;
      diffInterface(prevByName[name], nextByName[name], name, boot).forEach(function (e) { out.push(e); });
    });
    return out;
  }

  return { diffInterface: diffInterface, diffDevice: diffDevice };
});
