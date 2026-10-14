// tests/transcripts/phase1/hostname.test.js — hostname and show running-config transcripts (P1-10). [P1-10]
CT.define('tests/transcripts/phase1/hostname.test', ['tests/lib/transcript'], function (transcript) {
  'use strict';

  return {
    suite: 'phase1-hostname',
    env: 'any',
    cases: [
      { name: 'factory "show running-config" matches the IOS-BEHAVIOR §13.1 template', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nterminal length 0\nshow running-config\n',
          match: 'tail',
          expect: `
Building configuration...

Current configuration : {{*}} bytes
!
version 15.1
no service timestamps log datetime msec
no service timestamps debug datetime msec
!
hostname Router
!
!
!
!
!
!
!
!
ip cef
no ipv6 cef
!
!
!
!
license udi pid CISCO2911/K9 sn FTX1524X1K4-
!
!
!
!
!
!
!
!
!
!
!
spanning-tree mode pvst
!
!
!
!
!
!
interface GigabitEthernet0/0
 no ip address
 duplex auto
 speed auto
 shutdown
!
interface GigabitEthernet0/1
 no ip address
 duplex auto
 speed auto
 shutdown
!
interface GigabitEthernet0/2
 no ip address
 duplex auto
 speed auto
 shutdown
!
interface Vlan1
 no ip address
 shutdown
!
ip classless
!
ip flow-export version 9
!
!
!
!
!
!
!
!
line con 0
!
line aux 0
!
line vty 0 4
 login
!
!
!
end

Router#`
        });
      } },

      { name: 'setting the hostname updates the prompt and the rendered config', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\nhostname R1\ndo show running-config | include hostname\n',
          expect: `
Router>enable
Router#conf t
Enter configuration commands, one per line.  End with CNTL/Z.
Router(config)#hostname R1
R1(config)#do show running-config | include hostname
hostname R1
R1(config)#`
        });
      } },

      { name: 'an illegal hostname is rejected and the hostname is unchanged', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\nhostname 1R\n',
          expect: `
Router>enable
Router#conf t
Enter configuration commands, one per line.  End with CNTL/Z.
Router(config)#hostname 1R
% Hostname contains one or more illegal characters.
Router(config)#`
        });
      } },

      { name: '"no hostname" restores the factory default name', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\nhostname R1\nno hostname\n',
          expect: `
Router>enable
Router#conf t
Enter configuration commands, one per line.  End with CNTL/Z.
Router(config)#hostname R1
R1(config)#no hostname
Router(config)#`
        });
      } },

      { name: 'boilerplate lines (version, ip cef, ...) are hidden from "?" in global config', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\nversion ?',
          match: 'tail',
          expect: `
Router(config)#version ?

Router(config)#version `
        });
      } }
    ]
  };
});
