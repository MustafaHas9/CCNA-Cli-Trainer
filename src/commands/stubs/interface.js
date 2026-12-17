// src/commands/stubs/interface.js — the complete PT interface-config keyword catalog not yet implemented. [P1-09]
// See commands/stubs/exec.js for the shadowing contract. "exit" is already real (CONFIG_MODES in
// commands/global/exit-end.js includes config-if) and is intentionally omitted here.
CT.define('commands/stubs/interface', [], function () {
  'use strict';

  var ROUTER_ONLY = ['arp', 'bandwidth', 'crypto', 'custom-queue-list', 'delay', 'fair-queue', 'hold-queue', 'mac-address', 'mtu',
    'pppoe', 'pppoe-client', 'priority-group', 'service-policy', 'standby', 'tx-ring-limit'];
  var SWITCH_ONLY = ['channel-protocol', 'mdix', 'mls', 'spanning-tree', 'storm-control', 'switchport'];

  // Not offered on switch front-panel ports, so "ip address" there fails at "ip" (ROADMAP P2-01).
  var L3_ONLY = ['ip', 'ipv6']; // ip is widened to switch ports by the real specs (DHCP snooping); the stub's free text stays L3

  function stub(id, keyword, helpText) {
    var spec = {
      id: id,
      stub: true,
      modes: ['config-if', 'config-if-range'],
      scope: L3_ONLY.indexOf(keyword) !== -1 ? { ifKinds: ['routed', 'svi', 'subif', 'loopback'] } : ROUTER_ONLY.indexOf(keyword) !== -1 ? { deviceKinds: ['router'] } : SWITCH_ONLY.indexOf(keyword) !== -1 ? { deviceKinds: ['switch'] } : null,
      syntax: keyword + ' [<line:rest>]',
      help: { '<line:rest>': 'Not yet implemented' }
    };
    spec.help[keyword] = helpText;
    return spec;
  }

  var words = [
    ['arp', 'Set arp type (arpa, probe, snap) or timeout'],
    ['bandwidth', 'Set bandwidth informational parameter'],
    ['cdp', 'CDP interface subcommands'],
    ['channel-group', 'Add this interface to an Etherchannel group'],
    ['crypto', 'Encryption/Decryption commands'],
    ['custom-queue-list', 'Assign a custom queue list to an interface'],
    ['delay', 'Specify interface throughput delay'],
    ['description', 'Interface specific description'],
    ['fair-queue', 'Enable Fair Queuing on an Interface'],
    ['hold-queue', 'Set hold queue depth'],
    ['ip', 'Interface Internet Protocol config commands'],
    ['ipv6', 'IPv6 interface subcommands'],
    ['lldp', 'LLDP interface subcommands'],
    ['mac-address', 'Manually set interface MAC address'],
    ['mtu', 'Set the interface Maximum Transmission Unit (MTU)'],
    ['no', 'Negate a command or set its defaults'],
    ['pppoe', 'pppoe interface subcommands'],
    ['pppoe-client', 'pppoe client'],
    ['priority-group', 'Assign a priority group to an interface'],
    ['service-policy', 'Configure QoS Service Policy'],
    ['shutdown', 'Shutdown the selected interface'],
    ['standby', 'HSRP interface configuration commands'],
    ['tx-ring-limit', 'Configure PA level transmit ring limit'],
    // Catalyst 2960 only [V]
    ['channel-protocol', 'Select the channel protocol'],
    ['mdix', 'Set Media Dependent Interface with Crossover'],
    ['mls', 'mls interface commands'],
    ['spanning-tree', 'Spanning Tree Subsystem'],
    ['storm-control', 'Storm control configuration'],
    ['switchport', 'Set switching mode characteristics']
  ];

  return words.map(function (w) { return stub('stub.interface.' + w[0], w[0], w[1]); });
});
