// src/content/labs/exam-switching.js — Exam CLI labs: VLANs, trunks, inter-VLAN routing, EtherChannel, spanning tree.
CT.define('content/labs/exam-switching', [], function () {
  'use strict';

  var M24 = '255.255.255.0';

  function dev(name, model, x, y, caption) { return { name: name, model: 'cisco-' + model, x: x, y: y, caption: caption }; }
  function pc(name, x, y, caption) { return { name: name, model: 'pc', x: x, y: y, caption: caption }; }
  function host(ip, gw) { return ['interface g0/0', 'ip address ' + ip + ' ' + M24, 'no shutdown', 'exit', 'ip route 0.0.0.0 0.0.0.0 ' + gw]; }
  function conf(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function access(port, vlan) { return ['interface ' + port, 'switchport mode access', 'switchport access vlan ' + vlan]; }
  function ping(from, to, label) { return { rule: 'ping', from: from, to: to, expect: 'success', label: label }; }
  function portLabel(device, iface, x) {
    var parts = [x.mode ? x.mode + ' mode' : '', x.accessVlan ? 'access VLAN ' + x.accessVlan : '', x.nativeVlan ? 'native VLAN ' + x.nativeVlan : '', x.allowed ? 'allows ' + x.allowed : ''];
    return device + ' ' + iface.toUpperCase().replace('PORT-CHANNEL', 'Po') + ': ' + parts.filter(Boolean).join(', ');
  }
  function port(device, iface, extra) { return Object.assign({ rule: 'switchport', device: device, interface: iface, label: portLabel(device, iface, extra) }, extra); }
  function ran(device, command) { return { rule: 'command.executed', device: device, command: command }; }
  function has(device, line, under) { return { rule: 'running.contains', device: device, line: line, under: under, label: device + ': ' + line + (under ? ' on ' + under.replace('interface ', '') : '') }; }

  var VLAN_DEVICES = [
    dev('SW1', '2960', 260, 90), dev('SW2', '2960', 640, 90),
    pc('PC1', 160, 240, '.11'), pc('PC2', 340, 240, '.12'), pc('PC3', 560, 240, '.13'), pc('PC4', 740, 240, '.14')
  ];
  var VLAN_LINKS = [['SW1 GigabitEthernet0/1', 'SW2 GigabitEthernet0/1'], ['SW1 FastEthernet0/1', 'PC1 GigabitEthernet0/0'], ['SW1 FastEthernet0/2', 'PC2 GigabitEthernet0/0'],
    ['SW2 FastEthernet0/1', 'PC3 GigabitEthernet0/0'], ['SW2 FastEthernet0/2', 'PC4 GigabitEthernet0/0']];
  var VLAN_ZONES = [
    { x: 95, y: 190, w: 130, h: 118, color: 'green', label: 'VLAN 10' }, { x: 275, y: 190, w: 130, h: 118, color: 'yellow', label: 'VLAN 20' },
    { x: 495, y: 190, w: 130, h: 118, color: 'green', label: 'VLAN 10' }, { x: 675, y: 190, w: 130, h: 118, color: 'yellow', label: 'VLAN 20' },
    { x: 360, y: 106, w: 180, h: 44, color: 'green', label: 'VLAN 10: 10.0.10.0/24' }, { x: 360, y: 140, w: 180, h: 44, color: 'yellow', label: 'VLAN 20: 10.0.20.0/24' }
  ];
  var VLAN_HOSTS = { PC1: host('10.0.10.11', '10.0.10.1'), PC2: host('10.0.20.12', '10.0.20.1'), PC3: host('10.0.10.13', '10.0.10.1'), PC4: host('10.0.20.14', '10.0.20.1') };

  var trunk = ['interface g0/1', 'switchport mode trunk', 'switchport trunk native vlan 99', 'switchport trunk allowed vlan 10,20,99', 'switchport nonegotiate'];
  var vlans = ['vlan 10', 'name SALES', 'vlan 20', 'name ENG', 'vlan 99', 'name NATIVE'];

  var labVlan = {
    id: 'vlan-trunk', order: 1, group: 'exam', title: 'VLANs and trunks across two switches', objectives: ['2.1', '2.2'], level: 1, minutes: 10,
    scenario: 'Sales (VLAN 10) and Engineering (VLAN 20) have users on both switches. The switches are still at their defaults.',
    start: 'SW1', devices: VLAN_DEVICES, links: VLAN_LINKS, zones: VLAN_ZONES, setup: VLAN_HOSTS,
    tasks: [
      { text: 'On SW1 and SW2, create VLAN 10 (SALES), VLAN 20 (ENG) and VLAN 99 (NATIVE).',
        checks: ['SW1', 'SW2'].reduce(function (a, s) { return a.concat([[10, 'SALES'], [20, 'ENG'], [99, 'NATIVE']].map(function (v) { return { rule: 'vlan.exists', device: s, id: v[0], name: v[1] }; })); }, []) },
      { text: 'Make each PC port an access port in the VLAN shown.\nPorts: F0/1 (VLAN 10) and F0/2 (VLAN 20) on both switches.',
        checks: ['SW1', 'SW2'].reduce(function (a, s) { return a.concat([port(s, 'f0/1', { mode: 'access', accessVlan: 10 }), port(s, 'f0/2', { mode: 'access', accessVlan: 20 })]); }, []) },
      { text: 'Make the G0/1 link a trunk on both switches.\nNative VLAN 99, allow only VLANs 10, 20 and 99, and disable DTP.',
        checks: ['SW1', 'SW2'].reduce(function (a, s) { return a.concat([port(s, 'g0/1', { mode: 'trunk', nativeVlan: 99, allowed: '10,20,99' }), has(s, 'switchport nonegotiate', 'interface GigabitEthernet0/1')]); }, []) },
      { text: 'Verify the trunk from SW1 with a show command, then test that PC1 reaches PC3 and PC2 reaches PC4.',
        checks: [ran('SW1', 'show interfaces trunk'), ping('PC1', '10.0.10.13', 'PC1 can ping PC3'), ping('PC2', '10.0.20.14', 'PC2 can ping PC4')], hint: '"show interfaces trunk" lists mode, native VLAN and allowed VLANs.' },
      { text: 'Can PC1 ping PC2 now?', question: { choices: ['Yes, the trunk carries both VLANs', 'No, traffic between VLANs needs a router or layer 3 switch', 'Only if both use the native VLAN'], answer: 1,
        explain: 'A trunk carries VLANs separately. It does not route between them.' } }
    ],
    solution: { SW1: conf(vlans.concat(access('f0/1', 10), access('f0/2', 20), trunk)).concat(['show interfaces trunk']), SW2: conf(vlans.concat(access('f0/1', 10), access('f0/2', 20), trunk)) }
  };

  var labVlanTrouble = {
    id: 'vlan-troubleshoot', order: 2, group: 'exam', title: 'Troubleshoot: users cut off', objectives: ['2.1', '2.2'], level: 2, minutes: 8,
    scenario: 'After a change window, PC1 cannot reach PC3 and PC2 cannot reach PC4. The diagram shows the intended design. The trunk native VLAN is 99 and it should carry 10, 20 and 99.',
    start: 'SW1', devices: VLAN_DEVICES, links: VLAN_LINKS, zones: VLAN_ZONES,
    setup: Object.assign({
      SW1: vlans.concat(access('f0/1', 10), access('f0/2', 20), ['interface g0/1', 'switchport mode trunk', 'switchport trunk native vlan 99', 'switchport trunk allowed vlan 10,99']),
      SW2: vlans.concat(access('f0/1', 30), access('f0/2', 20), ['vlan 30', 'interface g0/1', 'switchport mode trunk', 'switchport trunk native vlan 99', 'switchport trunk allowed vlan 10,20,99'])
    }, VLAN_HOSTS),
    tasks: [
      { text: 'Restore PC1 to PC3.', checks: [port('SW2', 'f0/1', { accessVlan: 10 }), ping('PC1', '10.0.10.13', 'PC1 can ping PC3')], hint: 'Compare "show vlan brief" on both switches with the diagram.' },
      { text: 'Restore PC2 to PC4.', checks: [ping('PC2', '10.0.20.14', 'PC2 can ping PC4')], hint: 'Look at the allowed VLAN list on each end of the trunk.' },
      { text: 'Which command shows the allowed VLAN list of every trunk?', question: { choices: ['show vlan brief', 'show interfaces trunk', 'show mac address-table', 'show ip interface brief'], answer: 1,
        explain: '"show vlan brief" lists access ports only. "show interfaces trunk" shows allowed and native VLANs.' } }
    ],
    solution: { SW1: conf(['interface g0/1', 'switchport trunk allowed vlan add 20']), SW2: conf(access('f0/1', 10)) }
  };

  var labInterVlan = {
    id: 'intervlan-roas', order: 3, group: 'exam', title: 'Router on a stick', objectives: ['2.1', '2.2'], level: 2, minutes: 10,
    scenario: 'One router port must route between VLAN 10 and VLAN 20. SW1 already has the VLANs and PC ports. The PCs use .1 in their subnet as the gateway.',
    start: 'R1', devices: [dev('R1', '2911', 450, 20), dev('SW1', '2960', 450, 170), pc('PC1', 300, 270, '10.0.10.11/24'), pc('PC2', 600, 270, '10.0.20.12/24')],
    links: [['R1 GigabitEthernet0/0', 'SW1 GigabitEthernet0/1'], ['SW1 FastEthernet0/1', 'PC1 GigabitEthernet0/0'], ['SW1 FastEthernet0/2', 'PC2 GigabitEthernet0/0']],
    zones: [{ x: 225, y: 215, w: 150, h: 122, color: 'green', label: 'VLAN 10' }, { x: 525, y: 215, w: 150, h: 122, color: 'yellow', label: 'VLAN 20' }],
    setup: { SW1: ['vlan 10', 'vlan 20'].concat(access('f0/1', 10), access('f0/2', 20)), PC1: host('10.0.10.11', '10.0.10.1'), PC2: host('10.0.20.12', '10.0.20.1') },
    tasks: [
      { text: 'Make SW1 G0/1 a trunk toward R1.', checks: [port('SW1', 'g0/1', { mode: 'trunk' })] },
      { text: 'On R1, create subinterfaces G0/0.10 and G0/0.20 with 802.1Q tags and the gateway addresses (10.0.10.1 and 10.0.20.1, /24).',
        checks: [{ rule: 'subif', device: 'R1', interface: 'g0/0.10', vlan: 10, ip: '10.0.10.1' }, { rule: 'subif', device: 'R1', interface: 'g0/0.20', vlan: 20, ip: '10.0.20.1' }], hint: '"encapsulation dot1q <vlan>" comes before the IP address.' },
      { text: 'Bring the link up and prove PC1 can reach PC2.', checks: [ping('PC1', '10.0.20.12', 'PC1 can ping PC2')], hint: 'A router port starts shut down.' },
      { text: 'Which routes does R1 need for this to work?', question: { choices: ['Two static routes', 'A default route', 'None, both subnets are directly connected', 'OSPF'], answer: 2, explain: 'Each subinterface adds a connected route.' } }
    ],
    solution: { SW1: conf(['interface g0/1', 'switchport mode trunk']), R1: conf(['interface g0/0', 'no shutdown', 'interface g0/0.10', 'encapsulation dot1q 10', 'ip address 10.0.10.1 ' + M24, 'interface g0/0.20', 'encapsulation dot1q 20', 'ip address 10.0.20.1 ' + M24]) }
  };

  var svi = ['ip routing', 'vlan 10', 'vlan 20'].concat(access('f0/1', 10), access('f0/2', 20),
    ['interface vlan 10', 'ip address 10.0.10.1 ' + M24, 'no shutdown', 'interface vlan 20', 'ip address 10.0.20.1 ' + M24, 'no shutdown',
      'interface g0/1', 'no switchport', 'ip address 10.0.0.1 255.255.255.252', 'exit', 'ip route 0.0.0.0 0.0.0.0 10.0.0.2']);
  var labSvi = {
    id: 'intervlan-svi', order: 4, group: 'exam', title: 'Layer 3 switch: SVIs and a routed port', objectives: ['2.1', '3.3'], level: 2, minutes: 10,
    scenario: 'DSW1 is a multilayer switch. It should route between the two VLANs itself and send everything else to R1, whose loopback 8.8.8.8 stands in for the internet. R1 is already configured.',
    start: 'DSW1', devices: [dev('R1', '2911', 450, 10), dev('DSW1', '3560', 450, 180), pc('PC1', 300, 290, '10.0.10.11/24'), pc('PC2', 600, 290, '10.0.20.12/24')],
    links: [['DSW1 GigabitEthernet0/1', 'R1 GigabitEthernet0/0'], ['DSW1 FastEthernet0/1', 'PC1 GigabitEthernet0/0'], ['DSW1 FastEthernet0/2', 'PC2 GigabitEthernet0/0']],
    zones: [{ x: 225, y: 235, w: 150, h: 122, color: 'green', label: 'VLAN 10' }, { x: 525, y: 235, w: 150, h: 122, color: 'yellow', label: 'VLAN 20' }, { x: 550, y: 30, w: 200, h: 44, color: 'blue', label: '10.0.0.0/30, R1 is .2' }, { x: 160, y: 30, w: 190, h: 44, color: 'orange', label: 'R1 Lo0: 8.8.8.8' }],
    setup: { R1: ['interface loopback 0', 'ip address 8.8.8.8 255.255.255.255', 'interface g0/0', 'ip address 10.0.0.2 255.255.255.252', 'no shutdown', 'exit', 'ip route 10.0.10.0 255.255.255.0 10.0.0.1', 'ip route 10.0.20.0 255.255.255.0 10.0.0.1'],
      PC1: host('10.0.10.11', '10.0.10.1'), PC2: host('10.0.20.12', '10.0.20.1') },
    tasks: [
      { text: 'Enable routing on DSW1, create VLANs 10 and 20, and put F0/1 in VLAN 10 and F0/2 in VLAN 20.', checks: [{ rule: 'ip.routing', device: 'DSW1' }, port('DSW1', 'f0/1', { mode: 'access', accessVlan: 10 }), port('DSW1', 'f0/2', { mode: 'access', accessVlan: 20 })] },
      { text: 'Create the SVIs as the PC gateways: 10.0.10.1/24 and 10.0.20.1/24.', checks: [{ rule: 'interface.ip', device: 'DSW1', interface: 'vlan10', ip: '10.0.10.1', mask: M24 }, { rule: 'interface.ip', device: 'DSW1', interface: 'vlan20', ip: '10.0.20.1', mask: M24 }, ping('PC1', '10.0.20.12', 'PC1 can ping PC2')] },
      { text: 'Make G0/1 a routed port with 10.0.0.1/30 and add a default route to R1.', checks: [{ rule: 'interface.ip', device: 'DSW1', interface: 'g0/1', ip: '10.0.0.1', mask: '255.255.255.252' }, ping('PC2', '8.8.8.8', 'PC2 can ping 8.8.8.8')] },
      { text: 'Which command turns a switch port into a routed port?', question: { choices: ['ip routing', 'no switchport', 'switchport mode access', 'no shutdown'], answer: 1, explain: '"ip routing" enables routing on the switch; "no switchport" changes one port.' } }
    ],
    solution: { DSW1: conf(svi) }
  };

  var labChannel = {
    id: 'etherchannel', order: 5, group: 'exam', title: 'Layer 2 and layer 3 EtherChannel', objectives: ['2.4'], level: 2, minutes: 10,
    scenario: 'Both uplink pairs should be bundled with LACP. DSW1 to DSW2 is a routed link; DSW1 to ASW1 is a trunk.',
    start: 'DSW1', devices: [dev('DSW1', '3560', 250, 90), dev('DSW2', '3560', 650, 90), dev('ASW1', '2960', 250, 260)],
    links: [['DSW1 GigabitEthernet0/1', 'DSW2 GigabitEthernet0/1'], ['DSW1 GigabitEthernet0/2', 'DSW2 GigabitEthernet0/2'], ['DSW1 FastEthernet0/23', 'ASW1 FastEthernet0/23'], ['DSW1 FastEthernet0/24', 'ASW1 FastEthernet0/24']],
    zones: [{ x: 350, y: 14, w: 200, h: 44, color: 'blue', label: 'Po2: 10.0.12.0/30' }, { x: 300, y: 155, w: 140, h: 44, color: 'purple', label: 'Po1: trunk' }],
    setup: {},
    tasks: [
      { text: 'Bundle F0/23-24 into Port-channel 1 between DSW1 and ASW1. Both ends must actively negotiate with LACP.',
        checks: [{ rule: 'etherchannel', device: 'DSW1', group: 1, bundled: 2 }, { rule: 'etherchannel', device: 'ASW1', group: 1, bundled: 2 }, has('DSW1', 'channel-group 1 mode active', 'interface FastEthernet0/23'), has('ASW1', 'channel-group 1 mode active', 'interface FastEthernet0/23')], hint: '"interface range f0/23 - 24"' },
      { text: 'Make Port-channel 1 a trunk on DSW1.', checks: [port('DSW1', 'port-channel1', { mode: 'trunk' })] },
      { text: 'Bundle G0/1-2 between DSW1 and DSW2 into routed Port-channel 2 with LACP: 10.0.12.1/30 on DSW1 and 10.0.12.2/30 on DSW2.',
        checks: [{ rule: 'etherchannel', device: 'DSW1', group: 2, bundled: 2 }, { rule: 'interface.ip', device: 'DSW1', interface: 'port-channel2', ip: '10.0.12.1', mask: '255.255.255.252' }, ping('DSW1', '10.0.12.2', 'DSW1 can ping 10.0.12.2')], hint: 'Use "no switchport" on the physical ports before "channel-group".' },
      { text: 'Verify the bundles on DSW1.', checks: [ran('DSW1', 'show etherchannel summary')] },
      { text: 'One side is set to "passive". What must the other side be for LACP to form a bundle?', question: { choices: ['passive', 'active', 'desirable', 'auto'], answer: 1, explain: 'Passive only answers. Desirable and auto belong to PAgP.' } }
    ],
    solution: {
      DSW1: conf(['interface range f0/23 - 24', 'channel-group 1 mode active', 'interface port-channel 1', 'switchport mode trunk', 'interface range g0/1 - 2', 'no switchport', 'channel-group 2 mode active', 'interface port-channel 2', 'ip address 10.0.12.1 255.255.255.252']).concat(['show etherchannel summary']),
      ASW1: conf(['interface range f0/23 - 24', 'channel-group 1 mode active']),
      DSW2: conf(['ip routing', 'interface range g0/1 - 2', 'no switchport', 'channel-group 2 mode active', 'interface port-channel 2', 'ip address 10.0.12.2 255.255.255.252'])
    }
  };

  var labStp = {
    id: 'rapid-pvst', order: 6, group: 'exam', title: 'Rapid PVST+: control the tree', objectives: ['2.5'], level: 3, minutes: 10,
    scenario: 'Three switches form a loop. Decide who is root instead of leaving it to MAC addresses, and protect the edge port.',
    start: 'DSW1', devices: [dev('DSW1', '3560', 250, 80), dev('DSW2', '3560', 650, 80), dev('ASW1', '2960', 450, 210), pc('PC1', 700, 260, '10.0.0.11/24')],
    links: [['DSW1 GigabitEthernet0/1', 'DSW2 GigabitEthernet0/1'], ['ASW1 GigabitEthernet0/1', 'DSW1 GigabitEthernet0/2'], ['ASW1 GigabitEthernet0/2', 'DSW2 GigabitEthernet0/2'], ['ASW1 FastEthernet0/1', 'PC1 GigabitEthernet0/0']],
    setup: { PC1: ['interface g0/0', 'ip address 10.0.0.11 ' + M24, 'no shutdown'] },
    tasks: [
      { text: 'Run Rapid PVST+ on all three switches.', checks: ['DSW1', 'DSW2', 'ASW1'].map(function (s) { return has(s, 'spanning-tree mode rapid-pvst'); }) },
      { text: 'Make DSW1 the primary root and DSW2 the secondary root for VLAN 1.', checks: [{ rule: 'stp.root', device: 'DSW1', vlan: 1 }, { rule: 'running.matches', device: 'DSW2', pattern: 'spanning-tree vlan 1 priority 28672', label: 'DSW2 has the secondary root priority' }] },
      { text: 'On ASW1 F0/1, enable PortFast and BPDU guard.', checks: [has('ASW1', 'spanning-tree portfast', 'interface FastEthernet0/1'), has('ASW1', 'spanning-tree bpduguard enable', 'interface FastEthernet0/1')] },
      { text: 'Check the result on ASW1.', checks: [ran('ASW1', 'show spanning-tree')] },
      { text: 'With DSW1 primary and DSW2 secondary, which ASW1 port is blocking?', question: { choices: ['G0/1 (toward DSW1)', 'G0/2 (toward DSW2)', 'F0/1 (toward PC1)', 'None'], answer: 1,
        explain: 'G0/1 is ASW1\'s root port. On the DSW2 link, DSW2 has the better bridge ID, so it is designated and ASW1\'s port is alternate.' } }
    ],
    solution: {
      DSW1: conf(['spanning-tree mode rapid-pvst', 'spanning-tree vlan 1 root primary']),
      DSW2: conf(['spanning-tree mode rapid-pvst', 'spanning-tree vlan 1 root secondary']),
      ASW1: conf(['spanning-tree mode rapid-pvst', 'interface f0/1', 'spanning-tree portfast', 'spanning-tree bpduguard enable']).concat(['show spanning-tree'])
    }
  };

  return [labVlan, labVlanTrouble, labInterVlan, labSvi, labChannel, labStp];
});
