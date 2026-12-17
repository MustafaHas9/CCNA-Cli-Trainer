// src/content/days/day47.js — Day 47 pack: port security, err-disable recovery and BPDU guard. [P4-13]
CT.define('content/days/day47', [], function () {
  'use strict';
  // R1 (G0/0 10.0.0.1/24) on SW1 Fa0/1; SW1's Vlan1 is 10.0.0.2/24.
  function lab(swLines) {
    return {
      preset: 'campus',
      devices: {
        R1: { config: ['hostname R1', 'interface g0/0', 'ip address 10.0.0.1 255.255.255.0', 'no shutdown'] },
        SW1: { config: ['hostname SW1', 'interface vlan 1', 'ip address 10.0.0.2 255.255.255.0', 'no shutdown', 'interface fa0/1', 'switchport mode access'].concat(swLines || []) }
      },
      start: { device: 'SW1', mode: 'priv-exec' }
    };
  }
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function has(line) { return { rule: 'running.contains', device: 'SW1', line: line }; }
  function show(command) { return { rule: 'command.executed', device: 'SW1', command: command, label: 'SW1 ran "' + command + '"' }; }
  var P = ' switchport port-security';
  var ping = { rule: 'ping', from: 'R1', to: '10.0.0.2', expect: 'success' };

  var CHALLENGES = [
    {
      id: 'd47-cfg-sticky', version: 1, type: 'config', day: 47, title: 'Sticky port security on an access port', difficulty: 2,
      tags: ['port-security', 'sticky'], blueprint: ['v1.1:5.7'],
      lab: lab(),
      task: 'On SW1 FastEthernet0/1 (already an access port): enable port security, allow at most 2 addresses, learn them as sticky, and use the restrict violation mode.',
      hints: ['Enable it with "switchport port-security" first; the other settings are further keywords of the same command.', 'The mode is chosen with "violation".'],
      checks: [has(P), has(P + ' maximum 2'), has(P + ' violation restrict'), has(P + ' mac-address sticky'), ping],
      solution: { SW1: config(['interface fa0/1', 'switchport port-security', 'switchport port-security maximum 2', 'switchport port-security mac-address sticky', 'switchport port-security violation restrict']) },
      explanation: 'Sticky learning turns dynamically learned addresses into configuration lines. Restrict drops frames from violators and logs them, but keeps the port up (shutdown, the default, err-disables the port).'
    },
    {
      id: 'd47-cfg-dynamic-port', version: 1, type: 'config', day: 47, title: 'Port security needs a static port mode', difficulty: 2,
      tags: ['port-security', 'switchport'], blueprint: ['v1.1:5.7'],
      lab: { preset: 'campus', devices: { SW1: { config: ['hostname SW1'] } }, start: { device: 'SW1', mode: 'priv-exec' } },
      task: 'Enable port security on SW1 FastEthernet0/1. IOS refuses it on a port that is still negotiating its mode, so set the port to the right mode first.',
      hints: ['"Command rejected ... is a dynamic port."', 'A port that connects an end device is an access port.'],
      checks: [has(' switchport mode access'), has(P)],
      solution: { SW1: config(['interface fa0/1', 'switchport port-security', 'switchport mode access', 'switchport port-security']) },
      explanation: 'Port security only works on ports that are statically access or trunk. With the default dynamic auto mode IOS rejects the command.'
    },
    {
      id: 'd47-trb-errdisabled', version: 1, type: 'troubleshoot', day: 47, title: 'The port went err-disabled', difficulty: 3,
      tags: ['port-security', 'errdisable', 'troubleshooting'], blueprint: ['v1.1:5.7'],
      lab: lab(['switchport port-security', 'switchport port-security mac-address 0001.0001.0001']),
      task: 'R1 lost contact with SW1 as soon as it was plugged into Fa0/1. A secure MAC address is configured that does not belong to R1. Remove it and bring the port back (R1 can then ping 10.0.0.2).',
      hints: ['Check "show port-security interface fa0/1" and "show interfaces status".', 'Fixing the configuration is not enough: the port has to be bounced with shutdown, then no shutdown. Afterwards a dynamic address is learned again.'],
      checks: [{ rule: 'running.lacks', device: 'SW1', line: P + ' mac-address 0001.0001.0001' }, ping],
      solution: { SW1: config(['interface fa0/1', 'no switchport port-security mac-address 0001.0001.0001', 'shutdown', 'no shutdown']) },
      explanation: 'In shutdown mode a violation puts the port in the err-disabled state. It stays down until it is bounced manually or errdisable recovery is configured.'
    },
    {
      id: 'd47-cfg-recovery', version: 1, type: 'config', day: 47, title: 'Let err-disabled ports recover', difficulty: 2,
      tags: ['errdisable', 'recovery'], blueprint: ['v1.1:5.7'],
      lab: lab(),
      task: 'On SW1, let ports that were err-disabled by port security recover automatically after 60 seconds.',
      hints: ['"errdisable recovery cause ..." and "errdisable recovery interval ..."'],
      checks: [has('errdisable recovery cause psecure-violation'), has('errdisable recovery interval 60')],
      solution: { SW1: config(['errdisable recovery cause psecure-violation', 'errdisable recovery interval 60']) },
      explanation: 'Without recovery an err-disabled port stays down until someone shuts and re-enables it. The default interval is 300 seconds.'
    },
    {
      id: 'd47-cfg-bpduguard', version: 1, type: 'config', day: 47, title: 'PortFast with BPDU guard', difficulty: 2,
      tags: ['stp', 'portfast', 'bpduguard'], blueprint: ['v1.1:2.5'],
      lab: lab(),
      task: 'Fa0/1 on SW1 faces an end device. Make it forward immediately (PortFast) and err-disable the port if a BPDU ever arrives.',
      hints: ['"spanning-tree portfast" and "spanning-tree bpduguard enable" under the interface.'],
      checks: [has(' spanning-tree portfast'), has(' spanning-tree bpduguard enable'), ping],
      solution: { SW1: config(['interface fa0/1', 'spanning-tree portfast', 'spanning-tree bpduguard enable']) },
      explanation: 'BPDU guard protects the spanning tree from a switch plugged into an edge port: the port goes err-disabled when it hears a BPDU.'
    },
    {
      id: 'd47-rec-port-security', version: 1, type: 'recall', day: 47, title: 'Show a port\'s security status', difficulty: 1,
      tags: ['port-security', 'show', 'recall'], blueprint: ['v1.1:5.7'],
      lab: lab([' switchport port-security'.trim()]),
      task: 'On SW1, display the port security details of FastEthernet0/1.',
      hints: ['"show port-security interface ..."'],
      checks: [show('show port-security interface fa0/1')],
      solution: { SW1: ['show port-security interface fa0/1'] },
      explanation: 'It shows the violation mode, the maximum, the number of secure addresses and the last violating source.'
    },
    {
      id: 'd47-rec-errdisable', version: 1, type: 'recall', day: 47, title: 'Show the errdisable recovery settings', difficulty: 1,
      tags: ['errdisable', 'show', 'recall'], blueprint: ['v1.1:5.7'],
      lab: lab(),
      task: 'On SW1, display which err-disable causes recover automatically and the timer interval.',
      hints: ['"show errdisable ..."'],
      checks: [show('show errdisable recovery')],
      solution: { SW1: ['show errdisable recovery'] },
      explanation: 'It lists every cause with Enabled or Disabled and the recovery timer.'
    }
  ];

  return { day: 47, title: 'Port security and STP guards', challenges: CHALLENGES };
});