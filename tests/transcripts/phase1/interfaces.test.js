// tests/transcripts/phase1/interfaces.test.js — router interface commands and their show
// commands (P1-12). [P1-12]
CT.define('tests/transcripts/phase1/interfaces.test', ['tests/lib/transcript'], function (transcript) {
  'use strict';

  return {
    suite: 'phase1-interfaces',
    env: 'any',
    cases: [
      { name: 'ip address + no shutdown (no link in Phase 1) + show ip interface brief', run: function (t) {
        // IOS-BEHAVIOR §11.2's rendering rule (and the already-verified P1-08 exit/Ctrl-Z
        // transcripts) put the prompt immediately after the command with no leading blank, then
        // the message burst (an earlier draft transcript placed blank lines differently, which does not
        // match that rule or its own worked examples).
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\ninterface g0/0\nip address 192.168.1.1 255.255.255.0\nno shutdown\ndo show ip interface brief\n',
          match: 'tail',
          expect: `
Router(config)#interface g0/0
Router(config-if)#ip address 192.168.1.1 255.255.255.0
Router(config-if)#no shutdown
Router(config-if)#
%LINK-3-UPDOWN: Interface GigabitEthernet0/0, changed state to down

Router(config-if)#do show ip interface brief
Interface              IP-Address      OK? Method Status                Protocol
GigabitEthernet0/0     192.168.1.1     YES manual down                  down
GigabitEthernet0/1     unassigned      YES unset  administratively down down
GigabitEthernet0/2     unassigned      YES unset  administratively down down
Vlan1                  unassigned      YES unset  administratively down down
Router(config-if)#`
        });
      } },

      { name: '"shutdown" after that: LINK-5-CHANGED only (protocol was already down)', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\ninterface g0/0\nip address 192.168.1.1 255.255.255.0\nno shutdown\nshutdown\n',
          match: 'tail',
          expect: `
Router(config-if)#shutdown
Router(config-if)#
%LINK-5-CHANGED: Interface GigabitEthernet0/0, changed state to administratively down

Router(config-if)#`
        });
      } },

      { name: 'bad masks: network/broadcast address and non-contiguous mask', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\ninterface g0/0\nip address 192.168.1.0 255.255.255.0\nip address 10.0.0.1 255.0.255.0\n',
          match: 'tail',
          expect: `
Router(config-if)#ip address 192.168.1.0 255.255.255.0
Bad mask /24 for address 192.168.1.0
Router(config-if)#ip address 10.0.0.1 255.0.255.0
Bad mask 0xFF00FF00 for address 10.0.0.1
Router(config-if)#`
        });
      } },

      { name: 'an overlapping subnet on another interface is rejected', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\ninterface g0/0\nip address 192.168.1.1 255.255.255.0\nexit\ninterface g0/1\nip address 192.168.1.5 255.255.255.0\n',
          match: 'tail',
          expect: `
Router(config-if)#ip address 192.168.1.5 255.255.255.0
% 192.168.1.0 overlaps with GigabitEthernet0/0
Router(config-if)#`
        });
      } },

      { name: 'an out-of-range port number is invalid, caret under the digit', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\ninterface g0/3\n',
          match: 'tail',
          expect: `
Router(config)#interface g0/3
                            ^
% Invalid input detected at '^' marker.

Router(config)#`
        });
      } },

      { name: 'an interface type that does not exist on this profile is invalid, caret under the type', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\ninterface f0/1\n',
          match: 'tail',
          expect: `
Router(config)#interface f0/1
                         ^
% Invalid input detected at '^' marker.

Router(config)#`
        });
      } },

      { name: 'fallback: "hostname" typed in config-if runs and leaves you in global config', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\ninterface g0/0\nhostname R1\n',
          match: 'tail',
          expect: `
Router(config-if)#hostname R1
R1(config)#`
        });
      } },

      { name: '"show interfaces description" renders the description table', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\ninterface g0/0\ndescription ## to SW1 ##\nend\n\nshow interfaces description\n',
          match: 'tail',
          expect: `
Router#show interfaces description
Interface                      Status         Protocol Description
Gi0/0                          admin down     down     ## to SW1 ##
Gi0/1                          admin down     down
Gi0/2                          admin down     down
Vl1                            admin down     down
Router#`
        });
      } },

      { name: '"show interfaces g0/0" (administratively down) matches the first lines of IOS-BEHAVIOR §14.4', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\ninterface g0/0\nip address 192.168.1.1 255.255.255.0\nend\n\nshow interfaces g0/0\n',
          match: 'tail',
          expect: `
GigabitEthernet0/0 is administratively down, line protocol is down (disabled)
  Hardware is CN Gigabit Ethernet, address is {{*}} (bia {{*}})
  Internet address is 192.168.1.1/24
  MTU 1500 bytes, BW 1000000 Kbit, DLY 10 usec,
{{...}}
  Auto-duplex, Auto Speed, media type is RJ45
{{...}}`
        });
      } },

      { name: 'speed/duplex render under the interface block in order; speed 1001 is invalid, speed 1 is ambiguous', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\ninterface g0/0\nip address 192.168.1.1 255.255.255.0\ndescription ## to SW1 ##\nspeed 100\nduplex full\ndo show running-config | section GigabitEthernet0/0\n',
          match: 'tail',
          expect: `
Router(config-if)#do show running-config | section GigabitEthernet0/0
interface GigabitEthernet0/0
 description ## to SW1 ##
 ip address 192.168.1.1 255.255.255.0
 duplex full
 speed 100
 shutdown
Router(config-if)#`
        });
      } },

      { name: '"speed 1001" is invalid', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\ninterface g0/0\nspeed 1001\n',
          match: 'tail',
          expect: `
Router(config-if)#speed 1001
                        ^
% Invalid input detected at '^' marker.

Router(config-if)#`
        });
      } },

      { name: '"speed 1" is ambiguous (10 vs 1000)', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\ninterface g0/0\nspeed 1\n',
          match: 'tail',
          expect: `
Router(config-if)#speed 1
% Ambiguous command: "speed 1"
Router(config-if)#`
        });
      } }
    ]
  };
});
