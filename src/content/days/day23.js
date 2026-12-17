// src/content/days/day23.js — Day 23 pack: EtherChannel, LACP and PAgP (JITL Day 23). [P4-07]
CT.define('content/days/day23', [], function () {
  'use strict';

  // SW1 and SW2 joined twice (Gi0/1 and Gi0/2 on both).
  function lab(role, sw1, sw2) {
    return {
      preset: 'campus-redundant',
      devices: { SW1: { config: ['hostname SW1'].concat(sw1 || []) }, SW2: { config: ['hostname SW2'].concat(sw2 || []) } },
      start: { device: role, mode: 'priv-exec' }
    };
  }

  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function bundle(mode) { return ['interface range g0/1 - 2', 'channel-group 1 mode ' + mode]; }

  var BOTH = [
    { rule: 'etherchannel', device: 'SW1', group: 1, bundled: 2 },
    { rule: 'etherchannel', device: 'SW2', group: 1, bundled: 2 }
  ];

  var CHALLENGES = [
    {
      id: 'd23-cfg-lacp', version: 1, type: 'config', day: 23, title: 'Bundle two links with LACP', difficulty: 2,
      tags: ['etherchannel', 'lacp'], blueprint: ['v1.1:2.4'],
      lab: lab('SW1', [], bundle('passive')),
      task: 'SW2 already waits passively for LACP on Gi0/1 and Gi0/2. On SW1, put both ports in channel-group 1 so that LACP starts the bundle.',
      hints: ['"interface range g0/1 - 2", then "channel-group 1 mode ...".', 'At least one end must be active.'],
      checks: BOTH,
      solution: { SW1: config(bundle('active')) },
      explanation: 'LACP bundles when one end is active and the other is active or passive. Two passive ends never start the conversation.'
    },
    {
      id: 'd23-cfg-pagp', version: 1, type: 'config', day: 23, title: 'The Cisco way: PAgP', difficulty: 2,
      tags: ['etherchannel', 'pagp'], blueprint: ['v1.1:2.4'],
      lab: lab('SW1', [], bundle('auto')),
      task: 'SW2 uses PAgP auto on both links. Configure SW1 so that the two links bundle into channel-group 1.',
      hints: ['PAgP modes are "desirable" and "auto".', 'An auto end only answers.'],
      checks: BOTH,
      solution: { SW1: config(bundle('desirable')) },
      explanation: 'PAgP is Cisco-proprietary. Desirable asks; auto only answers, so auto facing auto does not bundle.'
    },
    {
      id: 'd23-cfg-trunk', version: 1, type: 'config', day: 23, title: 'Trunk the Port-channel', difficulty: 2,
      tags: ['etherchannel', 'trunk'], blueprint: ['v1.1:2.4'],
      lab: lab('SW1', bundle('active'), bundle('active')),
      task: 'The two links already form Port-channel 1. Make the Port-channel a trunk on SW1.',
      hints: ['Configure the logical interface, not the members: "interface port-channel 1".'],
      checks: [{ rule: 'switchport', device: 'SW1', interface: 'port-channel 1', mode: 'trunk' }, BOTH[0]],
      solution: { SW1: config(['interface port-channel 1', 'switchport mode trunk']) },
      explanation: 'Settings made on the Port-channel are pushed to every member, so the bundle stays consistent.'
    },
    {
      id: 'd23-trb-both-passive', version: 1, type: 'troubleshoot', day: 23, title: 'Nobody starts the bundle', difficulty: 2,
      tags: ['etherchannel', 'lacp', 'troubleshooting'], blueprint: ['v1.1:2.4'],
      lab: lab('SW1', bundle('passive'), bundle('passive')),
      task: 'Both switches are configured for LACP, but "show etherchannel summary" shows the ports stand-alone. Fix SW1 without changing protocol.',
      hints: ['Two passive ends wait for each other.'],
      checks: BOTH,
      solution: { SW1: config(bundle('active')) },
      explanation: 'Passive only responds to LACP packets, so one end has to be active.'
    },
    {
      id: 'd23-trb-protocol-mismatch', version: 1, type: 'troubleshoot', day: 23, title: 'LACP meets PAgP', difficulty: 3,
      tags: ['etherchannel', 'troubleshooting'], blueprint: ['v1.1:2.4'],
      lab: lab('SW1', bundle('desirable'), bundle('active')),
      task: 'SW1 uses PAgP and SW2 uses LACP, so no bundle forms. Change SW1 to the standard protocol.',
      hints: ['LACP is the open standard (IEEE 802.3ad).'],
      checks: BOTH,
      solution: { SW1: config(bundle('active')) },
      explanation: 'Both ends must use the same protocol. LACP works between vendors; PAgP only between Cisco switches.'
    },
    {
      id: 'd23-rec-summary', version: 1, type: 'recall', day: 23, title: 'Summarise the bundles', difficulty: 1,
      tags: ['etherchannel', 'show-commands', 'recall'], blueprint: ['v1.1:2.4'],
      lab: lab('SW1', bundle('active'), bundle('active')),
      task: 'On SW1, show a one-line summary of each EtherChannel with its member ports.',
      hints: ['It is a "show etherchannel ..." command.'],
      checks: [{ rule: 'command.executed', device: 'SW1', command: 'show etherchannel summary', label: 'SW1 ran "show etherchannel summary"' }],
      solution: { SW1: ['show etherchannel summary'] },
      explanation: 'SU next to Po1 means Layer 2 and in use; (P) beside a port means it is bundled.'
    }
  ];

  return { day: 23, title: 'EtherChannel', challenges: CHALLENGES };
});
