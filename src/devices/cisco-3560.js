// src/devices/cisco-3560.js — Catalyst 3560-24PS multilayer switch device profile (data only): a 2960 that can route. [P4-19]
CT.define('devices/cisco-3560', [], function () {
  'use strict';

  var profile = {
    model: 'cisco-3560',
    l3: true, // can route: ip routing, SVIs and routed ports
    kinds: ['switch', 'router'], // offers the commands of both device kinds
    kind: 'switch',
    shell: 'ios',
    displayName: '3560',
    defaultHostname: 'Switch',
    macSeed: '0050.0f1a',
    baseMac: '0050.0f1a.4c00',
    baseMacColon: '00:50:0F:1A:4C:00',
    serial: 'FOC1117Z3Q2',

    cdp: { platform: '3560', capability: 'R S I', platformDetail: 'cisco WS-C3560-24PS' },
    lldp: { capabilities: ['B', 'R'] },

    interfaceTypes: [
      {
        type: 'FastEthernet',
        short: 'Fa',
        cdpShort: 'Fas',
        help: 'FastEthernet IEEE 802.3',
        slots: [{ slot: 0, ports: [1, 24] }],
        speeds: [10, 100],
        kind: 'l2',
        mediaType: 'RJ45',
        defaultShutdown: false
      },
      {
        type: 'GigabitEthernet',
        short: 'Gi',
        cdpShort: 'Gig',
        help: 'GigabitEthernet IEEE 802.3z',
        slots: [{ slot: 0, ports: [1, 2] }],
        speeds: [10, 100, 1000],
        kind: 'l2',
        mediaType: 'RJ45',
        defaultShutdown: false
      },
      {
        type: 'Port-channel',
        short: 'Po',
        cdpShort: 'Po',
        help: 'Ethernet Channel of interfaces',
        virtual: true,
        range: [1, 6],
        fixed: [],
        kind: 'pchan',
        defaultShutdown: false
      },
      {
        type: 'Vlan',
        short: 'Vl',
        cdpShort: 'Vl',
        help: 'Catalyst Vlans',
        virtual: true,
        range: [1, 4094],
        fixed: ['Vlan1'],
        kind: 'svi',
        defaultShutdown: true
      }
    ],

    lineBlocks: ['con 0', 'vty 0 4', 'vty 5 15'],
    lineDefaults: { 'vty 0 4': { login: true }, 'vty 5 15': { login: true } },

    defaults: { routedPortShutdown: false, renderSpeedDuplexAuto: false },

    // Copied from docs/IOS-BEHAVIOR.md §13.2. Switch L2 ports render only non-default lines.
    runningTemplate: [
      '!',
      'version 15.0',
      '{{service}}',
      '!',
      '{{hostname}}',
      '{{cdp}}',
      '!',
      '{{enable}}',
      '!', '!', '!',
      '{{dhcp}}',
      '{{ip-routing}}',
      '{{ip-global}}',
      '{{users}}',
      '{{ipv6-cef}}',
      '{{snooping}}',
      '!',
      '{{lldp}}',
      '{{stp}}',
      '{{errdisable}}',
      '!',
      '{{track}}',
      '{{qos}}',
      '{{interfaces}}',
      '{{ospf}}',
      'ip classless',
      '{{ip-routes}}',
      '{{ip-post}}',
      '{{ipv6-routes}}',
      '{{ospfv3}}',
      '!',
      '{{acls}}',
      '!', '!', '!',
      '{{mgmt}}',
      '{{banner}}',
      '{{lines}}',
      '{{ntp}}',
      '!', '!', '!', '!',
      'end'
    ],

    // Copied from docs/IOS-BEHAVIOR.md §14.2. {{hostname}}, {{uptime}} and {{baseMacColon}} are filled at runtime.
    showVersion: [
      'Cisco IOS Software, C3560 Software (C3560-IPSERVICESK9-M), Version 15.0(2)SE4, RELEASE SOFTWARE (fc1)',
      'Technical Support: http://www.cisco.com/techsupport',
      'Copyright (c) 1986-2013 by Cisco Systems, Inc.',
      'Compiled Wed 26-Jun-13 02:49 by mnguyen',
      '',
      'ROM: Bootstrap program is C3560 boot loader',
      'BOOTLDR: C3560 Boot Loader (C3560-HBOOT-M) Version 12.2(25r)FX, RELEASE SOFTWARE (fc4)',
      '',
      '{{hostname}} uptime is {{uptime}}',
      'System returned to ROM by power-on',
      'System image file is "flash:c3560-ipservicesk9-mz.150-2.SE4.bin"',
      '',
      'This product contains cryptographic features and is subject to United',
      'States and local country laws governing import, export, transfer and',
      'use. Delivery of Cisco cryptographic products does not imply',
      'third-party authority to import, export, distribute or use encryption.',
      'Importers, exporters, distributors and users are responsible for',
      'compliance with U.S. and local country laws. By using this product you',
      'agree to comply with applicable laws and regulations. If you are unable',
      'to comply with U.S. and local laws, return this product immediately.',
      '',
      'A summary of U.S. laws governing Cisco cryptographic products may be found at:',
      'http://www.cisco.com/wwl/export/crypto/tool/stqrg.html',
      '',
      'If you require further assistance please contact us by sending email to',
      'export@cisco.com.',
      '',
      'cisco WS-C3560-24PS (PowerPC405) processor (revision B0) with 119808K bytes of memory.',
      'Processor board ID FOC1117Z3Q2',
      'Last reset from power-on',
      '1 Virtual Ethernet interface',
      '24 FastEthernet interfaces',
      '2 Gigabit Ethernet interfaces',
      'The password-recovery mechanism is enabled.',
      '',
      '64K bytes of flash-simulated non-volatile configuration memory.',
      'Base ethernet MAC Address       : {{baseMacColon}}',
      'Motherboard assembly number     : 73-10390-03',
      'Power supply part number        : 341-0097-02',
      'Motherboard serial number       : FOC10093R12',
      'Power supply serial number      : AZS1007032H',
      'Model revision number           : B0',
      'Motherboard revision number     : B0',
      'Model number                    : WS-C3560-24PS',
      'System serial number            : FOC1117Z3Q2',
      'Top Assembly Part Number        : 800-27221-02',
      'Top Assembly Revision Number    : A0',
      'Version ID                      : V02',
      'CLEI Code Number                : COM3L00BRA',
      'Hardware Board Revision Number  : 0x01',
      '',
      '',
      'Switch Ports Model              SW Version            SW Image',
      '------ ----- -----              ----------            ----------',
      '*    1 26    WS-C3560-24PS    15.0(2)SE4            C3560-IPSERVICESK9-M',
      '',
      'Configuration register is 0xF'
    ],

    // Abridged boot text for "reload". [V] Not specified for the switch in IOS-BEHAVIOR; kept minimal.
    bootText: [
      'C3560 Boot Loader (C3560-HBOOT-M) Version 12.2(25r)FX, RELEASE SOFTWARE (fc4)',
      'Cisco WS-C3560-24PS (PowerPC405) processor (revision B0) with 119808K bytes of memory.',
      '3560-24PS starting...',
      '',
      'Cisco IOS Software, C3560 Software (C3560-IPSERVICESK9-M), Version 15.0(2)SE4, RELEASE SOFTWARE (fc1)',
      'Technical Support: http://www.cisco.com/techsupport',
      'Copyright (c) 1986-2013 by Cisco Systems, Inc.',
      'Compiled Wed 26-Jun-13 02:49 by mnguyen'
    ]
  };

  return profile;
});
