// src/util/time.js — IOS uptime text and the Packet Tracer boot-clock format. [P1-03]
CT.define('util/time', [], function () {
  'use strict';

  var EPOCH_MS = Date.UTC(1993, 2, 1, 0, 0, 0); // Packet Tracer / IOS boot clock starts here (Mon Mar 1 1993 UTC)
  var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function pad3(n) { var s = String(n); while (s.length < 3) s = '0' + s; return s; }

  function uptime(ms) {
    var totalMinutes = Math.floor(ms / 60000);
    var minutes = totalMinutes % 60;
    var totalHours = Math.floor(totalMinutes / 60);
    var hours = totalHours % 24;
    var days = Math.floor(totalHours / 24);
    var parts = [];
    if (days > 0) parts.push(days + (days === 1 ? ' day' : ' days'));
    if (days > 0 || hours > 0) parts.push(hours + (hours === 1 ? ' hour' : ' hours'));
    parts.push(minutes + (minutes === 1 ? ' minute' : ' minutes'));
    return parts.join(', ');
  }

  function ptClock(ms) {
    var d = new Date(EPOCH_MS + ms);
    var hh = pad2(d.getUTCHours());
    var mm = pad2(d.getUTCMinutes());
    var ss = pad2(d.getUTCSeconds());
    var mmm = pad3(d.getUTCMilliseconds());
    var dow = DOW[d.getUTCDay()];
    var mon = MONTHS[d.getUTCMonth()];
    var day = d.getUTCDate();
    var year = d.getUTCFullYear();
    return '*' + hh + ':' + mm + ':' + ss + '.' + mmm + ' UTC ' + dow + ' ' + mon + ' ' + day + ' ' + year;
  }

  // "*Mar  1 00:05:12.123", the stamp in front of each line of the syslog buffer.
  function logStamp(ms) {
    var d = new Date(EPOCH_MS + ms);
    var day = d.getUTCDate();
    return '*' + MONTHS[d.getUTCMonth()] + ' ' + (day < 10 ? ' ' : '') + day + ' ' + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()) + ':' + pad2(d.getUTCSeconds()) + '.' + pad3(d.getUTCMilliseconds());
  }

  // "2026-10-14 21:05" in UTC, for history tables.
  function stamp(ms) {
    var d = new Date(ms);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()) + ' ' + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes());
  }

  // "Mar 02 1993 12:00 AM", as DHCP lease expirations are printed.
  function dhcpStamp(ms) {
    var d = new Date(EPOCH_MS + ms);
    var h = d.getUTCHours();
    return MONTHS[d.getUTCMonth()] + ' ' + pad2(d.getUTCDate()) + ' ' + d.getUTCFullYear() + ' ' + pad2(h % 12 === 0 ? 12 : h % 12) + ':' + pad2(d.getUTCMinutes()) + (h < 12 ? ' AM' : ' PM');
  }

  return { uptime: uptime, ptClock: ptClock, logStamp: logStamp, stamp: stamp, dhcpStamp: dhcpStamp };
});
