// src/app/lab-variant.js — a copy of a lab with different addresses, VLANs and port numbers, chosen by a seed. [P3-04]
CT.define('app/lab-variant', ['util/hash'], function (hash) {
  'use strict';

  // Labs built around user VLANs: their ids, names and matching third octets can change.
  var VLAN_LABS = ['vlan-trunk', 'vlan-troubleshoot', 'intervlan-roas', 'intervlan-svi'];
  var USER_VLANS = [10, 15, 20, 25, 30, 40, 50, 60, 110, 120, 150, 200]; // no two adjacent: IOS would print them as a range
  var NATIVE_VLANS = [99, 88, 188, 250, 999];
  var NAMES = [['SALES', 'Sales'], ['ENG', 'Engineering'], ['HR', 'HR'], ['IT', 'IT'], ['FINANCE', 'Finance'], ['MARKETING', 'Marketing'], ['SUPPORT', 'Support'], ['STAFF', 'Staff'], ['GUEST', 'Guest']];
  // Values that are names or settings of the trainer itself, never lab text.
  var KEEP = { id: true, rule: true, group: true, objectives: true, color: true, model: true, name: false };

  function choices(seed) {
    var random = hash.mulberry32(hash.fnv1a32('lab:' + seed));
    function pick(list) { return list.splice(Math.floor(random() * list.length), 1)[0]; }
    var vlans = USER_VLANS.slice();
    var names = NAMES.slice();
    var map = { 10: pick(vlans), 20: pick(vlans), 30: pick(vlans), 99: pick(NATIVE_VLANS.slice()) };
    var family = random() < 0.5 ? { first: 10, base: pick([0, 10, 20, 40, 100]) } : { first: 172, base: pick([16, 20, 24]) };
    return {
      vlans: map,
      first: family.first, second: family.base,
      third: pick([0, 20, 50, 100]),            // added to the third octet of 192.168.x.x
      v6: pick([1, 2, 10, 20, 'A', 'CAFE']),
      port: 1 + Math.floor(random() * 18),      // FastEthernet0/1, 2 and 3 move to this number and the next two
      names: [pick(names), pick(names)]
    };
  }

  function rewriter(lab, v) {
    var hasVlans = VLAN_LABS.indexOf(lab.id) !== -1;
    // A /8 statement or "10.x" in the text only stays true inside 10.0.0.0/8.
    var tenOnly = /0\.255\.255\.255|10\.x/.test(JSON.stringify(lab));

    function address(a, b, c, d) {
      if (+a === 10) {
        var third = hasVlans && v.vlans[c] ? v.vlans[c] : +c;
        var first = tenOnly ? 10 : v.first;
        var second = +b + (tenOnly && v.first !== 10 ? v.second - 16 : v.second);
        return first + '.' + second + '.' + third + '.' + d;
      }
      if (+a === 192 && +b === 168) return '192.168.' + (+c + v.third) + '.' + d;
      return [a, b, c, d].join('.'); // masks, public and well-known addresses
    }

    var parts = [
      '\\b(\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})\\b',           // 1-4 address
      '(2001:DB8:)1(:)',                                                     // 5-6 IPv6 site
      '\\b(FastEthernet|Fa|F)(0/)([123])\\b( - ([23]))?'                     // 7-11 access ports
    ];
    if (hasVlans) {
      parts.push('(g0/0\\.|vlan)(10|20)\\b',                                 // 12-13 subinterface or SVI name
        '(?<![\\d./])(10|20|30|99)(?!\\d|\\.\\d)',                           // 14 a VLAN number on its own
        '\\b(SALES|ENG|Sales|Engineering)\\b');                              // 15 VLAN name
    }
    var pattern = new RegExp(parts.join('|'), 'gi');

    // Some checks spell an address as a pattern, with escaped dots.
    var escaped = /(192\\\.168\\\.)(\d{1,3})/g;

    function text(value) {
      return value.replace(escaped, function (m, head, third) { return head + (+third + v.third); }).replace(pattern, function (m, a, b, c, d, v6, colon, type, slot, n, range, last, ifName, ifId, vlanId, name) {
        if (a !== undefined) return address(a, b, c, d);
        if (v6 !== undefined) return v6 + v.v6 + colon;
        if (type !== undefined) return type + slot + (v.port + +n - 1) + (last ? ' - ' + (v.port + +last - 1) : '');
        if (ifName !== undefined) return ifName + v.vlans[ifId];
        if (vlanId !== undefined) return String(v.vlans[vlanId]);
        if (name !== undefined) {
          var which = name === 'SALES' || name === 'Sales' ? 0 : name === 'ENG' || name === 'Engineering' ? 1 : -1;
          if (which === -1) return name; // the pattern ignores case; "eng" inside a sentence is left alone
          return v.names[which][name === name.toUpperCase() ? 0 : 1];
        }
        return m;
      });
    }

    function walk(value, key) {
      if (KEEP[key]) return value;
      if (typeof value === 'string') return text(value);
      if (typeof value === 'number') {
        // Only the VLAN fields of checks are numbers that change; positions, groups and scores do not.
        var isVlan = key === 'vlan' || key === 'accessVlan' || key === 'nativeVlan' || key === 'vlanId';
        return hasVlans && isVlan && v.vlans[value] ? v.vlans[value] : value;
      }
      if (Array.isArray(value)) return value.map(function (item) { return walk(item, key); });
      if (value && typeof value === 'object') {
        var out = {};
        Object.keys(value).forEach(function (k) {
          // IOS lists allowed VLANs in numeric order, and the check compares against that.
          if (k === 'allowed' && typeof value[k] === 'string') { out[k] = text(value[k]).split(',').sort(function (a, b) { return a - b; }).join(','); return; }
          // "id" is the VLAN number in a vlan.exists check.
          out[k] = k === 'id' && value.rule === 'vlan.exists' && hasVlans ? v.vlans[value.id] || value.id : walk(value[k], k);
        });
        return out;
      }
      return value;
    }
    return walk;
  }

  // seed 0 (or none) is the lab exactly as written.
  function apply(lab, seed) {
    if (!seed) return lab;
    return rewriter(lab, choices(seed))(lab, '');
  }

  return { apply: apply };
});
