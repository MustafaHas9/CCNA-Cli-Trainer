// src/content/labs/exam-services.js — Exam CLI labs: DHCP, NTP, device access, layer 2 security, ACLs, NAT.
CT.define('content/labs/exam-services', [], function () {
  'use strict';

  var M24 = '255.255.255.0';
  var M30 = '255.255.255.252';

  function dev(name, model, x, y, caption) { return { name: name, model: 'cisco-' + model, x: x, y: y, caption: caption }; }
  function pc(name, x, y, caption) { return { name: name, model: 'pc', x: x, y: y, caption: caption }; }
  function iface(port, ip, mask) { return ['interface ' + port, 'ip address ' + ip + ' ' + (mask || M24), 'no shutdown']; }
  function host(ip, gw) { return iface('g0/0', ip).concat(['exit', 'ip route 0.0.0.0 0.0.0.0 ' + gw]); }
  function conf(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function ping(from, to, label) { return { rule: 'ping', from: from, to: to, expect: 'success', label: label }; }
  function ran(device, command) { return { rule: 'command.executed', device: device, command: command }; }
  function has(device, line, under, label) { return { rule: 'running.contains', device: device, line: line, under: under, label: label || device + ': ' + line }; }
  function match(device, pattern, label) { return { rule: 'running.matches', device: device, pattern: pattern, label: label }; }
  function flow(from, to, proto, port, expect, label) { return { rule: 'traffic', from: from, to: to, proto: proto, port: port || undefined, expect: expect, label: label }; }

  var labDhcp = {
    id: 'dhcp-ntp', order: 11, group: 'exam', title: 'DHCP server, relay, client and NTP', objectives: ['4.2', '4.6'], level: 2, minutes: 10,
    scenario: 'R1 is the DHCP server and time source. PC1 sits on a LAN behind R2, so R2 must relay. Routing between R1 and R2 already works.',
    start: 'R1', devices: [dev('R1', '2911', 200, 110), dev('R2', '2911', 500, 110), pc('PC1', 800, 110, 'DHCP')],
    links: [['R1 GigabitEthernet0/0', 'R2 GigabitEthernet0/0'], ['R2 GigabitEthernet0/1', 'PC1 GigabitEthernet0/0']],
    zones: [{ x: 250, y: 20, w: 200, h: 44, color: 'blue', label: '10.0.12.0/30' }, { x: 520, y: 20, w: 260, h: 44, color: 'green', label: 'LAN 192.168.2.0/24' }],
    setup: { R1: iface('g0/0', '10.0.12.1', M30).concat(['exit', 'ip route 192.168.2.0 255.255.255.0 10.0.12.2']), R2: iface('g0/0', '10.0.12.2', M30).concat(iface('g0/1', '192.168.2.1')), PC1: ['interface g0/0', 'no shutdown'] },
    tasks: [
      { text: 'On R1, exclude 192.168.2.1-192.168.2.10 and create pool LAN for 192.168.2.0/24 with default router 192.168.2.1 and DNS 8.8.8.8.',
        checks: [match('R1', 'ip dhcp excluded-address 192\\.168\\.2\\.1 192\\.168\\.2\\.10', 'Addresses .1-.10 are excluded'), has('R1', 'network 192.168.2.0 255.255.255.0', 'ip dhcp pool LAN', 'Pool LAN has the network'), has('R1', 'default-router 192.168.2.1', 'ip dhcp pool LAN', 'Pool LAN has the default router'), has('R1', 'dns-server 8.8.8.8', 'ip dhcp pool LAN', 'Pool LAN has the DNS server')] },
      { text: 'Configure R2 to relay the LAN\'s DHCP requests to R1.', checks: [has('R2', 'ip helper-address 10.0.12.1', 'interface GigabitEthernet0/1')], hint: 'The command goes on the interface that hears the broadcasts.' },
      { text: 'Make PC1 request its address by DHCP.\nUse the Command Prompt on PC1.', checks: [has('PC1', 'ip address dhcp', 'interface GigabitEthernet0/0')], hint: 'Then look at "show ip dhcp binding" on R1.' },
      { text: 'Make R1 an NTP server (stratum 3) and point R2 at it.', checks: [has('R1', 'ntp master 3'), has('R2', 'ntp server 10.0.12.1'), { rule: 'ntp.synced', device: 'R2' }] },
      { text: 'Which message does a DHCP client send first?', question: { choices: ['Offer', 'Discover', 'Request', 'Ack'], answer: 1, explain: 'The order is Discover, Offer, Request, Ack.' } }
    ],
    solution: {
      R1: conf(['ip dhcp excluded-address 192.168.2.1 192.168.2.10', 'ip dhcp pool LAN', 'network 192.168.2.0 255.255.255.0', 'default-router 192.168.2.1', 'dns-server 8.8.8.8', 'exit', 'ntp master 3']),
      R2: conf(['interface g0/1', 'ip helper-address 10.0.12.1', 'exit', 'ntp server 10.0.12.1']),
      PC1: ['ipconfig /renew']
    }
  };
  var labAccess = {
    id: 'device-access', order: 12, group: 'exam', title: 'Secure management, SSH and discovery', objectives: ['1.4', '2.3', '4.8', '5.3'], level: 1, minutes: 10,
    scenario: 'Lock down SW1 for remote management at 10.0.0.2/24. R1 (10.0.0.1) is the admin\'s router. Someone also forced the duplex on one side of the uplink.',
    start: 'SW1', devices: [dev('R1', '2911', 250, 100, '10.0.0.1'), dev('SW1', '2960', 620, 100, 'VLAN1 10.0.0.2')],
    links: [['R1 GigabitEthernet0/0', 'SW1 GigabitEthernet0/1']], zones: [],
    setup: { R1: iface('g0/0', '10.0.0.1').concat(['speed 100', 'duplex full']), SW1: ['interface g0/1', 'speed 100', 'duplex half'] },
    tasks: [
      { text: 'Give SW1 an SVI on VLAN 1 with 10.0.0.2/24.', checks: [{ rule: 'interface.ip', device: 'SW1', interface: 'vlan1', ip: '10.0.0.2', mask: M24 }, ping('R1', '10.0.0.2', 'R1 can ping SW1')] },
      { text: 'Set the enable secret to "cisco123", create user admin with secret "ssh123", and encrypt plain-text passwords.',
        checks: [{ rule: 'enable.secret', device: 'SW1', set: true, password: 'cisco123' }, match('SW1', 'username admin .*secret', 'User admin has a secret'), { rule: 'service.passwordEncryption', device: 'SW1', enabled: true }] },
      { text: 'Allow only SSH on VTY lines 0-4 and 5-15 (configure each range), using local accounts. Domain name lab.local, 2048-bit RSA key, SSH version 2.',
        checks: [{ rule: 'ssh.keys', device: 'SW1', minBits: 2048 }, has('SW1', 'ip ssh version 2'), has('SW1', 'transport input ssh', 'line vty 0 4'), has('SW1', 'login local', 'line vty 0 4'), has('SW1', 'transport input ssh', 'line vty 5 15'), has('SW1', 'login local', 'line vty 5 15')] },
      { text: 'Find and fix the duplex mismatch.', checks: [{ rule: 'link.noDuplexMismatch', device: 'SW1', interface: 'g0/1' }], hint: 'Watch for CDP messages on the console, or use "show interfaces g0/1".' },
      { text: 'Use CDP to see what is connected to SW1.', checks: [ran('SW1', 'show cdp neighbors')] },
      { text: 'Save the configuration.', checks: [{ rule: 'startup.saved', device: 'SW1' }] },
      { text: 'Which is the IEEE standard discovery protocol that works across vendors?', question: { choices: ['CDP', 'LLDP', 'VTP', 'DTP'], answer: 1, explain: 'LLDP is IEEE 802.1AB, so it works across vendors. Unlike CDP it is off until you enable it with "lldp run", and you read it with "show lldp neighbors".' } }
    ],
    solution: { SW1: conf(['interface vlan 1', 'ip address 10.0.0.2 255.255.255.0', 'no shutdown', 'interface g0/1', 'duplex full', 'exit', 'enable secret cisco123', 'username admin secret ssh123', 'service password-encryption', 'ip domain-name lab.local', 'crypto key generate rsa modulus 2048', 'ip ssh version 2', 'line vty 0 4', 'transport input ssh', 'login local', 'line vty 5 15', 'transport input ssh', 'login local']).concat(['show cdp neighbors', 'write memory']) }
  };

  var labL2 = {
    id: 'layer2-security', order: 13, group: 'exam', title: 'Port security, DHCP snooping and DAI', objectives: ['5.7'], level: 2, minutes: 10,
    scenario: 'Harden SW1. R1 is the real DHCP server, on the uplink G0/1. Users are on F0/1 and F0/2 in VLAN 1.',
    start: 'SW1', devices: [dev('R1', '2911', 450, 10, '10.0.0.1'), dev('SW1', '2960', 450, 170), pc('PC1', 280, 295, '10.0.0.11'), pc('PC2', 620, 295, '10.0.0.12')],
    links: [['R1 GigabitEthernet0/0', 'SW1 GigabitEthernet0/1'], ['SW1 FastEthernet0/1', 'PC1 GigabitEthernet0/0'], ['SW1 FastEthernet0/2', 'PC2 GigabitEthernet0/0']],
    zones: [{ x: 200, y: 245, w: 500, h: 117, color: 'green', label: 'VLAN 1: 10.0.0.0/24' }],
    setup: { R1: iface('g0/0', '10.0.0.1'), PC1: host('10.0.0.11', '10.0.0.1'), PC2: host('10.0.0.12', '10.0.0.1') },
    tasks: [
      { text: 'On F0/1 and F0/2: access mode, port security with a maximum of 2 MAC addresses, sticky learning, violation mode restrict.',
        checks: ['0/1', '0/2'].reduce(function (a, n) { var under = 'interface FastEthernet' + n; return a.concat(['switchport mode access', 'switchport port-security', 'switchport port-security maximum 2', 'switchport port-security mac-address sticky', 'switchport port-security violation restrict'].map(function (line) { return has('SW1', line, under, 'F' + n + ': ' + line); })); }, []) },
      { text: 'Enable DHCP snooping for VLAN 1 and trust only the uplink.', checks: [has('SW1', 'ip dhcp snooping'), has('SW1', 'ip dhcp snooping vlan 1'), has('SW1', 'ip dhcp snooping trust', 'interface GigabitEthernet0/1')] },
      { text: 'Enable Dynamic ARP Inspection for VLAN 1 and trust the uplink.', checks: [has('SW1', 'ip arp inspection vlan 1'), has('SW1', 'ip arp inspection trust', 'interface GigabitEthernet0/1')] },
      { text: 'Verify port security.', checks: [ran('SW1', 'show port-security')] },
      { text: 'Which violation mode shuts the port down?', question: { choices: ['protect', 'restrict', 'shutdown', 'all of them'], answer: 2, explain: 'Shutdown is the default and err-disables the port. Restrict drops and counts; protect only drops.' } },
      { text: 'What does Dynamic ARP Inspection check ARP packets against?', question: { choices: ['The MAC address table', 'The DHCP snooping binding table', 'The routing table', 'CDP'], answer: 1, explain: 'DAI relies on DHCP snooping bindings (or ARP ACLs for static hosts).' } }
    ],
    solution: { SW1: conf(['interface range f0/1 - 2', 'switchport mode access', 'switchport port-security', 'switchport port-security maximum 2', 'switchport port-security mac-address sticky', 'switchport port-security violation restrict', 'exit', 'ip dhcp snooping', 'ip dhcp snooping vlan 1', 'ip arp inspection vlan 1', 'interface g0/1', 'ip dhcp snooping trust', 'ip arp inspection trust']).concat(['show port-security']) }
  };

  var labAcl = {
    id: 'acl', order: 14, group: 'exam', title: 'Standard and extended ACLs', objectives: ['5.6'], level: 3, minutes: 10,
    scenario: 'Filter traffic to the server 10.3.0.100 behind R2. Routing already works. Use extended ACL 100 on R1 and standard ACL 10 on R2.',
    start: 'R1', devices: [pc('PC1', 130, 60, '10.1.0.10'), pc('PC2', 130, 220, '10.2.0.10'), dev('R1', '2911', 380, 140), dev('R2', '2911', 620, 140), pc('SRV', 860, 140, '10.3.0.100')],
    links: [['R1 GigabitEthernet0/0', 'PC1 GigabitEthernet0/0'], ['R1 GigabitEthernet0/1', 'PC2 GigabitEthernet0/0'], ['R1 GigabitEthernet0/2', 'R2 GigabitEthernet0/0'], ['R2 GigabitEthernet0/1', 'SRV GigabitEthernet0/0']],
    zones: [{ x: 410, y: 40, w: 180, h: 44, color: 'blue', label: '10.0.12.0/30' }],
    setup: {
      R1: iface('g0/0', '10.1.0.1').concat(iface('g0/1', '10.2.0.1'), iface('g0/2', '10.0.12.1', M30), ['exit', 'ip route 10.3.0.0 255.255.255.0 10.0.12.2']),
      R2: iface('g0/0', '10.0.12.2', M30).concat(iface('g0/1', '10.3.0.1'), ['exit', 'ip route 10.1.0.0 255.255.255.0 10.0.12.1', 'ip route 10.2.0.0 255.255.255.0 10.0.12.1']),
      PC1: host('10.1.0.10', '10.1.0.1'), PC2: host('10.2.0.10', '10.2.0.1'), SRV: host('10.3.0.100', '10.3.0.1')
    },
    tasks: [
      { text: 'ACL 100 on R1, inbound on G0/0: PC1\'s LAN may not use HTTP (TCP 80) to the server. Everything else is allowed.',
        checks: [flow('PC1', '10.3.0.100', 'tcp', 80, 'deny', 'PC1 HTTP to the server is blocked'), flow('PC1', '10.3.0.100', 'tcp', 443, 'permit', 'PC1 HTTPS is allowed'), ping('PC1', '10.3.0.100', 'PC1 can still ping the server')], hint: 'Remember the implicit deny at the end. A port after the source address matches the source port; the web server\'s port goes after the destination address.' },
      { text: 'ACL 10 on R2: block the whole 10.2.0.0/24 LAN from reaching the server LAN, placed as close to the destination as possible.',
        checks: [{ rule: 'ping', from: 'PC2', to: '10.3.0.100', expect: 'fail', label: 'PC2 cannot ping the server' }, match('R2', 'ip access-group 10 out', 'ACL 10 is applied outbound'), ping('PC1', '10.3.0.100', 'PC1 can still ping the server')] },
      { text: 'Check the match counters.', checks: [ran('R1', 'show access-lists')] },
      { text: 'Where should a standard ACL normally be placed?', question: { choices: ['Close to the source', 'Close to the destination', 'On the console line', 'On every router'], answer: 1, explain: 'A standard ACL matches only the source, so near the source it would block too much. Extended ACLs go near the source.' } }
    ],
    solution: {
      R1: conf(['access-list 100 deny tcp 10.1.0.0 0.0.0.255 host 10.3.0.100 eq 80', 'access-list 100 permit ip any any', 'interface g0/0', 'ip access-group 100 in']).concat(['show access-lists']),
      R2: conf(['access-list 10 deny 10.2.0.0 0.0.0.255', 'access-list 10 permit any', 'interface g0/1', 'ip access-group 10 out'])
    }
  };

  var labNat = {
    id: 'nat', order: 15, group: 'exam', title: 'Static NAT and PAT', objectives: ['4.1'], level: 3, minutes: 10,
    scenario: 'R1 is the edge router. ISP has no route to 192.168.1.0/24, so inside hosts need translation. You own 203.0.113.0/29 and the ISP routes it to R1.',
    start: 'R1', devices: [pc('PC1', 100, 60, '.10'), pc('SRV', 100, 220, '.100'), dev('SW1', '2960', 330, 140), dev('R1', '2911', 560, 140), dev('ISP', '2911', 790, 140, 'Lo0 8.8.8.8')],
    links: [['SW1 FastEthernet0/1', 'PC1 GigabitEthernet0/0'], ['SW1 FastEthernet0/2', 'SRV GigabitEthernet0/0'], ['R1 GigabitEthernet0/0', 'SW1 GigabitEthernet0/1'], ['R1 GigabitEthernet0/1', 'ISP GigabitEthernet0/0']],
    zones: [{ x: 210, y: 20, w: 240, h: 44, color: 'green', label: 'inside 192.168.1.0/24' }, { x: 560, y: 20, w: 230, h: 44, color: 'orange', label: 'outside 198.51.100.0/30' }],
    setup: {
      PC1: host('192.168.1.10', '192.168.1.1'), SRV: host('192.168.1.100', '192.168.1.1'),
      R1: iface('g0/0', '192.168.1.1').concat(iface('g0/1', '198.51.100.2', M30), ['exit', 'ip route 0.0.0.0 0.0.0.0 198.51.100.1']),
      ISP: iface('g0/0', '198.51.100.1', M30).concat(['interface loopback 0', 'ip address 8.8.8.8 255.255.255.255', 'exit', 'ip route 203.0.113.0 255.255.255.248 198.51.100.2'])
    },
    tasks: [
      { text: 'Mark R1 G0/0 as inside and G0/1 as outside.', checks: [has('R1', 'ip nat inside', 'interface GigabitEthernet0/0'), has('R1', 'ip nat outside', 'interface GigabitEthernet0/1')] },
      { text: 'Publish SRV as 203.0.113.5 with a static translation.', checks: [has('R1', 'ip nat inside source static 192.168.1.100 203.0.113.5'), ping('ISP', '203.0.113.5', 'ISP can ping 203.0.113.5')] },
      { text: 'Let the rest of the LAN out with PAT: ACL 1 for 192.168.1.0/24, pool PUBLIC 203.0.113.1-203.0.113.2, overloaded.',
        checks: [match('R1', 'ip nat pool PUBLIC 203\\.0\\.113\\.1 203\\.0\\.113\\.2 ', 'Pool PUBLIC exists'), has('R1', 'ip nat inside source list 1 pool PUBLIC overload'), ping('PC1', '8.8.8.8', 'PC1 can ping 8.8.8.8')] },
      { text: 'Ping 8.8.8.8 from PC1, then view the translation table on R1.', checks: [ran('R1', 'show ip nat translations')] },
      { text: 'In NAT terms, what is 192.168.1.10?', question: { choices: ['Inside local', 'Inside global', 'Outside local', 'Outside global'], answer: 0, explain: 'Inside local is the private address of an inside host; inside global is what it becomes outside.' } }
    ],
    solution: {
      R1: conf(['interface g0/0', 'ip nat inside', 'interface g0/1', 'ip nat outside', 'exit', 'ip nat inside source static 192.168.1.100 203.0.113.5', 'access-list 1 permit 192.168.1.0 0.0.0.255', 'ip nat pool PUBLIC 203.0.113.1 203.0.113.2 netmask 255.255.255.248', 'ip nat inside source list 1 pool PUBLIC overload']).concat(['show ip nat translations'])
    }
  };

  return [labDhcp, labAccess, labL2, labAcl, labNat];
});
