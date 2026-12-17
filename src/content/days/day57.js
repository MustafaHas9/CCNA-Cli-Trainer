// src/content/days/day57.js — Day 57 pack: layer 3 switching (SVIs, ip routing, routed ports). [P4-19]
CT.define('content/days/day57', [], function () {
  'use strict';
  // SW1 (3560) with R1 on Fa0/1, R2 on Fa0/2 and R3 on Gi0/1. The routers act as hosts with a default route to the switch.
  var VLANS = ['vlan 10', 'vlan 20', 'interface fa0/1', 'switchport mode access', 'switchport access vlan 10', 'interface fa0/2', 'switchport mode access', 'switchport access vlan 20'];
  var SVIS = ['interface vlan 10', 'ip address 10.0.10.1 255.255.255.0', 'no shutdown', 'interface vlan 20', 'ip address 10.0.20.1 255.255.255.0', 'no shutdown'];
  function host(n, net, gw) { return { config: ['hostname R' + n, 'interface g0/0', 'ip address 10.0.' + net + '.2 255.255.255.' + (net === 30 ? '252' : '0'), 'no shutdown', 'exit', 'ip route 0.0.0.0 0.0.0.0 10.0.' + net + '.1'] }; }
  function lab(swLines, start) {
    return {
      preset: 'l3-switch',
      devices: { SW1: { config: ['hostname SW1'].concat(swLines || []) }, R1: host(1, 10), R2: host(2, 20), R3: host(3, 30) },
      start: { device: start || 'SW1', mode: 'priv-exec' }
    };
  }
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }

  var CHALLENGES = [
    {
      id: 'd57-cfg-intervlan', version: 1, type: 'config', day: 57, title: 'Inter-VLAN routing on the switch', difficulty: 2,
      tags: ['l3-switch', 'svi', 'ip-routing'], blueprint: ['v1.1:3.1'],
      lab: lab(VLANS),
      task: 'R1 (VLAN 10) and R2 (VLAN 20) use the switch as default gateway: 10.0.10.1 and 10.0.20.1 (/24). Create the two SVIs on SW1 and make the switch route between them.',
      hints: ['Create "interface vlan 10" and "interface vlan 20", give them the gateway addresses and "no shutdown".', 'A multilayer switch only routes after "ip routing" in global configuration.'],
      checks: [{ rule: 'interface.ip', device: 'SW1', interface: 'Vlan10', ip: '10.0.10.1', mask: '255.255.255.0' }, { rule: 'interface.ip', device: 'SW1', interface: 'Vlan20', ip: '10.0.20.1', mask: '255.255.255.0' }, { rule: 'ip.routing', device: 'SW1' }, { rule: 'ping', from: 'R1', to: '10.0.20.2', expect: 'ok' }],
      solution: { SW1: config(SVIS.concat(['exit', 'ip routing'])) },
      explanation: 'Each SVI is the router interface of its VLAN. The SVI comes up when the VLAN exists and a port carries it; "ip routing" then lets the switch forward between the connected subnets.'
    },
    {
      id: 'd57-trb-norouting', version: 1, type: 'troubleshoot', day: 57, title: 'The gateways answer but VLANs cannot talk', difficulty: 2,
      tags: ['l3-switch', 'ip-routing', 'troubleshooting'], blueprint: ['v1.1:3.1'],
      lab: lab(VLANS.concat(SVIS)),
      task: 'R1 can ping its gateway 10.0.10.1 but not R2 at 10.0.20.2. Fix SW1.',
      hints: ['Both SVIs are up in "show ip interface brief".', '"show ip route" on the switch is empty or missing the connected networks.'],
      checks: [{ rule: 'ip.routing', device: 'SW1' }, { rule: 'ping', from: 'R1', to: '10.0.20.2', expect: 'ok' }],
      solution: { SW1: config(['ip routing']) },
      explanation: 'Without "ip routing" a multilayer switch only bridges; its SVIs answer pings but no packet is forwarded from one subnet to another.'
    },
    {
      id: 'd57-cfg-routedport', version: 1, type: 'config', day: 57, title: 'A routed port to R3', difficulty: 3,
      tags: ['l3-switch', 'routed-port'], blueprint: ['v1.1:3.1'],
      lab: lab(VLANS.concat(SVIS, ['exit', 'ip routing'])),
      task: 'R3 is cabled to Gi0/1 of SW1 and uses 10.0.30.1 as its gateway (R3 is 10.0.30.2/30). Turn Gi0/1 into a routed port with 10.0.30.1/30 so R1 can reach R3.',
      hints: ['"no switchport" turns the port into a layer 3 interface.', 'Do not forget "no shutdown" after giving it an address.'],
      checks: [{ rule: 'interface.ip', device: 'SW1', interface: 'Gi0/1', ip: '10.0.30.1', mask: '255.255.255.252' }, { rule: 'ping', from: 'R1', to: '10.0.30.2', expect: 'ok' }],
      solution: { SW1: config(['interface g0/1', 'no switchport', 'ip address 10.0.30.1 255.255.255.252', 'no shutdown']) },
      explanation: 'A routed port is not in any VLAN: "no switchport" removes the layer 2 role, after which the port takes an IP address like a router interface.'
    },
    {
      id: 'd57-cfg-static', version: 1, type: 'config', day: 57, title: 'A static route on the switch', difficulty: 3,
      tags: ['l3-switch', 'static-route'], blueprint: ['v1.1:3.1'],
      lab: lab(VLANS.concat(SVIS, ['exit', 'ip routing', 'interface g0/1', 'no switchport', 'ip address 10.0.30.1 255.255.255.252', 'no shutdown'])),
      task: 'R3 has a LAN 192.168.3.0/24 behind it (R3 is 10.0.30.2). Give SW1 a static route to that LAN.',
      hints: ['The next hop is R3\'s address on the routed link.'],
      checks: [{ rule: 'route.static', device: 'SW1', network: '192.168.3.0', mask: '255.255.255.0', nextHop: '10.0.30.2' }],
      solution: { SW1: config(['ip route 192.168.3.0 255.255.255.0 10.0.30.2']) },
      explanation: 'With "ip routing" on, a multilayer switch uses the same "ip route" syntax as a router.'
    },
    {
      id: 'd57-rec-route', version: 1, type: 'recall', day: 57, title: 'Show the switch routing table', difficulty: 1,
      tags: ['l3-switch', 'show', 'recall'], blueprint: ['v1.1:3.1'],
      lab: lab(VLANS.concat(SVIS, ['exit', 'ip routing'])),
      task: 'On SW1, display the IP routing table.',
      hints: ['"show ip route".'],
      checks: [{ rule: 'command.executed', device: 'SW1', command: 'show ip route', label: 'SW1 ran "show ip route"' }],
      solution: { SW1: ['show ip route'] },
      explanation: 'The SVIs and routed ports appear as connected (C) and local (L) routes once their interfaces are up.'
    }
  ];

  return { day: 57, title: 'Layer 3 switching', challenges: CHALLENGES };
});
