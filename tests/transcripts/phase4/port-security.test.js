// tests/transcripts/phase4/port-security.test.js — port security, err-disable recovery and BPDU guard. [P4-13]
CT.define('tests/transcripts/phase4/port-security.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(5000); }

  function last(h, role, command) {
    h.type(role, command + '\n');
    h.advance(1000);
    return h.screen(role).split('#' + command).pop();
  }

  // R1 g0/0 -- SW1 Fa0/1, addressed so that R1 and SW1's Vlan1 can ping each other.
  function lab(preset) {
    var h = harness.create({ preset: preset || 'campus' });
    ['R1', 'SW1'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\n'); });
    config(h, 'R1', 'interface g0/0\nip address 10.0.0.1 255.255.255.0\nno shutdown');
    config(h, 'SW1', 'interface vlan 1\nip address 10.0.0.2 255.255.255.0\nno shutdown\ninterface fa0/1\nswitchport mode access');
    h.advance(5000);
    return h;
  }

  var WRONG = '0001.0001.0001';

  return {
    suite: 'phase4-port-security',
    env: 'any',
    cases: [
      { name: 'port security needs a static mode and learns the neighbour as a dynamic secure address', run: function (t) {
        var h = harness.create({ preset: 'campus' });
        h.open('SW1'); h.type('SW1', 'enable\nconf t\ninterface fa0/1\nswitchport port-security\n');
        t.ok(h.screen('SW1').indexOf('Command rejected: FastEthernet0/1 is a dynamic port.') !== -1, h.screen('SW1'));
        var l = lab();
        config(l, 'SW1', 'interface fa0/1\nswitchport port-security');
        var d = last(l, 'SW1', 'show port-security interface fa0/1');
        t.ok(/Port Security\s+: Enabled/.test(d) && /Port Status\s+: Secure-up/.test(d) && /Total MAC Addresses\s+: 1/.test(d) && /Security Violation Count\s+: 0/.test(d), d);
        t.ok(/Fa0\/1\s+1\s+1\s+0\s+Shutdown/.test(last(l, 'SW1', 'show port-security')), l.screen('SW1'));
        t.ok(/SecureDynamic\s+Fa0\/1/.test(last(l, 'SW1', 'show port-security address')));
        l.type('R1', 'ping 10.0.0.2\n'); l.advance(3000);
        t.ok(l.screen('R1').split('ping 10.0.0.2').pop().indexOf('!!!!') !== -1, l.screen('R1'));
      } },
      { name: 'a wrong static address shuts the port down with the IOS messages', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'interface fa0/1\nswitchport port-security\nswitchport port-security mac-address ' + WRONG);
        var s = h.screen('SW1');
        t.ok(s.indexOf('%PM-4-ERR_DISABLE: psecure-violation error detected on Fa0/1, putting Fa0/1 in err-disable state') !== -1, s);
        t.ok(/%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address [0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4} on port FastEthernet0\/1\./.test(s), s);
        t.ok(/Fa0\/1\s+err-disabled/.test(last(h, 'SW1', 'show interfaces status')), h.screen('SW1'));
        t.ok(/Port Status\s+: Secure-shutdown/.test(last(h, 'SW1', 'show port-security interface fa0/1')));
        t.ok(/Security Violation Count\s+: 1/.test(last(h, 'SW1', 'show port-security interface fa0/1')));
        t.ok(/GigabitEthernet0\/0 is down/.test(last(h, 'R1', 'show interfaces g0/0')));
        t.ok(/is down, line protocol is down \(err-disabled\)/.test(last(h, 'SW1', 'show interfaces fa0/1')));
        // fixing the configuration is not enough; the port has to be bounced
        config(h, 'SW1', 'interface fa0/1\nno switchport port-security mac-address ' + WRONG);
        t.ok(/err-disabled/.test(last(h, 'SW1', 'show interfaces status')));
        config(h, 'SW1', 'interface fa0/1\nshutdown');
        config(h, 'SW1', 'interface fa0/1\nno shutdown');
        h.advance(5000);
        t.ok(/Fa0\/1\s+connected/.test(last(h, 'SW1', 'show interfaces status')), h.screen('SW1'));
      } },
      { name: 'restrict keeps the port up but drops the neighbour; protect says nothing', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'interface fa0/1\nswitchport port-security\nswitchport port-security violation restrict\nswitchport port-security mac-address ' + WRONG);
        t.ok(/%PORT_SECURITY-2-PSECURE_VIOLATION/.test(h.screen('SW1')), h.screen('SW1'));
        t.ok(!/err-disable/.test(h.screen('SW1')));
        t.ok(/Fa0\/1\s+connected/.test(last(h, 'SW1', 'show interfaces status')));
        h.type('R1', 'ping 10.0.0.2\n'); h.advance(4000);
        t.ok(h.screen('R1').split('ping 10.0.0.2').pop().indexOf('Success rate is 0 percent') !== -1, h.screen('R1'));
        t.ok(/Security Violation Count\s+: 1/.test(last(h, 'SW1', 'show port-security interface fa0/1')));
        var p = lab();
        config(p, 'SW1', 'interface fa0/1\nswitchport port-security\nswitchport port-security violation protect\nswitchport port-security mac-address ' + WRONG);
        t.ok(!/PSECURE_VIOLATION/.test(p.screen('SW1')), p.screen('SW1'));
      } },
      { name: 'sticky addresses are written to the running config and show as static MAC entries', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'interface fa0/1\nswitchport port-security\nswitchport port-security mac-address sticky');
        var run = last(h, 'SW1', 'show running-config');
        t.ok(/switchport port-security mac-address sticky\n switchport port-security mac-address sticky [0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}/.test(run), run);
        t.ok(/SecureSticky\s+Fa0\/1/.test(last(h, 'SW1', 'show port-security address')));
        t.ok(/STATIC\s+Fa0\/1/.test(last(h, 'SW1', 'show mac address-table')), h.screen('SW1'));
      } },
      { name: 'err-disable recovery brings the port back after the interval', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'errdisable recovery cause psecure-violation\nerrdisable recovery interval 60\ninterface fa0/1\nswitchport port-security\nswitchport port-security mac-address ' + WRONG);
        t.ok(/err-disabled/.test(last(h, 'SW1', 'show interfaces status')));
        t.ok(/psecure-violation\s+Enabled/.test(last(h, 'SW1', 'show errdisable recovery')) && /Timer interval: 60 seconds/.test(h.screen('SW1')));
        config(h, 'SW1', 'interface fa0/1\nno switchport port-security mac-address ' + WRONG);
        h.advance(60000);
        t.ok(h.screen('SW1').indexOf('%PM-4-ERR_RECOVER: Attempting to recover from psecure-violation err-disable state on Fa0/1') !== -1, h.screen('SW1'));
        t.ok(/Fa0\/1\s+connected/.test(last(h, 'SW1', 'show interfaces status')));
        var run = last(h, 'SW1', 'show running-config');
        t.ok(/errdisable recovery cause psecure-violation/.test(run) && /errdisable recovery interval 60/.test(run), run);
      } },
      { name: 'BPDU guard err-disables a PortFast port that hears another switch', run: function (t) {
        var h = harness.create({ preset: 'campus-redundant' });
        h.open('SW1'); h.type('SW1', 'enable\nterminal length 0\n');
        config(h, 'SW1', 'interface g0/1\nspanning-tree portfast');
        t.ok(!/err-disable/.test(h.screen('SW1')));
        config(h, 'SW1', 'interface g0/1\nspanning-tree bpduguard enable');
        var s = h.screen('SW1');
        t.ok(s.indexOf('%SPANTREE-2-BLOCK_BPDUGUARD: Received BPDU on port Gi0/1 with BPDU Guard enabled. Disabling port.') !== -1, s);
        t.ok(s.indexOf('%PM-4-ERR_DISABLE: bpduguard error detected on Gi0/1, putting Gi0/1 in err-disable state') !== -1, s);
        var g = harness.create({ preset: 'campus-redundant' });
        g.open('SW1'); g.type('SW1', 'enable\nterminal length 0\n');
        config(g, 'SW1', 'spanning-tree portfast bpduguard default\nspanning-tree portfast default\ninterface g0/1\nswitchport mode access');
        t.ok(/Gi0\/1\s+err-disabled/.test(last(g, 'SW1', 'show interfaces status')), g.screen('SW1'));
        t.ok(/spanning-tree portfast bpduguard default/.test(last(g, 'SW1', 'show running-config')));
      } }
    ]
  };
});