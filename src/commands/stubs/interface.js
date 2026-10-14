// src/commands/stubs/interface.js — the complete PT interface-config keyword catalog not yet implemented. [P1-09]
// See commands/stubs/exec.js for the shadowing contract. "exit" is already real (CONFIG_MODES in
// commands/global/exit-end.js includes config-if) and is intentionally omitted here.
CT.define('commands/stubs/interface', [], function () {
  'use strict';

  function stub(id, keyword, helpText) {
    var spec = {
      id: id,
      stub: true,
      modes: ['config-if'],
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
    ['tx-ring-limit', 'Configure PA level transmit ring limit']
  ];

  return words.map(function (w) { return stub('stub.interface.' + w[0], w[0], w[1]); });
});
