// src/content/days/day58.js — Day 58 pack: spanning tree protection (root guard, loop guard, BPDU filter, storm control). [P4-20]
CT.define('content/days/day58', [], function () {
  'use strict';
  // SW1 — SW2 — SW3 on trunks; SW1 is the intended root (priority 4096).
  var TRUNKS = { SW1: ['interface g0/1', 'switchport mode trunk'], SW2: ['interface g0/1', 'switchport mode trunk', 'interface g0/2', 'switchport mode trunk'], SW3: ['interface g0/1', 'switchport mode trunk'] };
  function sw(name, extra) { return { config: ['hostname ' + name].concat(TRUNKS[name], extra || []) }; }
  function lab(rogue, start) {
    return {
      preset: 'vtp-chain',
      devices: { SW1: sw('SW1', ['spanning-tree vlan 1 priority 4096']), SW2: sw('SW2'), SW3: sw('SW3', rogue ? ['spanning-tree vlan 1 priority 0'] : []) },
      start: { device: start || 'SW2', mode: 'priv-exec' }
    };
  }
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function has(device, line, under) { var c = { rule: 'running.contains', device: device, line: line }; if (under) c.under = under; return c; }

  var CHALLENGES = [
    {
      id: 'd58-cfg-rootguard', version: 1, type: 'config', day: 58, title: 'Protect the root with root guard', difficulty: 2,
      tags: ['stp', 'root-guard'], blueprint: ['v1.1:2.5'],
      lab: lab(false),
      task: 'SW1 must stay the root bridge. SW2 Gi0/2 faces SW3, which should never become root. Enable root guard on that port.',
      hints: ['It is an interface command under "spanning-tree".'],
      checks: [has('SW2', ' spanning-tree guard root', 'interface GigabitEthernet0/2')],
      solution: { SW2: config(['interface g0/2', 'spanning-tree guard root']) },
      explanation: 'Root guard puts a designated port into root-inconsistent state when it hears a superior BPDU, so a newly attached switch cannot take over the root role. The port recovers when the superior BPDUs stop.'
    },
    {
      id: 'd58-trb-rogue', version: 1, type: 'troubleshoot', day: 58, title: 'A rogue switch took over the root', difficulty: 3,
      tags: ['stp', 'root-guard', 'troubleshooting'], blueprint: ['v1.1:2.5'],
      lab: lab(true),
      task: 'SW3 was plugged in with bridge priority 0 and is now the root for VLAN 1, although SW1 should be. Without touching SW3, make SW2 ignore it so its root port points at SW1 again.',
      hints: ['"show spanning-tree vlan 1" on SW2 shows the root port toward SW3 (Gi0/2).', 'Protect the port facing the rogue switch.'],
      checks: [{ rule: 'stp.role', device: 'SW2', interface: 'Gi0/1', vlan: 1, role: 'Root' }, has('SW2', ' spanning-tree guard root', 'interface GigabitEthernet0/2')],
      solution: { SW2: config(['interface g0/2', 'spanning-tree guard root']) },
      explanation: 'Root guard blocks the superior BPDUs from SW3, so SW2 keeps SW1 as root and logs ROOTGUARD_BLOCK on Gi0/2.'
    },
    {
      id: 'd58-cfg-loopguard', version: 1, type: 'config', day: 58, title: 'Loop guard on every port', difficulty: 2,
      tags: ['stp', 'loop-guard'], blueprint: ['v1.1:2.5'],
      lab: lab(false),
      task: 'Enable loop guard by default on SW2 for all point-to-point ports.',
      hints: ['It is a global command: "spanning-tree loopguard default".'],
      checks: [has('SW2', 'spanning-tree loopguard default')],
      solution: { SW2: config(['spanning-tree loopguard default']) },
      explanation: 'Loop guard stops a root or alternate port from becoming designated when BPDUs suddenly stop arriving, which would otherwise create a loop on a unidirectional link.'
    },
    {
      id: 'd58-cfg-bpdufilter', version: 1, type: 'config', day: 58, title: 'BPDU filter on an edge port', difficulty: 2,
      tags: ['stp', 'bpdufilter'], blueprint: ['v1.1:2.5'],
      lab: lab(false),
      task: 'On SW2 FastEthernet0/5 (a host port) enable PortFast and BPDU filtering so the port neither sends nor receives BPDUs.',
      hints: ['PortFast first, then "spanning-tree bpdufilter enable".'],
      checks: [has('SW2', ' spanning-tree portfast', 'interface FastEthernet0/5'), has('SW2', ' spanning-tree bpdufilter enable', 'interface FastEthernet0/5')],
      solution: { SW2: config(['interface fa0/5', 'switchport mode access', 'spanning-tree portfast', 'spanning-tree bpdufilter enable']) },
      explanation: 'BPDU filter silences the port. Use it only on ports that can never connect to another switch; a filtered link between two switches creates a loop.'
    },
    {
      id: 'd58-cfg-storm', version: 1, type: 'config', day: 58, title: 'Storm control on an access port', difficulty: 2,
      tags: ['storm-control'], blueprint: ['v1.1:5.7'],
      lab: lab(false),
      task: 'On SW2 FastEthernet0/5 limit broadcasts to 20 percent of the bandwidth (resume at 10 percent) and shut the port down when the limit is exceeded.',
      hints: ['"storm-control broadcast level 20 10" and "storm-control action shutdown".'],
      checks: [has('SW2', ' storm-control broadcast level 20.00 10.00', 'interface FastEthernet0/5'), has('SW2', ' storm-control action shutdown', 'interface FastEthernet0/5')],
      solution: { SW2: config(['interface fa0/5', 'storm-control broadcast level 20 10', 'storm-control action shutdown']) },
      explanation: 'The first level is the rising threshold that starts suppression, the second the falling threshold that ends it. With action shutdown the port goes err-disabled instead of just dropping the excess traffic.'
    },
    {
      id: 'd58-rec-inconsistent', version: 1, type: 'recall', day: 58, title: 'List the ports spanning tree is holding down', difficulty: 1,
      tags: ['stp', 'show', 'recall'], blueprint: ['v1.1:2.5'],
      lab: lab(true),
      task: 'On SW2, display the ports that a spanning tree guard has put into an inconsistent state.',
      hints: ['"show spanning-tree inconsistentports".'],
      checks: [{ rule: 'command.executed', device: 'SW2', command: 'show spanning-tree inconsistentports', label: 'SW2 ran "show spanning-tree inconsistentports"' }],
      solution: { SW2: ['show spanning-tree inconsistentports'] },
      explanation: 'The command lists each VLAN and interface together with the reason, such as Root Inconsistent or Loop Inconsistent.'
    }
  ];

  return { day: 58, title: 'Spanning tree protection', challenges: CHALLENGES };
});