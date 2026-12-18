// src/model/qos.js - QoS (MQC) helpers: DSCP names, class-map and policy-map lookups and the text of match and action lines. [P4-26]
CT.define('model/qos', [], function () {
  'use strict';

  var DSCP = { default: 0, cs1: 8, af11: 10, af12: 12, af13: 14, cs2: 16, af21: 18, af22: 20, af23: 22, cs3: 24, af31: 26, af32: 28, af33: 30, cs4: 32, af41: 34, af42: 36, af43: 38, cs5: 40, ef: 46, cs6: 48, cs7: 56 };

  // "ef" or "46" -> 46, or null when it is not a DSCP value.
  function dscpValue(word) {
    var w = String(word).toLowerCase();
    if (DSCP.hasOwnProperty(w)) return DSCP[w];
    if (/^\d+$/.test(w) && Number(w) <= 63) return Number(w);
    return null;
  }

  // "ef af31" -> ['ef', 'af31'] or null when a value is invalid or there are more than eight.
  function parseDscpList(text) {
    var words = String(text).toLowerCase().trim().split(/\s+/).filter(Boolean);
    if (!words.length || words.length > 8) return null;
    for (var i = 0; i < words.length; i++) if (dscpValue(words[i]) === null) return null;
    return words;
  }

  function findClassMap(qos, name) { return qos.classMaps.filter(function (c) { return c.name === name; })[0] || null; }
  function findPolicyMap(qos, name) { return qos.policyMaps.filter(function (p) { return p.name === name; })[0] || null; }

  // The "Match ..." text a show command prints for one stored match.
  function showMatch(text) {
    var m = /^(ip )?dscp (.+)$/.exec(text);
    if (m) return (m[1] || '') + 'dscp ' + m[2].split(' ').map(function (w) { return /^\d+$/.test(w) ? w : w + ' (' + dscpValue(w) + ')'; }).join(' ');
    return text;
  }

  // Action keys in the order a policy-map prints them.
  var ACTION_ORDER = ['set', 'police', 'priority', 'bandwidth', 'shape', 'queue-limit', 'random-detect', 'fair-queue'];

  function actionKeys(actions) { return ACTION_ORDER.filter(function (k) { return actions[k]; }); }

  // The text "show policy-map" prints for one action line.
  function showAction(key, text) {
    var m;
    if (key === 'priority') {
      m = /^priority percent (\d+)$/.exec(text);
      if (m) return 'priority ' + m[1] + ' (%)';
      m = /^priority (\d+)$/.exec(text);
      return 'priority ' + m[1] + ' (kbps) Burst ' + Math.max(1, Math.round(m[1] * 25)) + ' (Bytes)';
    }
    if (key === 'bandwidth') {
      m = /^bandwidth remaining percent (\d+)$/.exec(text);
      if (m) return 'bandwidth remaining ' + m[1] + ' (%)';
      m = /^bandwidth percent (\d+)$/.exec(text);
      if (m) return 'bandwidth ' + m[1] + ' (%)';
      m = /^bandwidth (\d+)$/.exec(text);
      return 'bandwidth ' + m[1] + ' (kbps)';
    }
    if (key === 'shape') { m = /^shape average (\d+)$/.exec(text); return 'shape (average) cir ' + m[1] + ', bc ' + Math.round(m[1] / 250) + ', be ' + Math.round(m[1] / 250); }
    if (key === 'queue-limit') return text.replace('queue-limit ', 'queue-limit ') + ' packets';
    return text;
  }

  return { DSCP: DSCP, dscpValue: dscpValue, parseDscpList: parseDscpList, findClassMap: findClassMap, findPolicyMap: findPolicyMap, showMatch: showMatch, actionKeys: actionKeys, showAction: showAction };
});