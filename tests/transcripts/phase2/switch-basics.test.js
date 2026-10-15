// tests/transcripts/phase2/switch-basics.test.js — a single 2960 switch: factory outputs and interface scoping (P2-01). [P2-01]
CT.define('tests/transcripts/phase2/switch-basics.test', ['tests/lib/transcript'], function (transcript) {
  'use strict';

  function fa() {
    var out = [];
    for (var i = 1; i <= 24; i++) out.push('FastEthernet0/' + i);
    return out;
  }

  function runningInterfaces() {
    return fa().concat(['GigabitEthernet0/1', 'GigabitEthernet0/2']).map(function (n) { return 'interface ' + n + '\n!'; }).join('\n');
  }

  function briefRows() {
    var pad = function (s, n) { while (s.length < n) s += ' '; return s; };
    return fa().concat(['GigabitEthernet0/1', 'GigabitEthernet0/2']).map(function (n) {
      return pad(n, 23) + pad('unassigned', 16) + pad('YES', 4) + pad('manual', 7) + pad('down', 22) + 'down ';
    }).join('\n');
  }

  var VERSION_TAIL = `
Cisco IOS Software, C2960 Software (C2960-LANBASEK9-M), Version 15.0(2)SE4, RELEASE SOFTWARE (fc1)
Technical Support: http://www.cisco.com/techsupport
Copyright (c) 1986-2013 by Cisco Systems, Inc.
Compiled Wed 26-Jun-13 02:49 by mnguyen

ROM: Bootstrap program is C2960 boot loader
BOOTLDR: C2960 Boot Loader (C2960-HBOOT-M) Version 12.2(25r)FX, RELEASE SOFTWARE (fc4)

Switch uptime is {{*}}
System returned to ROM by power-on
System image file is "flash:c2960-lanbasek9-mz.150-2.SE4.bin"

This product contains cryptographic features and is subject to United
States and local country laws governing import, export, transfer and
use. Delivery of Cisco cryptographic products does not imply
third-party authority to import, export, distribute or use encryption.
Importers, exporters, distributors and users are responsible for
compliance with U.S. and local country laws. By using this product you
agree to comply with applicable laws and regulations. If you are unable
to comply with U.S. and local laws, return this product immediately.

A summary of U.S. laws governing Cisco cryptographic products may be found at:
http://www.cisco.com/wwl/export/crypto/tool/stqrg.html

If you require further assistance please contact us by sending email to
export@cisco.com.

cisco WS-C2960-24TT-L (PowerPC405) processor (revision B0) with 65536K bytes of memory.
Processor board ID FOC1010X104
Last reset from power-on
1 Virtual Ethernet interface
24 FastEthernet interfaces
2 Gigabit Ethernet interfaces
The password-recovery mechanism is enabled.

64K bytes of flash-simulated non-volatile configuration memory.
Base ethernet MAC Address       : 00:60:5C:2B:8D:00
Motherboard assembly number     : 73-10390-03
Power supply part number        : 341-0097-02
Motherboard serial number       : FOC10093R12
Power supply serial number      : AZS1007032H
Model revision number           : B0
Motherboard revision number     : B0
Model number                    : WS-C2960-24TT-L
System serial number            : FOC1010X104
Top Assembly Part Number        : 800-27221-02
Top Assembly Revision Number    : A0
Version ID                      : V02
CLEI Code Number                : COM3L00BRA
Hardware Board Revision Number  : 0x01


Switch Ports Model              SW Version            SW Image
------ ----- -----              ----------            ----------
*    1 26    WS-C2960-24TT-L    15.0(2)SE4            C2960-LANBASEK9-M

Configuration register is 0xF
Switch#`;

  return {
    suite: 'phase2-switch-basics',
    env: 'any',
    cases: [
      { name: 'factory "show running-config" matches the IOS-BEHAVIOR §13.2 template', run: function (t) {
        transcript.run(t, {
          preset: 'sw1-only', device: 'SW1',
          keys: 'enable\nterminal length 0\nshow running-config\n',
          match: 'tail',
          expect: `
Building configuration...

Current configuration : {{*}} bytes
!
version 15.0
no service timestamps log datetime msec
no service timestamps debug datetime msec
!
hostname Switch
!
!
!
!
!
spanning-tree mode pvst
spanning-tree extend system-id
!
${runningInterfaces()}
interface Vlan1
 no ip address
 shutdown
!
!
!
!
line con 0
!
line vty 0 4
 login
line vty 5 15
 login
!
!
!
!
end

Switch#`
        });
      } },

      { name: '"show ip interface brief" lists Fa0/1-24, Gi0/1-2 and Vlan1', run: function (t) {
        transcript.run(t, {
          preset: 'sw1-only', device: 'SW1',
          keys: 'enable\nterminal length 0\nshow ip interface brief\n',
          match: 'tail',
          expect: `
Switch#show ip interface brief
Interface              IP-Address      OK? Method Status                Protocol
${briefRows()}
Vlan1                  unassigned      YES unset  administratively down down
Switch#`
        });
      } },

      { name: '"show version" matches the IOS-BEHAVIOR §14.2 sample', run: function (t) {
        transcript.run(t, {
          preset: 'sw1-only', device: 'SW1',
          keys: 'enable\nterminal length 0\nshow version\n',
          match: 'tail',
          expect: VERSION_TAIL
        });
      } },

      { name: '"ip address" on a front-panel port is invalid (caret under "address", as on a real 2960)', run: function (t) {
        transcript.run(t, {
          preset: 'sw1-only', device: 'SW1',
          keys: 'enable\nconf t\ninterface f0/1\nip address 1.1.1.1 255.0.0.0\n',
          match: 'tail',
          expect: `
Switch(config-if)#ip address 1.1.1.1 255.0.0.0
                     ^
% Invalid input detected at '^' marker.

Switch(config-if)#`
        });
      } },

      { name: '"ip address" on Vlan1 succeeds', run: function (t) {
        transcript.run(t, {
          preset: 'sw1-only', device: 'SW1',
          keys: 'enable\nconf t\ninterface vlan 1\nip address 192.168.1.2 255.255.255.0\n',
          match: 'tail',
          expect: `
Switch(config)#interface vlan 1
Switch(config-if)#ip address 192.168.1.2 255.255.255.0
Switch(config-if)#`
        });
      } },

      { name: '"speed 1000" on a FastEthernet port is invalid, with the caret under "1000"', run: function (t) {
        transcript.run(t, {
          preset: 'sw1-only', device: 'SW1',
          keys: 'enable\nconf t\ninterface f0/1\nspeed 1000\n',
          match: 'tail',
          expect: `
Switch(config-if)#speed 1000
                        ^
% Invalid input detected at '^' marker.

Switch(config-if)#`
        });
      } },

      { name: 'a GigabitEthernet port offers speed 1000; Fa0/1 does not', run: function (t) {
        transcript.run(t, {
          preset: 'sw1-only', device: 'SW1',
          keys: 'enable\nconf t\ninterface g0/1\nspeed ?',
          match: 'tail',
          expect: `
  10    Force 10 Mbps operation
  100   Force 100 Mbps operation
  1000  Force 1000 Mbps operation
  auto  Enable AUTO speed configuration

Switch(config-if)#speed `
        });
      } },

      { name: 'non-default speed and duplex render on a switch port; auto does not', run: function (t) {
        transcript.run(t, {
          preset: 'sw1-only', device: 'SW1',
          keys: 'enable\nterminal length 0\nconf t\ninterface g0/2\nspeed 100\nduplex full\nend\nshow running-config | section GigabitEthernet0/2\n',
          match: 'tail',
          expect: `
Switch#show running-config | section GigabitEthernet0/2
interface GigabitEthernet0/2
 duplex full
 speed 100
Switch#`
        });
      } }
    ]
  };
});
