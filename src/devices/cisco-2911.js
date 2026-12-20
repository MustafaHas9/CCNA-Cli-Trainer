// src/devices/cisco-2911.js — Cisco 2911 router device profile (data only). [P1-04]
CT.define('devices/cisco-2911', [], function () {
  'use strict';

  var profile = {
    model: 'cisco-2911',
    kind: 'router',
    shell: 'ios',
    displayName: '2911',
    defaultHostname: 'Router',
    macSeed: '0001.4317',
    serial: 'FTX1524X1K4',

    cdp: { platform: 'C2900', capability: 'R', platformDetail: 'cisco C2900' },
    lldp: { capabilities: ['R'] },

    interfaceTypes: [
      {
        type: 'GigabitEthernet',
        short: 'Gi',
        cdpShort: 'Gig',
        help: 'GigabitEthernet IEEE 802.3z',
        slots: [{ slot: 0, ports: [0, 2] }],
        speeds: [10, 100, 1000],
        kind: 'routed',
        mediaType: 'RJ45',
        defaultShutdown: true
      },
      {
        type: 'Loopback',
        short: 'Lo',
        cdpShort: 'Lo',
        help: 'Loopback interface',
        virtual: true,
        range: [0, 2147483647],
        fixed: [],
        kind: 'loopback',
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
        inert: true,
        defaultShutdown: true
      }
    ],

    lineBlocks: ['con 0', 'aux 0', 'vty 0 4'],
    lineDefaults: { 'vty 0 4': { login: true } },

    defaults: { routedPortShutdown: true, renderSpeedDuplexAuto: true },

    // Running-config template: an ordered array of literal lines and "{{name}}" placeholders.
    // The engine's running-config renderer (Phase 1, P1-10) fills each placeholder from the
    // render hooks of matching command specs; an empty result removes that line entirely.
    // Copied exactly from docs/IOS-BEHAVIOR.md §13.1.
    runningTemplate: [
      '!',
      'version 15.1',
      '{{service}}',
      '!',
      '{{hostname}}',
      '{{cdp}}',
      '!', '!', '!',
      '{{enable}}',
      '!', '!', '!', '!', '!',
      '{{dhcp}}',
      '{{ip-global}}',
      '{{users}}',
      'ip cef',
      '{{ipv6-cef}}',
      '{{lldp}}',
      '!', '!', '!', '!',
      'license udi pid CISCO2911/K9 sn FTX1524X1K4-',
      '!', '!', '!', '!', '!', '!', '!', '!', '!', '!', '!',
      'spanning-tree mode pvst',
      '!', '!', '!', '!', '!', '!',
      '{{track}}',
      '{{qos}}',
      '{{interfaces}}',
      '{{ospf}}',
      '{{nat}}',
      'ip classless',
      '{{ip-routes}}',
      '{{ipv6-routes}}',
      '{{ospfv3}}',
      '!',
      'ip flow-export version 9',
      '!',
      '{{acls}}', '!', '!', '!', '!', '!', '!', '!',
      '{{mgmt}}',
      '{{banner}}',
      '{{lines}}',
      '{{ntp}}',
      '!', '!', '!',
      'end'
    ],

    // "show version" template. {{hostname}} and {{uptime}} are filled at runtime.
    // Copied exactly from docs/IOS-BEHAVIOR.md §14.1.
    showVersion: [
      'Cisco IOS Software, C2900 Software (C2900-UNIVERSALK9-M), Version 15.1(4)M4, RELEASE SOFTWARE (fc2)',
      'Technical Support: http://www.cisco.com/techsupport',
      'Copyright (c) 1986-2012 by Cisco Systems, Inc.',
      'Compiled Thurs 5-Jan-12 15:41 by pt_team',
      '',
      'ROM: System Bootstrap, Version 15.1(4)M4, RELEASE SOFTWARE (fc1)',
      '{{hostname}} uptime is {{uptime}}',
      'System returned to ROM by power-on',
      'System image file is "flash0:c2900-universalk9-mz.SPA.151-1.M4.bin"',
      'Last reload type: Normal Reload',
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
      'Cisco CISCO2911/K9 (revision 1.0) with 491520K/32768K bytes of memory.',
      'Processor board ID FTX152400KS',
      '3 Gigabit Ethernet interfaces',
      'DRAM configuration is 64 bits wide with parity disabled.',
      '255K bytes of non-volatile configuration memory.',
      '249856K bytes of ATA System CompactFlash 0 (Read/Write)',
      '',
      'License Info:',
      '',
      'License UDI:',
      '',
      '-------------------------------------------------',
      'Device#   PID                   SN',
      '-------------------------------------------------',
      '*0        CISCO2911/K9          FTX1524X1K4-',
      '',
      "Technology Package License Information for Module:'c2900'",
      '',
      '----------------------------------------------------------------',
      'Technology    Technology-package          Technology-package',
      '              Current       Type          Next reboot',
      '-----------------------------------------------------------------',
      'ipbase        ipbasek9      Permanent     ipbasek9',
      'security      disable       None          None',
      'uc            disable       None          None',
      'data          disable       None          None',
      '',
      'Configuration register is 0x2102'
    ],

    // Abridged boot text streamed by "reload" (Phase 1, P1-13). Copied from IOS-BEHAVIOR.md §12.4.
    bootText: [
      'System Bootstrap, Version 15.1(4)M4, RELEASE SOFTWARE (fc1)',
      'Technical Support: http://www.cisco.com/techsupport',
      'Copyright (c) 2010 by cisco Systems, Inc.',
      'Total memory size = 512 MB - On-board = 512 MB, DIMM0 = 0 MB',
      'CISCO2911/K9 platform with 524288 Kbytes of main memory',
      'Main memory is configured to 72/-1(On-board/DIMM0) bit mode with ECC disabled',
      '',
      'Readonly ROMMON initialized',
      '',
      'program load complete, entry point: 0x80803000, size: 0x1b340',
      'Self decompressing the image :',
      '########################################################################## [OK]',
      '',
      'Cisco IOS Software, C2900 Software (C2900-UNIVERSALK9-M), Version 15.1(4)M4, RELEASE SOFTWARE (fc2)',
      'Technical Support: http://www.cisco.com/techsupport',
      'Copyright (c) 1986-2012 by Cisco Systems, Inc.',
      'Compiled Thurs 5-Jan-12 15:41 by pt_team',
      '',
      'Cisco CISCO2911/K9 (revision 1.0) with 491520K/32768K bytes of memory.',
      'Processor board ID FTX152400KS',
      '3 Gigabit Ethernet interfaces',
      'DRAM configuration is 64 bits wide with parity disabled.',
      '255K bytes of non-volatile configuration memory.',
      '249856K bytes of ATA System CompactFlash 0 (Read/Write)'
    ]
  };

  return profile;
});
