// src/content/days/day67.js - Day 67 pack: security fundamentals quizzes (threats, attacks, VPNs, Layer 2 security, wireless security). [P4-29]
CT.define('content/days/day67', [], function () {
  'use strict';

  function q(slug, title, difficulty, tags, blueprint, question, choices, answer, explanation, hint) {
    // rotate the choices by a fixed amount per question so the right answer is not always in the same place
    var shift = (slug.length + title.length) % choices.length;
    choices = choices.slice(shift).concat(choices.slice(0, shift));
    answer = (answer - shift + choices.length) % choices.length;
    return {
      id: 'd67-qiz-' + slug, version: 1, type: 'quiz', day: 67, title: title, difficulty: difficulty, tags: ['quiz'].concat(tags), blueprint: [blueprint],
      lab: { preset: 'r1-only' }, task: question, choices: choices, answer: answer, hints: [hint], explanation: explanation,
      checks: [{ rule: 'quiz.answer', choice: answer }]
    };
  }

  var CHALLENGES = [
    q('cia', 'The CIA triad', 1, ['concepts'], 'v1.1:5.1', 'Which three goals make up the CIA triad?',
      ['Cryptography, Integrity, Authentication', 'Confidentiality, Integrity, Availability', 'Control, Identity, Access', 'Confidentiality, Identification, Authorization'], 1,
      'Confidentiality keeps data private, integrity keeps it unaltered and availability keeps it reachable.', 'Privacy, accuracy, uptime.'),
    q('threat-vuln', 'Threat, vulnerability, exploit', 2, ['concepts'], 'v1.1:5.1', 'A weakness in software that could be used by an attacker is called a:',
      ['Threat', 'Vulnerability', 'Exploit', 'Countermeasure'], 1,
      'A vulnerability is the weakness, a threat is the potential danger, an exploit is the code or technique that uses the weakness, and risk is the likelihood and impact.', 'The weakness itself.'),
    q('exploit', 'What is an exploit?', 2, ['concepts'], 'v1.1:5.1', 'What is an exploit?',
      ['A backup of a system', 'A tool or technique that takes advantage of a vulnerability', 'A firewall rule', 'A security policy'], 1, 'An exploit is the means of taking advantage of a vulnerability.', 'It acts on a weakness.'),
    q('defense-depth', 'Defense in depth', 2, ['concepts'], 'v1.1:5.1', 'What does a defense-in-depth strategy mean?',
      ['One very strong firewall at the edge', 'Several layers of independent controls', 'Hiding the network from users', 'Encrypting only passwords'], 1, 'Layered controls (physical, network, host, application, user training) mean one failure does not expose everything.', 'More than one layer.'),
    q('malware-worm', 'Worm', 2, ['malware'], 'v1.1:5.1', 'Which malware spreads by itself across the network without a host file or user action?',
      ['Virus', 'Worm', 'Trojan horse', 'Spyware'], 1, 'A worm replicates on its own over the network. A virus needs a host program, and a trojan pretends to be legitimate software.', 'It propagates by itself.'),
    q('malware-trojan', 'Trojan horse', 1, ['malware'], 'v1.1:5.1', 'A program that looks like a useful utility but also opens a back door is a:',
      ['Worm', 'Trojan horse', 'Rootkit', 'Denial of service'], 1, 'A trojan hides malicious functions in an apparently legitimate application.', 'Named after the story.'),
    q('ransomware', 'Ransomware', 1, ['malware'], 'v1.1:5.1', 'What does ransomware do?',
      ['Records keystrokes silently', 'Encrypts files and demands payment for the key', 'Floods a server with requests', 'Redirects DNS'], 1, 'Ransomware encrypts data (an availability and confidentiality attack) and demands a ransom.', 'Pay to get the data back.'),
    q('phishing', 'Phishing', 1, ['social'], 'v1.1:5.1', 'An e-mail that pretends to be from the bank and asks a user to log in on a fake site is:',
      ['Pharming', 'Phishing', 'A DoS attack', 'A brute-force attack'], 1, 'Phishing is social engineering by message. Spear phishing targets a specific person and whaling targets executives; vishing uses voice calls.', 'Fishing for credentials.'),
    q('spear', 'Spear phishing', 2, ['social'], 'v1.1:5.1', 'Which term describes a phishing attack aimed at one specific individual using personal details?',
      ['Smishing', 'Spear phishing', 'Tailgating', 'Pharming'], 1, 'Spear phishing is targeted; smishing uses SMS; tailgating is following someone through a door.', 'A spear is aimed.'),
    q('dos', 'DoS versus DDoS', 1, ['attacks'], 'v1.1:5.1', 'What makes a DDoS attack different from a DoS attack?',
      ['It steals data', 'It uses many compromised hosts at once', 'It only affects wireless', 'It uses encryption'], 1, 'A distributed denial of service comes from many sources (a botnet), making it hard to block by source address.', 'The first D.'),
    q('mitm', 'Man-in-the-middle', 2, ['attacks'], 'v1.1:5.1', 'An attacker secretly relays and possibly alters traffic between two hosts. This is a:',
      ['Reconnaissance attack', 'Man-in-the-middle attack', 'Brute-force attack', 'Buffer overflow'], 1, 'ARP spoofing and rogue access points are common ways to become the man in the middle.', 'In between.'),
    q('recon', 'Reconnaissance', 2, ['attacks'], 'v1.1:5.1', 'Running a ping sweep and a port scan against a network is which type of activity?',
      ['Access attack', 'Reconnaissance', 'Denial of service', 'Social engineering'], 1, 'Reconnaissance gathers information about targets (live hosts, open ports) before an attack.', 'Information gathering.'),
    q('brute', 'Brute force', 2, ['attacks'], 'v1.1:5.1', 'Trying every possible password combination until one works is called:',
      ['Dictionary attack', 'Brute-force attack', 'Replay attack', 'Smurf attack'], 1, 'A dictionary attack tries likely words; brute force tries all combinations. Long passwords and lockout limits defend against both.', 'Everything is tried.'),
    q('mfa', 'Multi-factor authentication', 1, ['aaa'], 'v1.1:5.4', 'Which pair is an example of multi-factor authentication?',
      ['Password and PIN', 'Password and a one-time code from a phone app', 'Two passwords', 'Username and password'], 1, 'MFA combines different factor types: something you know, have or are. A password and a PIN are both knowledge factors.', 'Different kinds of factors.'),
    q('aaa', 'AAA', 1, ['aaa'], 'v1.1:5.4', 'In AAA, which function records what a user did on a device?',
      ['Authentication', 'Authorization', 'Accounting', 'Administration'], 2, 'Authentication proves who you are, authorization decides what you can do and accounting logs what you did.', 'The last A.'),
    q('radius-tacacs', 'RADIUS or TACACS+', 3, ['aaa'], 'v1.1:5.4', 'Which statement correctly compares TACACS+ with RADIUS?',
      ['TACACS+ uses UDP and encrypts only the password', 'TACACS+ uses TCP port 49 and encrypts the whole payload', 'RADIUS separates authorization from authentication', 'They are identical'], 1,
      'TACACS+ (Cisco) runs over TCP 49, encrypts the full body and separates the three AAA functions. RADIUS uses UDP (1812/1813) and encrypts only the password.', 'One of them uses TCP.'),
    q('password-policy', 'Strong passwords', 1, ['aaa'], 'v1.1:5.3', 'Which is the best password policy element?',
      ['Short passwords that change daily', 'Long passphrases combined with MFA and a password manager', 'Writing passwords on a sticky note', 'Using the same password everywhere'], 1, 'Length matters more than complexity rules; unique passwords, a manager and MFA reduce risk.', 'Length and uniqueness.'),
    q('vpn-site', 'Site-to-site VPN', 2, ['vpn'], 'v1.1:5.5', 'Which VPN type connects two branch networks through routers or firewalls so the users do not run VPN software?',
      ['Remote-access VPN', 'Site-to-site VPN', 'Clientless SSL VPN', 'GRE only'], 1, 'Site-to-site VPNs (usually IPsec) are configured on gateways. Remote-access VPNs need a client or browser.', 'Gateway to gateway.'),
    q('vpn-ipsec', 'IPsec ESP', 3, ['vpn'], 'v1.1:5.5', 'Which IPsec protocol provides confidentiality (encryption)?',
      ['AH', 'ESP', 'IKE only', 'GRE'], 1, 'ESP provides encryption plus integrity and authentication. AH provides integrity and authentication but no encryption.', 'Encapsulating Security Payload.'),
    q('vpn-ssl', 'Remote access', 2, ['vpn'], 'v1.1:5.5', 'Which technology gives a teleworker access to internal web applications through a browser, using TLS?',
      ['Site-to-site IPsec', 'Clientless SSL VPN', 'HSRP', 'VTP'], 1, 'A clientless SSL/TLS VPN needs only a browser; AnyConnect is the full-tunnel client.', 'No client software.'),
    q('l2-mac-flood', 'MAC flooding', 2, ['layer2'], 'v1.1:5.7', 'Which switch feature limits the number of MAC addresses on a port to stop MAC table overflow attacks?',
      ['DHCP snooping', 'Port security', 'Dynamic ARP inspection', 'BPDU guard'], 1, 'Port security (switchport port-security maximum) limits learned MACs and defines the violation action.', 'It is a "security" feature on the port.'),
    q('l2-dhcp-spoof', 'Rogue DHCP server', 2, ['layer2'], 'v1.1:5.7', 'Which feature blocks DHCP offers coming from untrusted ports?',
      ['Port security', 'DHCP snooping', 'BPDU guard', 'Storm control'], 1, 'DHCP snooping marks ports trusted or untrusted and builds the binding table used by Dynamic ARP Inspection.', 'It watches DHCP.'),
    q('l2-dai', 'ARP spoofing defence', 3, ['layer2'], 'v1.1:5.7', 'Which feature validates ARP packets against the DHCP snooping binding table?',
      ['Port security', 'Dynamic ARP Inspection', 'Root guard', 'DTP'], 1, 'DAI drops ARP replies whose IP-to-MAC mapping does not match the snooping bindings, stopping ARP poisoning.', 'It inspects ARP.'),
    q('l2-hop', 'VLAN hopping', 3, ['layer2'], 'v1.1:5.7', 'Which action helps prevent VLAN hopping attacks?',
      ['Leave DTP on auto on all ports', 'Disable DTP, set unused ports to access in an unused VLAN, and avoid VLAN 1 as the native VLAN', 'Enable CDP everywhere', 'Use VTP transparent only'], 1,
      'Switch spoofing and double tagging are stopped by making ports static access or trunk (switchport nonegotiate), changing the native VLAN and shutting unused ports.', 'Turn off negotiation.'),
    q('l2-bpdu', 'BPDU guard', 2, ['layer2'], 'v1.1:5.7', 'What does BPDU guard do on a PortFast port?',
      ['It blocks the port forever', 'It puts the port in err-disabled state if a BPDU arrives', 'It lowers the bridge priority', 'It enables VTP pruning'], 1, 'BPDU guard protects the topology from rogue switches on edge ports by err-disabling the port.', 'A switch should not be on an edge port.'),
    q('fw-stateful', 'Stateful firewall', 2, ['firewall'], 'v1.1:5.1', 'What does a stateful firewall track?',
      ['Only the destination port', 'The state of connections so return traffic is allowed automatically', 'The MAC address table', 'DNS names'], 1, 'Stateful inspection keeps a connection table, so replies to inside-initiated sessions are permitted without a separate rule.', 'Return traffic.'),
    q('ips', 'IPS versus IDS', 2, ['firewall'], 'v1.1:5.1', 'What is the difference between an IPS and an IDS?',
      ['An IPS sits inline and can block traffic; an IDS only detects and alerts', 'An IDS sits inline and blocks', 'There is no difference', 'An IPS is only for wireless'], 0, 'Intrusion prevention systems work inline and can drop malicious packets; intrusion detection systems monitor a copy of traffic and alert.', 'P means prevention.'),
    q('ngfw', 'Next-generation firewall', 3, ['firewall'], 'v1.1:5.1', 'What does a next-generation firewall add over a traditional stateful firewall?',
      ['Application awareness, integrated IPS and URL filtering', 'Layer 1 repeating', 'VLAN trunking', 'Spanning tree'], 0, 'NGFWs inspect applications and users and include IPS, malware protection and URL filtering.', 'Layer 7 awareness.'),
    q('zero-trust', 'Zero trust', 3, ['concepts'], 'v1.1:5.1', 'Which statement describes the zero trust model?',
      ['Trust everything inside the perimeter', 'Never trust, always verify every user and device', 'Disable authentication on internal servers', 'Use only a single firewall'], 1, 'Zero trust assumes the network is hostile: identity, device posture and least privilege are checked for every request.', 'Verify always.'),
    q('wpa3', 'WPA3-Personal', 3, ['wireless'], 'v1.1:5.9', 'Which feature does WPA3-Personal use instead of the WPA2 pre-shared key exchange?',
      ['TKIP', 'SAE (Simultaneous Authentication of Equals)', 'WEP', 'MAC filtering'], 1, 'WPA3-Personal replaces the PSK handshake with SAE, which resists offline dictionary attacks; WPA3-Enterprise uses 802.1X.', 'Dragonfly handshake.'),
    q('wpa-enterprise', 'WPA2-Enterprise', 3, ['wireless'], 'v1.1:5.9', 'Which authentication framework does WPA2-Enterprise use with a RADIUS server?',
      ['802.1X with EAP', 'PSK', 'Open authentication', 'WPS'], 0, 'Enterprise mode authenticates each user with 802.1X/EAP against RADIUS rather than a shared key.', 'Port-based network access control.'),
    q('syslog-levels', 'Syslog severity', 2, ['management'], 'v1.1:4.5', 'Which syslog severity level is 3?',
      ['Warning', 'Errors', 'Critical', 'Notifications'], 1, '0 emergencies, 1 alerts, 2 critical, 3 errors, 4 warnings, 5 notifications, 6 informational, 7 debugging.', 'Remember: Every Awesome Cisco Engineer Will Need Icecream Daily.'),
    q('snmp-v3', 'SNMPv3', 3, ['management'], 'v1.1:4.5', 'Which SNMP version provides authentication and encryption?',
      ['SNMPv1', 'SNMPv2c', 'SNMPv3', 'None of them'], 2, 'SNMPv1 and v2c send community strings in clear text; SNMPv3 adds users, authentication (authNoPriv) and encryption (authPriv).', 'The newest.'),
    q('ssh-telnet', 'SSH over Telnet', 1, ['management'], 'v1.1:5.3', 'Why should SSH be used instead of Telnet for remote device management?',
      ['SSH is faster', 'SSH encrypts the session including the password', 'Telnet needs a license', 'SSH uses UDP'], 1, 'Telnet sends everything in clear text on TCP 23; SSH (TCP 22) encrypts it.', 'Clear text.')
  ];

  return { day: 67, title: 'Security fundamentals quizzes', challenges: CHALLENGES };
});