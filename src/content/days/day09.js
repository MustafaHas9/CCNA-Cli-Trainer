// src/content/days/day09.js — Day 9 pack: interface settings - ranges, speed, duplex and the mismatches they cause (JITL Day 9). [P3-09]
CT.define('content/days/day09', [], function () {
  'use strict';

  var R1_UP = ['hostname R1', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown'];
  var SW1_UP = ['hostname SW1', 'interface vlan 1', 'ip address 192.168.1.2 255.255.255.0', 'no shutdown'];

  // R1 + SW1; the console opens on `role` in privileged EXEC.
  function lab(role, r1, sw1) {
    return { preset: 'r1-sw1', devices: { R1: { config: r1 }, SW1: { config: sw1 } }, start: { device: role, mode: 'priv-exec' } };
  }

  var SW = ['configure terminal'];
  var BOTH_AUTO_R1 = ['configure terminal', 'interface g0/0', 'no speed', 'no duplex', 'end'];

  var CHALLENGES = [
    {
      id: 'd09-cfg-shutdown-unused', version: 1, type: 'config', day: 9, title: 'Shut every unused switch port', difficulty: 2,
      tags: ['interface-range', 'shutdown', 'security'], blueprint: ['v1.1:5.1'],
      lab: lab('SW1', R1_UP, SW1_UP),
      task: 'Only Fa0/1 is cabled. Shut down every other FastEthernet and GigabitEthernet port on SW1, using interface ranges.',
      hints: ['"interface range" accepts several ranges separated by commas.', 'Fa0/2 - 24 and Gi0/1 - 2 are the ports to shut.'],
      checks: [
        { rule: 'interfaces.shutdownAllExcept', device: 'SW1', except: ['f0/1'], label: 'Every port except Fa0/1 is shut down' },
        { rule: 'interface.admin', device: 'SW1', interface: 'f0/1', shutdown: false, label: 'Fa0/1 is still enabled' }
      ],
      solution: { SW1: SW.concat(['interface range f0/2 - 24 , g0/1 - 2', 'shutdown', 'end']) },
      explanation: 'Unused switch ports are a security risk: shutting them stops anyone plugging in. A range applies one command to many ports at once.'
    },
    {
      id: 'd09-cfg-range-descriptions', version: 1, type: 'config', day: 9, title: 'Describe a block of ports', difficulty: 2,
      tags: ['interface-range', 'description'], blueprint: ['v1.1:5.1'],
      lab: lab('SW1', R1_UP, SW1_UP),
      task: 'Describe Fa0/2 through Fa0/5 as "## not in use ##" with a single range command.',
      hints: ['interface range f0/2 - 5, then description.'],
      checks: ['f0/2', 'f0/3', 'f0/4', 'f0/5'].map(function (p) {
        return { rule: 'interface.description', device: 'SW1', interface: p, equals: '## not in use ##' };
      }),
      solution: { SW1: SW.concat(['interface range f0/2 - 5', 'description ## not in use ##', 'end']) },
      explanation: 'In range mode every command applies to each port in the range. "show interfaces status" then lists the description in its Name column.'
    },
    {
      id: 'd09-cfg-fixed-100-full', version: 1, type: 'config', day: 9, title: 'Hard-set both ends to 100 Mb/s full', difficulty: 2,
      tags: ['speed', 'duplex'], blueprint: ['v1.1:2.1'],
      lab: lab('R1', R1_UP, SW1_UP),
      task: 'Force the link between R1 G0/0 and SW1 Fa0/1 to 100 Mb/s full duplex, configured on both devices so they match.',
      hints: ['Set speed and duplex on both ends.', 'Mismatched settings cause errors; identical ones do not.'],
      checks: [
        { rule: 'interface.speed', device: 'R1', interface: 'g0/0', value: '100' },
        { rule: 'interface.duplex', device: 'R1', interface: 'g0/0', value: 'full' },
        { rule: 'interface.speed', device: 'SW1', interface: 'f0/1', value: '100' },
        { rule: 'interface.duplex', device: 'SW1', interface: 'f0/1', value: 'full' },
        { rule: 'interface.oper', device: 'SW1', interface: 'f0/1', speed: 100, duplex: 'full', label: 'The link runs at 100 full' },
        { rule: 'link.noDuplexMismatch', device: 'R1', interface: 'g0/0' }
      ],
      solution: {
        R1: ['configure terminal', 'interface g0/0', 'speed 100', 'duplex full', 'end'],
        SW1: ['enable', 'configure terminal', 'interface f0/1', 'speed 100', 'duplex full', 'end']
      },
      explanation: 'When both speed and duplex are forced the ends do not negotiate, so they must be configured identically on both sides.'
    },
    {
      id: 'd09-trb-duplex-r1-forced', version: 1, type: 'troubleshoot', day: 9, title: 'Late collisions on the switch', difficulty: 3,
      tags: ['duplex', 'mismatch', 'collisions'], blueprint: ['v1.1:2.1'],
      lab: lab('R1', ['hostname R1', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown', 'speed 100', 'duplex full'], SW1_UP),
      task: 'The link works but the switch reports late collisions and R1 reports CRC errors: there is a duplex mismatch. ' +
        'Fix it by changing R1 only, without hard-setting the switch.',
      hints: ['The switch is auto-negotiating. What does an auto port do when its neighbour is forced?', 'Let R1 negotiate too.'],
      checks: [
        { rule: 'link.noDuplexMismatch', device: 'R1', interface: 'g0/0', label: 'The two ends agree on duplex' },
        { rule: 'interface.state', device: 'R1', interface: 'g0/0', status: 'up', protocol: 'up' }
      ],
      solution: { R1: BOTH_AUTO_R1 },
      explanation: 'A forced end does not negotiate, so the auto end falls back to half duplex at 10/100 Mb/s. One side full and the other half means collisions. ' +
        'Returning R1 to auto lets both ends agree.'
    },
    {
      id: 'd09-trb-duplex-sw1-forced', version: 1, type: 'troubleshoot', day: 9, title: 'The router runs half duplex', difficulty: 3,
      tags: ['duplex', 'mismatch'], blueprint: ['v1.1:2.1'],
      lab: lab('SW1', R1_UP, SW1_UP.concat(['interface f0/1', 'speed 100', 'duplex full'])),
      task: 'SW1 Fa0/1 is forced to 100 Mb/s full, and R1 G0/0 is on automatic. They disagree about duplex. Fix it on SW1 so no side has to be hard-set.',
      hints: ['Which device is not negotiating?'],
      checks: [{ rule: 'link.noDuplexMismatch', device: 'SW1', interface: 'f0/1', label: 'The two ends agree on duplex' }],
      solution: { SW1: ['configure terminal', 'interface f0/1', 'no speed', 'no duplex', 'end'] },
      explanation: 'R1 is auto-negotiating against a forced switch port, so it chose half duplex. Putting the switch back on auto fixes both ends.'
    },
    {
      id: 'd09-trb-speed-auto-vs-fixed', version: 1, type: 'troubleshoot', day: 9, title: 'The link will not come up (speeds)', difficulty: 3,
      tags: ['speed', 'link-down'], blueprint: ['v1.1:2.1'],
      lab: lab('R1', ['hostname R1', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown', 'speed 100'], SW1_UP.concat(['interface f0/1', 'speed 10'])),
      task: 'R1 G0/0 and SW1 Fa0/1 are both enabled and cabled, but the link is down. SW1 is deliberately set to 10 Mb/s. ' +
        'Change R1 so the link comes up.',
      hints: ['Two ends forced to different speeds cannot link.', 'R1 can negotiate down to what the switch offers.'],
      checks: [{ rule: 'interface.state', device: 'R1', interface: 'g0/0', status: 'up', protocol: 'up', label: 'R1 G0/0 is up/up' }],
      solution: { R1: ['configure terminal', 'interface g0/0', 'no speed', 'end'] },
      explanation: 'Both ends had a fixed speed that differed (100 and 10), so there was no common speed. Removing R1\'s setting lets it match 10 Mb/s.'
    },
    {
      id: 'd09-trb-speed-both-fixed', version: 1, type: 'troubleshoot', day: 9, title: 'Both ends forced, different speeds', difficulty: 3,
      tags: ['speed', 'duplex', 'link-down'], blueprint: ['v1.1:2.1'],
      lab: lab('R1', ['hostname R1', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown', 'speed 100', 'duplex full'],
        SW1_UP.concat(['interface f0/1', 'speed 10', 'duplex full'])),
      task: 'R1 is forced to 100 Mb/s full and SW1 to 10 Mb/s full; the link is down. SW1 must stay at 10 Mb/s full - make R1 match it, keeping both forced.',
      hints: ['Forced ends must be identical.'],
      checks: [
        { rule: 'interface.state', device: 'R1', interface: 'g0/0', status: 'up', protocol: 'up', label: 'R1 G0/0 is up/up' },
        { rule: 'link.noDuplexMismatch', device: 'R1', interface: 'g0/0' }
      ],
      solution: { R1: ['configure terminal', 'interface g0/0', 'speed 10', 'duplex full', 'end'] },
      explanation: 'When neither side negotiates, the speeds and duplex must match exactly. Setting R1 to 10 / full makes the two forced ends identical.'
    },
    {
      id: 'd09-rec-show-int-status', version: 1, type: 'recall', day: 9, title: 'A table of port status', difficulty: 1,
      tags: ['show-commands', 'interfaces-status', 'recall'], blueprint: ['v1.1:2.1'],
      lab: lab('SW1', R1_UP, SW1_UP),
      task: 'Show one line per switch port with its status, VLAN, duplex, speed and type.',
      hints: ['"show interfaces" followed by a one-word keyword for the table view.'],
      checks: [{ rule: 'command.executed', device: 'SW1', command: 'show interfaces status', label: 'SW1 ran "show interfaces status"' }],
      solution: { SW1: ['show interfaces status'] },
      explanation: '"show interfaces status" is the quickest way to see which ports are connected, their negotiated speed/duplex ("a-full", "a-100") and any description.'
    },
    {
      id: 'd09-rec-counters', version: 1, type: 'recall', day: 9, title: 'Check a port for errors', difficulty: 2,
      tags: ['show-commands', 'collisions', 'crc', 'recall'], blueprint: ['v1.1:2.1'],
      lab: lab('SW1', ['hostname R1', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown', 'speed 100', 'duplex full'], SW1_UP),
      task: 'SW1 may have a duplex problem on Fa0/1. Display that port\'s detailed counters, where late collisions and CRC errors appear.',
      hints: ['Not the table view - the detailed one for a single port.'],
      checks: [{ rule: 'command.executed', device: 'SW1', command: 'show interfaces f0/1', label: 'SW1 ran "show interfaces f0/1"' }],
      solution: { SW1: ['show interfaces f0/1'] },
      explanation: 'Late collisions are counted by the half-duplex side; CRC errors and runts show up on the full-duplex side. ' +
        'Seeing them together on a link means the two ends disagree on duplex.'
    },
    {
      id: 'd09-trb-mix-security-link', version: 1, type: 'troubleshoot', day: 9, title: 'Three problems on R1', difficulty: 3,
      tags: ['password-encryption', 'shutdown', 'duplex', 'mixed'], blueprint: ['v1.1:2.1', 'v1.1:5.1'],
      lab: lab('R1', ['hostname R1', 'enable password cisco', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0', 'speed 100', 'duplex full'], SW1_UP),
      task: 'On R1: the enable password is readable in the running-config, G0/0 is not in use, and the link will have a duplex mismatch once it is up. ' +
        'Fix all three: encrypt the password, enable G0/0, and let the interface negotiate.',
      hints: ['Three separate fixes: a global command, an interface command, and a reset of speed and duplex.'],
      checks: [
        { rule: 'enable.password', device: 'R1', set: true, password: 'cisco', encrypted: true, label: 'The enable password is encrypted' },
        { rule: 'interface.state', device: 'R1', interface: 'g0/0', status: 'up', protocol: 'up' },
        { rule: 'link.noDuplexMismatch', device: 'R1', interface: 'g0/0' }
      ],
      solution: { R1: ['configure terminal', 'service password-encryption', 'interface g0/0', 'no shutdown', 'no speed', 'no duplex', 'end'] },
      explanation: 'Each symptom has its own cause: password-encryption for the readable password, "no shutdown" for the dead port, and removing the forced speed/duplex for the mismatch.'
    },
    {
      id: 'd09-trb-mix-subnet-speed', version: 1, type: 'troubleshoot', day: 9, title: 'No connectivity: two faults', difficulty: 3,
      tags: ['ip-address', 'speed', 'ping', 'mixed'], blueprint: ['v1.1:1.6', 'v1.1:2.1'],
      lab: lab('R1', ['hostname R1', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown', 'speed 10'],
        ['hostname SW1', 'interface vlan 1', 'ip address 192.168.2.2 255.255.255.0', 'no shutdown', 'interface f0/1', 'speed 100']),
      task: 'R1 cannot ping SW1 (it should be 192.168.1.2/24). There is a layer 1/2 problem on the link and a layer 3 problem on the switch. Fix both; leave the switch port at 100 Mb/s.',
      hints: ['Check the link first - is the interface up/up?', 'Then check that both addresses are in the same subnet.'],
      checks: [
        { rule: 'interface.state', device: 'R1', interface: 'g0/0', status: 'up', protocol: 'up' },
        { rule: 'interface.ip', device: 'SW1', interface: 'vlan1', ip: '192.168.1.2', mask: '255.255.255.0' },
        { rule: 'ping', from: 'R1', to: '192.168.1.2', expect: 'success', label: 'R1 can ping SW1' }
      ],
      solution: {
        R1: ['configure terminal', 'interface g0/0', 'no speed', 'end'],
        SW1: ['enable', 'configure terminal', 'interface vlan 1', 'ip address 192.168.1.2 255.255.255.0', 'end']
      },
      explanation: 'Work from the bottom up: the forced speeds (10 and 100) kept the link down; once that is fixed the 192.168.2.0 address on the switch is in a different subnet from R1.'
    },
    {
      id: 'd09-trb-mix-hardening', version: 1, type: 'troubleshoot', day: 9, title: 'Harden the switch', difficulty: 3,
      tags: ['line-console', 'login', 'interface-range', 'shutdown', 'mixed'], blueprint: ['v1.1:5.1'],
      lab: lab('SW1', R1_UP, SW1_UP.concat(['line console 0', 'password Cisco123'])),
      task: 'SW1 has a console password but the console never asks for it, and every unused port is still enabled. ' +
        'Make the console prompt for its password (keep it) and shut every port except Fa0/1.',
      hints: ['One fix is under the console line; the other is a range of ports.'],
      checks: [
        { rule: 'line.login', device: 'SW1', line: 'con 0', value: true, label: 'The console asks for the password' },
        { rule: 'line.password', device: 'SW1', line: 'con 0', set: true, password: 'Cisco123', label: 'The password is unchanged' },
        { rule: 'interfaces.shutdownAllExcept', device: 'SW1', except: ['f0/1'], label: 'Every port except Fa0/1 is shut' }
      ],
      solution: { SW1: ['configure terminal', 'line console 0', 'login', 'exit', 'interface range f0/2 - 24 , g0/1 - 2', 'shutdown', 'end'] },
      explanation: 'A password without "login" protects nothing, and enabled unused ports invite unauthorised devices. Both are quick wins when securing a switch.'
    }
  ];

  return { day: 9, title: 'Interface speed, duplex and ranges', challenges: CHALLENGES };
});
