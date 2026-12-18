// src/content/days/day69.js - Day 69 pack: wireless fundamentals, WLC and AP architectures (quizzes) plus the switch-side configuration. [P4-32]
CT.define('content/days/day69', [], function () {
  'use strict';

  function q(slug, title, difficulty, tags, blueprint, question, choices, answer, explanation, hint) {
    // rotate the choices by a fixed amount per question so the right answer is not always in the same place
    var shift = (slug.length + title.length) % choices.length;
    choices = choices.slice(shift).concat(choices.slice(0, shift));
    answer = (answer - shift + choices.length) % choices.length;
    return {
      id: 'd69-qiz-' + slug, version: 1, type: 'quiz', day: 69, title: title, difficulty: difficulty, tags: ['quiz', 'wireless'].concat(tags), blueprint: [blueprint],
      lab: { preset: 'r1-only' }, task: question, choices: choices, answer: answer, hints: [hint], explanation: explanation,
      checks: [{ rule: 'quiz.answer', choice: answer }]
    };
  }

  function lab(sw) { return { preset: 'sw1-only', devices: { SW1: { config: ['hostname SW1', 'vlan 10', 'vlan 20', 'vlan 100'].concat(sw || []) } }, start: { device: 'SW1', mode: 'priv-exec' } }; }
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function has(line, under) { var c = { rule: 'running.contains', device: 'SW1', line: line }; if (under) c.under = under; return c; }

  var QUIZ = [
    q('bands', 'Which band reaches further?', 1, ['rf'], 'v1.1:2.5', 'Which statement about the 2.4 GHz and 5 GHz bands is true?',
      ['5 GHz has better range through walls', '2.4 GHz travels further but is more crowded', '2.4 GHz has more non-overlapping channels', 'They have identical range'], 1,
      'Lower frequencies lose less energy over distance and obstacles, so 2.4 GHz covers more area, but it has only three non-overlapping channels and many interferers. 5 GHz has more channels and less interference.', 'Lower frequency, longer reach.'),
    q('standards-ac', '802.11ac', 2, ['standards'], 'v1.1:2.5', 'Which band does 802.11ac (Wi-Fi 5) operate in?',
      ['2.4 GHz only', '5 GHz only', 'Both 2.4 and 5 GHz', '6 GHz only'], 1, '802.11ac is 5 GHz only. 802.11n (Wi-Fi 4) uses 2.4 and 5, 802.11ax (Wi-Fi 6) uses 2.4 and 5 (6 GHz with Wi-Fi 6E).', 'Also called Wi-Fi 5.'),
    q('standards-ax', 'Wi-Fi 6', 3, ['standards'], 'v1.1:2.5', 'Which technology does 802.11ax (Wi-Fi 6) add to improve efficiency with many clients?',
      ['OFDMA', 'CSMA/CD', 'DSSS only', 'TKIP'], 0, 'OFDMA splits a channel into resource units so several clients are served in one transmission, together with uplink and downlink MU-MIMO and BSS colouring.', 'Orthogonal frequency-division multiple access.'),
    q('bssid', 'SSID versus BSSID', 2, ['basics'], 'v1.1:2.5', 'What is the BSSID?',
      ['The human-readable network name', 'The MAC address of the access point radio', 'The channel number', 'The WLAN VLAN'], 1, 'The SSID is the name; the BSSID is the layer 2 identifier (radio MAC) of one AP serving that SSID. An ESS links several BSSs with the same SSID.', 'A MAC address.'),
    q('ess', 'Extended service set', 2, ['basics'], 'v1.1:2.5', 'Several APs with the same SSID connected by a distribution system allow roaming. What is this called?',
      ['IBSS', 'BSS', 'ESS', 'WDS'], 2, 'A BSS is one AP and its clients; an ESS is multiple BSSs joined by the wired network; an IBSS is an ad-hoc network without AP.', 'Extended.'),
    q('capwap-ports', 'CAPWAP ports', 3, ['capwap'], 'v1.1:2.6', 'Which UDP ports does CAPWAP use between a lightweight AP and the WLC?',
      ['5246 (control) and 5247 (data)', '161 and 162', '67 and 68', '1812 and 1813'], 0, 'CAPWAP control messages use UDP 5246 and encapsulated client data uses UDP 5247.', 'Two consecutive numbers starting 524x.'),
    q('split-mac', 'Split-MAC', 3, ['capwap'], 'v1.1:2.6', 'In a split-MAC architecture, which task does the lightweight AP handle?',
      ['Client authentication policy and RRM decisions', 'Real-time functions such as beacons, probe responses and frame encryption', 'Roaming policy between WLCs', 'Security policy management'], 1,
      'The AP does the real-time 802.11 work; the WLC does management functions: authentication, association policy, RF management (RRM), roaming and QoS policy.', 'Time-critical MAC functions.'),
    q('autonomous', 'Autonomous AP', 2, ['architecture'], 'v1.1:2.6', 'What is an autonomous access point?',
      ['An AP that needs a WLC', 'A self-contained AP with its own configuration, managed individually', 'An AP that only works in monitor mode', 'A cloud-managed AP'], 1, 'Autonomous APs run the whole 802.11 stack and are configured one by one (or via a management system). Lightweight APs join a WLC with CAPWAP.', 'No controller needed.'),
    q('cloud-ap', 'Cloud-based AP', 2, ['architecture'], 'v1.1:2.6', 'Which architecture manages APs from a controller hosted by the vendor in the cloud (for example Cisco Meraki)?',
      ['Autonomous', 'Cloud-based', 'Mesh', 'Ad hoc'], 1, 'Cloud-based APs are lightweight APs managed through a cloud dashboard, while the data still flows locally.', 'Meraki.'),
    q('ap-local', 'Local mode', 2, ['ap-modes'], 'v1.1:2.6', 'Which AP mode is the default for a lightweight AP, serving clients and tunnelling traffic to the WLC?',
      ['Monitor', 'Local', 'Sniffer', 'Bridge'], 1, 'Local mode serves clients on its channel and also scans other channels for RRM, with a CAPWAP tunnel to the WLC.', 'The default.'),
    q('ap-flex', 'FlexConnect', 3, ['ap-modes'], 'v1.1:2.6', 'Which AP mode keeps switching client traffic locally at a branch when the WAN link to the WLC is down?',
      ['Local', 'FlexConnect', 'Monitor', 'Rogue detector'], 1, 'FlexConnect lets a branch AP switch traffic locally and authenticate clients without the controller. Its switch port must be a trunk when several VLANs are used.', 'Branch offices.'),
    q('ap-monitor', 'Monitor mode', 3, ['ap-modes'], 'v1.1:2.6', 'Which AP mode does not serve clients and is dedicated to scanning for rogue APs and attacks?',
      ['Local', 'Monitor', 'Bridge', 'FlexConnect'], 1, 'Monitor mode is a dedicated listening mode for IDS and location services. Sniffer mode forwards captured packets to an analyzer.', 'It only listens.'),
    q('ap-port', 'Switch port for a local-mode AP', 2, ['switching'], 'v1.1:2.6', 'How is the switch port of a lightweight AP in local mode usually configured?',
      ['Trunk with all VLANs', 'Access port in the AP management VLAN', 'EtherChannel', 'Routed port with OSPF'], 1,
      'The AP tunnels client traffic to the WLC over CAPWAP, so one VLAN (its management VLAN) is enough: an access port. FlexConnect with local switching needs a trunk.', 'One VLAN only.'),
    q('wlc-trunk', 'Switch port for a WLC', 2, ['switching'], 'v1.1:2.6', 'How should the switch port that connects to a WLC distribution system port be configured when WLANs map to several VLANs?',
      ['Access port', 'Trunk port with the needed VLANs allowed', 'Shutdown', 'Port security with maximum 1'], 1, 'The WLC carries every WLAN VLAN over a trunk (802.1Q) on its distribution system ports.', 'Several VLANs.'),
    q('wlc-lag', 'WLC link aggregation', 3, ['switching'], 'v1.1:2.6', 'The distribution system ports of a Cisco WLC are bundled with LAG. Which EtherChannel mode must the connected switch ports use?',
      ['active (LACP)', 'desirable (PAgP)', 'on (static)', 'passive'], 2, 'WLC LAG does not negotiate with LACP or PAgP, so the switch must use "channel-group mode on".', 'No negotiation protocol.'),
    q('wlc-service', 'Service port', 3, ['wlc'], 'v1.1:2.7', 'What is the WLC service port used for?',
      ['Carrying client traffic', 'Out-of-band management and recovery, connected to an access port', 'AP uplinks', 'Redundancy heartbeat only'], 1, 'The service port (SP) is for out-of-band management, system recovery and boot; it must connect to an access port, not a trunk. Client traffic uses distribution system ports.', 'Out-of-band.'),
    q('wlc-dynamic', 'Dynamic interface', 3, ['wlc'], 'v1.1:2.7', 'On a WLC, what does a dynamic interface do?',
      ['It provides the console', 'It maps a WLAN to a VLAN for client traffic', 'It replaces the management interface', 'It is the OOB port'], 1, 'A dynamic interface carries client traffic of a WLAN and is bound to a VLAN and IP subnet; the management interface handles AP and admin traffic.', 'WLAN to VLAN.'),
    q('wlc-qos', 'QoS profiles', 3, ['wlc'], 'v1.1:2.7', 'Which WLC QoS profile is intended for voice traffic?',
      ['Bronze', 'Silver', 'Gold', 'Platinum'], 3, 'Platinum = voice, Gold = video, Silver = best effort (default), Bronze = background.', 'The top one.'),
    q('wlc-security', 'WLAN security', 3, ['wlc'], 'v1.1:2.7', 'Which WLAN Layer 2 security option authenticates users individually against a RADIUS server?',
      ['WPA2-Personal (PSK)', 'WPA2-Enterprise (802.1X)', 'Open', 'WEP'], 1, 'Enterprise mode uses 802.1X/EAP with RADIUS. Personal mode uses one shared passphrase.', 'RADIUS.'),
    q('antenna', 'Directional antenna', 2, ['rf'], 'v1.1:2.5', 'Which antenna type focuses energy in one direction and offers the highest gain for point-to-point links?',
      ['Omnidirectional', 'Parabolic dish or Yagi', 'Dipole', 'Isotropic'], 1, 'Directional antennas (patch, Yagi, parabolic dish) concentrate the signal; an omnidirectional antenna covers 360 degrees with lower gain.', 'Point-to-point.'),
    q('eirp', 'EIRP', 3, ['rf'], 'v1.1:2.5', 'How is EIRP calculated?',
      ['Antenna gain minus transmit power', 'Transmit power minus cable loss plus antenna gain', 'Receive sensitivity plus noise', 'Transmit power divided by distance'], 1, 'EIRP (dBm) = Tx power - cable loss + antenna gain (dBi): the power an ideal isotropic radiator would need to match the signal.', 'Add gain, subtract loss.'),
    q('snr', 'Signal-to-noise ratio', 2, ['rf'], 'v1.1:2.5', 'A client sees RSSI -70 dBm and a noise floor of -95 dBm. What is the SNR?',
      ['25 dB', '-165 dB', '70 dB', '95 dB'], 0, 'SNR = signal - noise = -70 - (-95) = 25 dB.', 'Subtract the noise floor.'),
    q('roaming', 'Layer 2 roaming', 3, ['roaming'], 'v1.1:2.6', 'A client roams between two APs of the same WLC in the same VLAN. What type of roam is this?',
      ['Inter-controller layer 3', 'Intra-controller roam', 'Inter-SSID roam', 'Mobility anchor'], 1, 'Roaming between APs joined to the same controller is an intra-controller roam; between controllers it is inter-controller (layer 2 or 3).', 'Same controller.'),
    q('channels5', 'Channel width', 2, ['rf'], 'v1.1:2.5', 'Which statement about wider channels (40, 80 or 160 MHz) is true?',
      ['They increase throughput but reduce the number of non-overlapping channels', 'They increase range', 'They need 2.4 GHz', 'They reduce interference'], 0, 'Bonding channels gives more bandwidth per client but uses more spectrum, so fewer separate channels and more co-channel interference in dense deployments.', 'Capacity versus reuse.'),
    q('wlc-virtual', 'Virtual interface', 3, ['wlc'], 'v1.1:2.7', 'What is the WLC virtual interface used for?',
      ['AP uplink', 'DHCP relay and mobility group communication with a fixed dummy IP address', 'Console access', 'Link aggregation'], 1, 'The virtual interface (for example 192.0.2.1) is shared by controllers in a mobility group for client roaming and used for DHCP relay and web auth redirects.', 'It has a dummy address.')
  ];

  var CLI = [
    {
      id: 'd69-cfg-wlc-trunk', version: 1, type: 'config', day: 69, title: 'Trunk to the WLC', difficulty: 2,
      tags: ['wireless', 'trunk', 'switching'], blueprint: ['v1.1:2.6'],
      lab: lab(),
      task: 'WLAN VLANs are 10 and 20, the management VLAN is 100. On SW1 make GigabitEthernet0/1 (WLC distribution port) a static trunk that allows only VLANs 10, 20 and 100, with native VLAN 100.',
      hints: ['switchport mode trunk, then switchport trunk allowed vlan 10,20,100.', 'switchport trunk native vlan 100.'],
      checks: [has(' switchport mode trunk', 'interface GigabitEthernet0/1'), has(' switchport trunk allowed vlan 10,20,100', 'interface GigabitEthernet0/1'), has(' switchport trunk native vlan 100', 'interface GigabitEthernet0/1')],
      solution: { SW1: config(['interface g0/1', 'switchport mode trunk', 'switchport trunk allowed vlan 10,20,100', 'switchport trunk native vlan 100']) },
      explanation: 'The WLC distribution port carries every WLAN VLAN as an 802.1Q trunk; limiting the allowed list keeps other VLANs away from the controller.'
    },
    {
      id: 'd69-cfg-ap-port', version: 1, type: 'config', day: 69, title: 'Access port for a lightweight AP', difficulty: 1,
      tags: ['wireless', 'access-port', 'switching'], blueprint: ['v1.1:2.6'],
      lab: lab(),
      task: 'A local-mode lightweight AP is connected to FastEthernet0/5. Configure the port as an access port in VLAN 100 with PortFast so the AP reaches the WLC quickly.',
      hints: ['switchport mode access, switchport access vlan 100, spanning-tree portfast.'],
      checks: [has(' switchport mode access', 'interface FastEthernet0/5'), has(' switchport access vlan 100', 'interface FastEthernet0/5'), has(' spanning-tree portfast', 'interface FastEthernet0/5')],
      solution: { SW1: config(['interface f0/5', 'switchport mode access', 'switchport access vlan 100', 'spanning-tree portfast']) },
      explanation: 'A local-mode AP tunnels all client traffic to the WLC over CAPWAP, so a single access VLAN is enough; PortFast skips the STP listening and learning delay.'
    },
    {
      id: 'd69-cfg-wlc-lag', version: 1, type: 'config', day: 69, title: 'Static channel for the WLC LAG', difficulty: 3,
      tags: ['wireless', 'etherchannel', 'switching'], blueprint: ['v1.1:2.6'],
      lab: lab(['interface range g0/1 - 2', 'switchport mode trunk']),
      task: 'The WLC bundles its two distribution ports with LAG. On SW1 put GigabitEthernet0/1 and 0/2 into channel-group 1 so the bundle comes up.',
      hints: ['A WLC LAG uses no negotiation protocol.', 'channel-group 1 mode on.'],
      checks: [has(' channel-group 1 mode on', 'interface GigabitEthernet0/1'), has(' channel-group 1 mode on', 'interface GigabitEthernet0/2')],
      solution: { SW1: config(['interface range g0/1 - 2', 'channel-group 1 mode on']) },
      explanation: 'LACP and PAgP are not supported by the WLC LAG; the switch must use the unconditional "on" mode.'
    }
  ];

  return { day: 69, title: 'Wireless and WLC', challenges: QUIZ.concat(CLI) };
});