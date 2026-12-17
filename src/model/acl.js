// src/model/acl.js — IP access lists: entries, matching a packet against them, and the text IOS prints. [P4-09]
CT.define('model/acl', ['util/ip'], function (ip) {
  'use strict';

  // Names IOS prints for well-known ports (the same number is accepted too).
  var TCP_PORTS = { 20: 'ftp-data', 21: 'ftp', 23: 'telnet', 25: 'smtp', 53: 'domain', 80: 'www', 110: 'pop3' };
  var UDP_PORTS = { 53: 'domain', 67: 'bootps', 68: 'bootpc', 69: 'tftp', 123: 'ntp', 161: 'snmp' };
  var PORT_NUMBERS = { 'ftp-data': 20, ftp: 21, telnet: 23, smtp: 25, domain: 53, www: 80, pop3: 110, bootps: 67, bootpc: 68, tftp: 69, ntp: 123, snmp: 161, ssh: 22, https: 443 };

  function portNumber(text) {
    if (/^\d+$/.test(text)) { var n = parseInt(text, 10); return n <= 65535 ? n : null; }
    return PORT_NUMBERS.hasOwnProperty(text.toLowerCase()) ? PORT_NUMBERS[text.toLowerCase()] : null;
  }

  function portText(proto, n) {
    var names = proto === 'udp' ? UDP_PORTS : TCP_PORTS;
    return names[n] || String(n);
  }

  function find(tree, name) {
    var list = tree.acls || [];
    for (var i = 0; i < list.length; i++) if (list[i].name === name) return list[i];
    return null;
  }

  function isNumbered(name) { return /^\d+$/.test(name); }

  // Standard numbers 1-99 and 1300-1999, extended 100-199 and 2000-2699.
  function kindOfNumber(n) {
    if ((n >= 1 && n <= 99) || (n >= 1300 && n <= 1999)) return 'standard';
    if ((n >= 100 && n <= 199) || (n >= 2000 && n <= 2699)) return 'extended';
    return null;
  }

  function nextSeq(acl) {
    var max = 0;
    acl.entries.forEach(function (e) { if (e.seq > max) max = e.seq; });
    return max + 10;
  }

  // Insert keeping the list sorted by sequence number; false when the number is taken.
  function insert(acl, entry) {
    if (entry.seq === null || entry.seq === undefined) entry.seq = nextSeq(acl);
    for (var i = 0; i < acl.entries.length; i++) if (acl.entries[i].seq === entry.seq) return false;
    acl.entries.push(entry);
    acl.entries.sort(function (a, b) { return a.seq - b.seq; });
    return true;
  }

  // ---- matching ----

  function addrMatches(a, address) {
    if (!a || a.any) return true;
    var value = ip.parse(address);
    if (a.host) return value === ip.parse(a.host);
    var wild = ip.parse(a.wild);
    return ((value & ~wild) >>> 0) === ((ip.parse(a.net) & ~wild) >>> 0);
  }

  function portMatches(p, n) {
    if (!p) return true;
    if (n === null || n === undefined) return false;
    if (p.op === 'eq') return n === p.a;
    if (p.op === 'neq') return n !== p.a;
    if (p.op === 'gt') return n > p.a;
    if (p.op === 'lt') return n < p.a;
    return n >= p.a && n <= p.b; // range
  }

  // packet: { proto: 'icmp'|'tcp'|'udp', src, dst, sport, dport, icmp ('echo'|'echo-reply'|'unreachable'|'time-exceeded'), established }
  function entryMatches(e, pkt) {
    if (e.remark !== undefined) return false;
    if (!addrMatches(e.src, pkt.src)) return false;
    if (e.proto === null) return true; // standard: source address only
    if (!addrMatches(e.dst, pkt.dst)) return false;
    if (e.proto !== 'ip' && e.proto !== pkt.proto) return false;
    if (e.proto === 'tcp' || e.proto === 'udp') {
      if (!portMatches(e.sport, pkt.sport) || !portMatches(e.dport, pkt.dport)) return false;
      if (e.established && !pkt.established) return false;
    }
    if (e.proto === 'icmp' && e.icmp && e.icmp !== pkt.icmp) return false;
    return true;
  }

  // -> { action, entry } of the first matching entry; the implicit deny at the end has entry null.
  function evaluate(acl, pkt) {
    for (var i = 0; i < acl.entries.length; i++) {
      if (entryMatches(acl.entries[i], pkt)) return { action: acl.entries[i].action, entry: acl.entries[i] };
    }
    return { action: 'deny', entry: null };
  }

  // ---- text ----

  function addrText(a, standard) {
    if (a.any) return 'any';
    if (a.host) return standard ? a.host : 'host ' + a.host;
    return a.net + ' ' + a.wild;
  }

  function portSpec(proto, p) {
    if (!p) return '';
    if (p.op === 'range') return ' range ' + portText(proto, p.a) + ' ' + portText(proto, p.b);
    return ' ' + p.op + ' ' + portText(proto, p.a);
  }

  // The part after "permit"/"deny" as it appears in the running-config.
  function entryBody(e) {
    if (e.proto === null) return addrText(e.src, true) + (e.log ? ' log' : '');
    var out = e.proto + ' ' + addrText(e.src, false) + portSpec(e.proto, e.sport) + ' ' + addrText(e.dst, false) + portSpec(e.proto, e.dport);
    if (e.established) out += ' established';
    if (e.icmp) out += ' ' + e.icmp;
    return out + (e.log ? ' log' : '');
  }

  // IOS pads "deny" to the width of "permit" in the config as well as in show.
  function verb(e) { return e.action === 'deny' ? 'deny  ' : 'permit'; }

  function configLine(e) { return e.remark !== undefined ? 'remark ' + e.remark : verb(e) + ' ' + entryBody(e); }

  // Lines of the running-config for every access list: numbered ones as "access-list N ...", named as a block.
  function configLines(tree) {
    var out = [];
    var acls = tree.acls || [];
    acls.filter(function (a) { return !isNumbered(a.name); }).forEach(function (a) {
      out.push('ip access-list ' + a.type + ' ' + a.name);
      a.entries.forEach(function (e) { out.push(' ' + configLine(e)); });
      out.push('!');
    });
    var numbered = acls.filter(function (a) { return isNumbered(a.name); });
    numbered.forEach(function (a) {
      a.entries.forEach(function (e) { out.push('access-list ' + a.name + ' ' + configLine(e)); });
    });
    if (numbered.length) out.push('!');
    return out;
  }

  // One line of "show access-lists" (the verb is padded to six columns like IOS does); null for a remark.
  function showLine(e, hits) {
    if (e.remark !== undefined) return null;
    var body;
    if (e.proto === null) {
      body = e.src.net ? e.src.net + ', wildcard bits ' + e.src.wild : addrText(e.src, true);
      if (e.log) body += ' log';
    } else {
      body = entryBody(e);
    }
    var count = hits || 0;
    return '    ' + e.seq + ' ' + verb(e) + ' ' + body + (count ? ' (' + count + (count === 1 ? ' match)' : ' matches)') : '');
  }

  return {
    find: find, isNumbered: isNumbered, kindOfNumber: kindOfNumber, nextSeq: nextSeq, insert: insert,
    evaluate: evaluate, entryMatches: entryMatches, addrMatches: addrMatches, portNumber: portNumber, portText: portText,
    configLines: configLines, configLine: configLine, showLine: showLine
  };
});
