// src/sim/syslog.js — the console message text catalog (IOS-BEHAVIOR §11.1). [P1-12]
CT.define('sim/syslog', [], function () {
  'use strict';

  function linkChanged(ifcName, state) {
    return '%LINK-5-CHANGED: Interface ' + ifcName + ', changed state to ' + state;
  }
  function linkUpdown(ifcName, state) {
    return '%LINK-3-UPDOWN: Interface ' + ifcName + ', changed state to ' + state;
  }
  function lineproto(ifcName, state) {
    return '%LINEPROTO-5-UPDOWN: Line protocol on Interface ' + ifcName + ', changed state to ' + state;
  }

  return { linkChanged: linkChanged, linkUpdown: linkUpdown, lineproto: lineproto };
});
