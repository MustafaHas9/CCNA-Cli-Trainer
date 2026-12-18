// src/content/days/day64.js - Day 64 pack: QoS with MQC (class-map, policy-map, service-policy). [P4-26]
CT.define('content/days/day64', [], function () {
  'use strict';
  function lab(r1) { return { preset: 'ospf-triangle', devices: { R1: { config: ['hostname R1'].concat(r1 || []) } }, start: { device: 'R1', mode: 'priv-exec' } }; }
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function has(line, under) { var c = { rule: 'running.contains', device: 'R1', line: line }; if (under) c.under = under; return c; }
  var VOICE = ['class-map match-all VOICE', 'match dscp ef'];

  var CHALLENGES = [
    {
      id: 'd64-cfg-classmap', version: 1, type: 'config', day: 64, title: 'Classify voice traffic', difficulty: 2,
      tags: ['qos', 'classification', 'mqc'], blueprint: ['v1.1:4.7'],
      lab: lab(),
      task: 'On R1 create class-map VOICE (match-all) that matches packets marked DSCP EF.',
      hints: ['"class-map match-all VOICE", then "match dscp ef" in class-map configuration mode.'],
      checks: [has('class-map match-all VOICE'), has(' match dscp ef', 'class-map match-all VOICE')],
      solution: { R1: config(VOICE) },
      explanation: 'A class-map classifies traffic. With match-all every match statement must be true; EF (DSCP 46) is the marking used for voice.'
    },
    {
      id: 'd64-cfg-policy', version: 1, type: 'config', day: 64, title: 'Priority queue for voice', difficulty: 3,
      tags: ['qos', 'queueing', 'mqc'], blueprint: ['v1.1:4.7'],
      lab: lab(VOICE),
      task: 'Class-map VOICE already exists. Create policy-map WAN: class VOICE gets a strict priority queue of 128 kbps, and class-default gets fair-queue. Attach WAN to GigabitEthernet0/0 in the outbound direction.',
      hints: ['policy-map WAN, class VOICE, priority 128.', '"service-policy output WAN" is configured on the interface.'],
      checks: [has(' priority 128', 'policy-map WAN'), has('  priority 128', 'policy-map WAN'), has(' service-policy output WAN', 'interface GigabitEthernet0/0')],
      solution: { R1: config(['policy-map WAN', 'class VOICE', 'priority 128', 'class class-default', 'fair-queue', 'exit', 'exit', 'interface g0/0', 'service-policy output WAN']) },
      explanation: 'The priority command creates a low-latency queue that is served first but is policed to its rate; every other class shares what remains. Policies are applied per direction with service-policy.'
    },
    {
      id: 'd64-cfg-marking', version: 1, type: 'config', day: 64, title: 'Mark and guarantee web traffic', difficulty: 3,
      tags: ['qos', 'marking', 'bandwidth'], blueprint: ['v1.1:4.7'],
      lab: lab(['ip access-list extended WEBACL', 'permit tcp any any eq 80', 'exit']),
      task: 'Create class-map WEB (match-any) that matches access list WEBACL. In policy-map MARK, class WEB sets DSCP AF21 and is guaranteed 20 percent of the bandwidth. Apply MARK inbound on GigabitEthernet0/0.',
      hints: ['"match access-group name WEBACL".', '"set dscp af21" and "bandwidth percent 20" in the class.'],
      checks: [has(' match access-group name WEBACL', 'class-map match-any WEB'), has('  set dscp af21', 'policy-map MARK'), has('  bandwidth percent 20', 'policy-map MARK'), has(' service-policy input MARK', 'interface GigabitEthernet0/0')],
      solution: { R1: config(['class-map match-any WEB', 'match access-group name WEBACL', 'policy-map MARK', 'class WEB', 'set dscp af21', 'bandwidth percent 20', 'exit', 'exit', 'interface g0/0', 'service-policy input MARK']) },
      explanation: 'Marking (set) is usually done as close to the source as possible and inbound; queueing (bandwidth, priority) acts on the outbound direction.'
    },
    {
      id: 'd64-rec-show', version: 1, type: 'recall', day: 64, title: 'Verify the applied policy', difficulty: 1,
      tags: ['qos', 'show', 'recall'], blueprint: ['v1.1:4.7'],
      lab: lab(VOICE.concat(['policy-map WAN', 'class VOICE', 'priority 128', 'exit', 'exit', 'interface g0/0', 'service-policy output WAN'])),
      task: 'Display the per-class statistics of the policy attached to GigabitEthernet0/0.',
      hints: ['"show policy-map interface GigabitEthernet0/0".'],
      checks: [{ rule: 'command.executed', device: 'R1', command: 'show policy-map interface', label: 'R1 ran "show policy-map interface"' }],
      solution: { R1: ['show policy-map interface g0/0'] },
      explanation: 'show policy-map interface lists every class with packet counters, drops and the queueing action; show policy-map and show class-map describe the definitions.'
    }
  ];

  return { day: 64, title: 'QoS (MQC)', challenges: CHALLENGES };
});