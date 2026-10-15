// src/content/days/day08.js — Day 8 pack: IPv4 addressing on router and switch interfaces (JITL Day 8). [P3-03]
CT.define('content/days/day08', [], function () {
  'use strict';

  var CHALLENGES = [
    {
      id: 'd08-cfg-r1-g00',
      version: 1,
      type: 'config',
      day: 8,
      title: 'Bring up R1 G0/0',
      difficulty: 1,
      tags: ['ip-address', 'shutdown', 'description'],
      blueprint: ['v1.1:1.6'],
      lab: {
        preset: 'r1-sw1',
        devices: { R1: { config: ['hostname R1'] }, SW1: { config: ['hostname SW1'] } },
        start: { device: 'R1', mode: 'user-exec' }
      },
      task: 'Configure R1 G0/0 with 192.168.1.1/24, describe it as "## to SW1 ##", and enable it.',
      hints: [
        'Enter interface mode with "interface g0/0".',
        'Router interfaces are shut down by default.'
      ],
      checks: [
        { rule: 'interface.ip', device: 'R1', interface: 'g0/0', ip: '192.168.1.1', mask: '255.255.255.0' },
        { rule: 'interface.description', device: 'R1', interface: 'g0/0', equals: '## to SW1 ##' },
        { rule: 'interface.state', device: 'R1', interface: 'g0/0', status: 'up', protocol: 'up', label: 'R1 G0/0 is up/up' }
      ],
      solution: {
        R1: ['enable', 'configure terminal', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0',
          'description ## to SW1 ##', 'no shutdown', 'end']
      },
      explanation: 'Router interfaces default to administratively down, so "no shutdown" is needed after the address. ' +
        'The interface only reaches up/up because the cable to SW1 is connected and SW1\'s port is enabled.'
    },
    {
      id: 'd08-trb-sw1-svi-shut',
      version: 1,
      type: 'troubleshoot',
      day: 8,
      title: 'R1 cannot reach the switch',
      difficulty: 2,
      tags: ['svi', 'shutdown', 'ping'],
      blueprint: ['v1.1:1.6'],
      lab: {
        preset: 'r1-sw1',
        devices: {
          R1: { config: ['hostname R1', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown'] },
          SW1: { config: ['hostname SW1', 'interface vlan 1', 'ip address 192.168.1.2 255.255.255.0'] }
        },
        start: { device: 'SW1', mode: 'user-exec' }
      },
      task: 'R1 is configured correctly and its link to SW1 is connected, but R1 cannot ping the switch at 192.168.1.2. ' +
        'Fix the problem on SW1 only.',
      hints: [
        'Look at the switch\'s management interface with "show ip interface brief".',
        'A new SVI starts administratively down.'
      ],
      checks: [
        { rule: 'ping', from: 'R1', to: '192.168.1.2', expect: 'success', label: 'R1 can ping 192.168.1.2' },
        { rule: 'interface.ip', device: 'SW1', interface: 'vlan1', ip: '192.168.1.2', mask: '255.255.255.0', label: 'SW1 keeps its address' }
      ],
      solution: { SW1: ['enable', 'configure terminal', 'interface vlan 1', 'no shutdown', 'end'] },
      explanation: 'The switch\'s Vlan1 interface had its address but was still shut down, so it never answered. ' +
        '"show ip interface brief" shows it as administratively down; "no shutdown" fixes it.'
    },
    {
      id: 'd08-rec-show-ip-brief',
      version: 1,
      type: 'recall',
      day: 8,
      title: 'One line per interface',
      difficulty: 1,
      tags: ['show-commands', 'recall'],
      blueprint: ['v1.1:1.6'],
      lab: {
        preset: 'r1-sw1',
        devices: { R1: { config: ['hostname R1'] }, SW1: { config: ['hostname SW1'] } },
        start: { device: 'R1', mode: 'priv-exec' }
      },
      task: 'Show a brief, one-line-per-interface summary of the IP address and status of every interface on R1.',
      hints: ['It is a "show ip ..." command, and the keyword you want means "short version".'],
      checks: [
        { rule: 'command.executed', device: 'R1', command: 'show ip interface brief', label: 'R1 ran "show ip interface brief"' }
      ],
      solution: { R1: ['show ip interface brief'] },
      explanation: '"show ip interface brief" lists every interface with its IP address, method, status and protocol on one line each. ' +
        'Any abbreviation that resolves to it ("sh ip int br") counts.'
    }
  ];

  var R1_UP = ['hostname R1', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown'];
  var SW1_UP = ['hostname SW1', 'interface vlan 1', 'ip address 192.168.1.2 255.255.255.0', 'no shutdown'];

  // R1 + SW1 with the given setup; the console opens on `role` in `mode`.
  function lab(role, mode, r1, sw1) {
    return { preset: 'r1-sw1', devices: { R1: { config: r1 }, SW1: { config: sw1 } }, start: { device: role, mode: mode } };
  }

  CHALLENGES.push(
    {
      id: 'd08-cfg-sw1-svi', version: 1, type: 'config', day: 8, title: 'Give the switch an address', difficulty: 2,
      tags: ['svi', 'ip-address', 'shutdown'], blueprint: ['v1.1:1.6'],
      lab: lab('SW1', 'priv-exec', R1_UP, ['hostname SW1']),
      task: 'SW1 has no management address. Configure interface Vlan1 with 192.168.1.2/24 and make it usable.',
      hints: ['A Layer 2 switch is managed through a VLAN interface.', 'An SVI is administratively down until you enable it.'],
      checks: [
        { rule: 'interface.ip', device: 'SW1', interface: 'vlan1', ip: '192.168.1.2', mask: '255.255.255.0' },
        { rule: 'interface.state', device: 'SW1', interface: 'vlan1', status: 'up', protocol: 'up', label: 'SW1 Vlan1 is up/up' },
        { rule: 'ping', from: 'R1', to: '192.168.1.2', expect: 'success', label: 'R1 can ping SW1' }
      ],
      solution: { SW1: ['configure terminal', 'interface vlan 1', 'ip address 192.168.1.2 255.255.255.0', 'no shutdown', 'end'] },
      explanation: 'Switch ports have no IP addresses. The management address goes on a VLAN interface (SVI), which also needs "no shutdown". ' +
        'It comes up once a port in that VLAN is up.'
    },
    {
      id: 'd08-cfg-r1-g01', version: 1, type: 'config', day: 8, title: 'Address a second router port', difficulty: 1,
      tags: ['ip-address', 'shutdown'], blueprint: ['v1.1:1.6'],
      lab: lab('R1', 'priv-exec', ['hostname R1'], ['hostname SW1']),
      task: 'Configure R1 G0/1 with 10.0.0.1/24 and enable it. (Nothing is plugged into G0/1, so it will not come up - the configuration is what is checked.)',
      hints: ['Address first, then enable.'],
      checks: [
        { rule: 'interface.ip', device: 'R1', interface: 'g0/1', ip: '10.0.0.1', mask: '255.255.255.0' },
        { rule: 'interface.admin', device: 'R1', interface: 'g0/1', shutdown: false, label: 'R1 G0/1 is enabled' }
      ],
      solution: { R1: ['configure terminal', 'interface g0/1', 'ip address 10.0.0.1 255.255.255.0', 'no shutdown', 'end'] },
      explanation: 'The port is administratively up after "no shutdown" but stays down/down because there is no cable - "show ip interface brief" shows the difference between the two.'
    },
    {
      id: 'd08-cfg-descriptions', version: 1, type: 'config', day: 8, title: 'Label both ends of the link', difficulty: 2,
      tags: ['description'], blueprint: ['v1.1:1.6'],
      lab: lab('R1', 'priv-exec', R1_UP, SW1_UP),
      task: 'Describe R1 G0/0 as "## to SW1 ##" and SW1 Fa0/1 as "## to R1 ##".',
      hints: ['The description is typed inside the interface\'s configuration mode.', 'You will need a console on each device.'],
      checks: [
        { rule: 'interface.description', device: 'R1', interface: 'g0/0', equals: '## to SW1 ##' },
        { rule: 'interface.description', device: 'SW1', interface: 'f0/1', equals: '## to R1 ##' }
      ],
      solution: {
        R1: ['configure terminal', 'interface g0/0', 'description ## to SW1 ##', 'end'],
        SW1: ['enable', 'configure terminal', 'interface f0/1', 'description ## to R1 ##', 'end']
      },
      explanation: 'Descriptions do not affect behaviour but make "show interfaces description" and the running-config readable.'
    },
    {
      id: 'd08-cfg-default-gateway', version: 1, type: 'config', day: 8, title: 'Give the switch a way out', difficulty: 2,
      tags: ['default-gateway', 'svi'], blueprint: ['v1.1:1.6'],
      lab: lab('SW1', 'priv-exec', R1_UP, SW1_UP),
      task: 'SW1 must be reachable from other subnets. Set its default gateway to R1\'s address, 192.168.1.1.',
      hints: ['A switch uses "ip default-gateway", not a default route.'],
      checks: [{ rule: 'running.contains', device: 'SW1', line: 'ip default-gateway 192.168.1.1', label: 'SW1 uses 192.168.1.1 as its default gateway' }],
      solution: { SW1: ['configure terminal', 'ip default-gateway 192.168.1.1', 'end'] },
      explanation: 'A Layer 2 switch does not route; "ip default-gateway" tells its own management stack where to send traffic for other subnets.'
    },
    {
      id: 'd08-trb-r1-shut', version: 1, type: 'troubleshoot', day: 8, title: 'The router side is shut', difficulty: 1,
      tags: ['shutdown', 'ping'], blueprint: ['v1.1:1.6'],
      lab: lab('R1', 'priv-exec', ['hostname R1', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0'], SW1_UP),
      task: 'SW1 cannot ping R1 at 192.168.1.1, although both addresses look right. Fix R1.',
      hints: ['Look at the status column of "show ip interface brief".'],
      checks: [
        { rule: 'ping', from: 'SW1', to: '192.168.1.1', expect: 'success', label: 'SW1 can ping R1' },
        { rule: 'interface.ip', device: 'R1', interface: 'g0/0', ip: '192.168.1.1', mask: '255.255.255.0', label: 'R1 keeps its address' }
      ],
      solution: { R1: ['configure terminal', 'interface g0/0', 'no shutdown', 'end'] },
      explanation: 'A configured router interface stays administratively down until "no shutdown". The status column says "administratively down".'
    },
    {
      id: 'd08-trb-wrong-subnet', version: 1, type: 'troubleshoot', day: 8, title: 'The switch is in the wrong subnet', difficulty: 2,
      tags: ['ip-address', 'subnet', 'ping'], blueprint: ['v1.1:1.6'],
      lab: lab('SW1', 'priv-exec', R1_UP, ['hostname SW1', 'interface vlan 1', 'ip address 192.168.2.2 255.255.255.0', 'no shutdown']),
      task: 'R1 (192.168.1.1/24) cannot ping SW1. Both interfaces are up. Fix SW1 so it uses the 192.168.1.0/24 network with the address .2.',
      hints: ['Compare the network portion of both addresses.'],
      checks: [
        { rule: 'interface.ip', device: 'SW1', interface: 'vlan1', ip: '192.168.1.2', mask: '255.255.255.0' },
        { rule: 'ping', from: 'R1', to: '192.168.1.2', expect: 'success', label: 'R1 can ping SW1' }
      ],
      solution: { SW1: ['configure terminal', 'interface vlan 1', 'ip address 192.168.1.2 255.255.255.0', 'end'] },
      explanation: 'Two devices on one link must be in the same subnet. 192.168.2.2 and 192.168.1.1 are different networks, so neither answers the other.'
    },
    {
      id: 'd08-trb-wrong-interface', version: 1, type: 'troubleshoot', day: 8, title: 'The address is on the wrong port', difficulty: 3,
      tags: ['ip-address', 'interface', 'ping'], blueprint: ['v1.1:1.6'],
      lab: lab('R1', 'priv-exec', ['hostname R1', 'interface g0/1', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown'], SW1_UP),
      task: 'R1 was meant to use 192.168.1.1/24 on G0/0 (the port cabled to SW1) but it was typed on G0/1. Move it to G0/0, enable G0/0, and leave nothing behind on G0/1.',
      hints: ['An interface cannot hold two addresses in the same subnet as another interface.', 'Remove the old address with "no ip address".'],
      checks: [
        { rule: 'interface.ip', device: 'R1', interface: 'g0/0', ip: '192.168.1.1', mask: '255.255.255.0' },
        { rule: 'interface.noIp', device: 'R1', interface: 'g0/1', label: 'R1 G0/1 has no address' },
        { rule: 'ping', from: 'SW1', to: '192.168.1.1', expect: 'success', label: 'SW1 can ping R1' }
      ],
      solution: { R1: ['configure terminal', 'interface g0/1', 'no ip address', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown', 'end'] },
      explanation: 'The address sat on a port with no cable. Removing it first avoids the overlapping-subnet error, then it is configured on the port that is actually connected.'
    },
    {
      id: 'd08-trb-wrong-mask', version: 1, type: 'troubleshoot', day: 8, title: 'A mask that does not fit', difficulty: 3,
      tags: ['subnet-mask', 'ip-address', 'ping'], blueprint: ['v1.1:1.6'],
      lab: lab('SW1', 'priv-exec', R1_UP, ['hostname SW1', 'interface vlan 1', 'ip address 192.168.1.130 255.255.255.128', 'no shutdown']),
      task: 'SW1\'s address is 192.168.1.130 with mask 255.255.255.128 and R1 cannot reach it. Change SW1 to 192.168.1.2/24 as planned.',
      hints: ['Work out which /25 network 192.168.1.130 belongs to, and whether R1 (192.168.1.1) is in it.'],
      checks: [
        { rule: 'interface.ip', device: 'SW1', interface: 'vlan1', ip: '192.168.1.2', mask: '255.255.255.0' },
        { rule: 'ping', from: 'R1', to: '192.168.1.2', expect: 'success', label: 'R1 can ping SW1' }
      ],
      solution: { SW1: ['configure terminal', 'interface vlan 1', 'ip address 192.168.1.2 255.255.255.0', 'end'] },
      explanation: '192.168.1.130/25 is in the 192.168.1.128/25 network, which does not include 192.168.1.1. ' +
        'The switch cannot reply to a device it thinks is off-subnet.'
    },
    {
      id: 'd08-rec-show-interfaces', version: 1, type: 'recall', day: 8, title: 'Details of one interface', difficulty: 1,
      tags: ['show-commands', 'recall'], blueprint: ['v1.1:1.6'],
      lab: lab('R1', 'priv-exec', R1_UP, SW1_UP),
      task: 'Display the detailed status and counters of R1\'s G0/0.',
      hints: ['It is "show" followed by the word for interface details, then the interface name.'],
      checks: [{ rule: 'command.executed', device: 'R1', command: 'show interfaces g0/0', label: 'R1 ran "show interfaces g0/0"' }],
      solution: { R1: ['show interfaces g0/0'] },
      explanation: '"show interfaces <name>" prints the status, MAC address, IP address, speed/duplex and error counters of one interface.'
    }
  );

  return { day: 8, title: 'IPv4 addressing', challenges: CHALLENGES };
});
