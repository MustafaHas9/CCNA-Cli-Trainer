// src/commands/stubs/global.js — the complete PT global-config keyword catalog not yet implemented. [P1-09, P1-12]
// See commands/stubs/exec.js for the shadowing contract. "do", "end" and "exit" are already real
// (engine/registry's auto-wired "do", commands/global/exit-end.js) and are intentionally omitted here.
// "interface" is also omitted (P1-12): its real spec takes a value-checked <interface:if> param
// directly off the shared keyword, with no disambiguating literal keyword first. The matcher tries
// params in insertion order and keeps going on a mismatch, so an invalid interface name (e.g.
// "interface g0/3") would otherwise fall through to this file's permissive swallow-tail param and
// print "not implemented" instead of the correct caret error. "speed"/"duplex" under
// commands/stubs/interface.js have the same {group}-of-keywords shape and were removed for the
// same reason; "ip"/"line"/"shutdown" etc. are safe because a literal keyword (or an exact-node
// shadow) fully disambiguates before any param is tried.
CT.define('commands/stubs/global', [], function () {
  'use strict';

  // Keywords only one platform lists (IOS-BEHAVIOR §6.6) are scoped to it; the rest are shared.
  var ROUTER_ONLY = ['bba-group', 'config-register', 'dot11', 'flow', 'key', 'license', 'mac-address-table', 'parameter-map',
    'parser', 'priority-list', 'queue-list', 'router', 'secure', 'security', 'tacacs-server', 'vpdn', 'vpdn-group', 'zone', 'zone-pair'];

  function stub(id, keyword, helpText) {
    var spec = {
      id: id,
      stub: true,
      modes: ['global-config'],
      scope: ROUTER_ONLY.indexOf(keyword) !== -1 ? { deviceKinds: ['router'] } : null,
      syntax: keyword + ' [<line:rest>]',
      help: { '<line:rest>': 'Not yet implemented' }
    };
    spec.help[keyword] = helpText;
    return spec;
  }

  var words = [
    ['aaa', 'Authentication, Authorization and Accounting.'],
    ['access-list', 'Add an access list entry'],
    ['banner', 'Define a login banner'],
    ['bba-group', 'Configure BBA Group'],
    ['boot', 'Modify system boot parameters'],
    ['cdp', 'Global CDP configuration subcommands'],
    ['class-map', 'Configure Class Map'],
    ['clock', 'Configure time-of-day clock'],
    ['config-register', 'Define the configuration register'],
    ['crypto', 'Encryption module'],
    ['default', 'Set a command to its defaults'],
    ['dot11', 'IEEE 802.11 config commands'],
    ['enable', 'Modify enable password parameters'],
    ['flow', 'Global Flow configuration subcommands'],
    ['hostname', "Set system's network name"],
    ['ip', 'Global IP configuration subcommands'],
    ['ipv6', 'Global IPv6 configuration commands'],
    ['key', 'Key management'],
    ['license', 'Configure license features'],
    ['line', 'Configure a terminal line'],
    ['lldp', 'Global LLDP configuration subcommands'],
    ['logging', 'Modify message logging facilities'],
    ['login', 'Enable secure login checking'],
    ['mac-address-table', 'Configure the MAC address table'],
    ['no', 'Negate a command or set its defaults'],
    ['ntp', 'Configure NTP'],
    ['parameter-map', 'parameter map'],
    ['parser', 'Configure parser'],
    ['policy-map', 'Configure QoS Policy Map'],
    ['port-channel', 'EtherChannel configuration'],
    ['priority-list', 'Build a priority list'],
    ['privilege', 'Command privilege parameters'],
    ['queue-list', 'Build a custom queue list'],
    ['router', 'Enable a routing process'],
    ['secure', 'Secure image and configuration archival commands'],
    ['security', 'Infra Security CLIs'],
    ['service', 'Modify use of network based services'],
    ['snmp-server', 'Modify SNMP engine parameters'],
    ['spanning-tree', 'Spanning Tree Subsystem'],
    ['tacacs-server', 'Modify TACACS query parameters'],
    ['username', 'Establish User Name Authentication'],
    ['vpdn', 'Virtual Private Dialup Network'],
    ['vpdn-group', 'VPDN group configuration'],
    ['zone', 'FW with zoning'],
    ['zone-pair', 'Zone pair command'],
    // Catalyst 2960 only [V]
    ['errdisable', 'Error disable'],
    ['mac', 'MAC configuration commands'],
    ['mls', 'mls global configuration commands'],
    ['monitor', 'Monitoring different system events'],
    ['vlan', 'VLAN commands'],
    ['vtp', 'Configure global VTP state']
  ];

  return words.map(function (w) {
    var spec = stub('stub.global.' + w[0], w[0], w[1]);
    // Reached by fallback from an interface mode, "ip ..." must not swallow what an L2 port rejects.
    if (w[0] === 'ip') spec.scope = { ifKinds: ['routed', 'svi'] };
    if (['errdisable', 'mac', 'mls', 'monitor', 'vlan', 'vtp'].indexOf(w[0]) !== -1) spec.scope = { deviceKinds: ['switch'] };
    return spec;
  });
});
