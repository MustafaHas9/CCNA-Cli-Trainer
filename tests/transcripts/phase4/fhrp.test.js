// tests/transcripts/phase4/fhrp.test.js — VRRP master election, preemption and failover; GLBP AVG, forwarders and load balancing. [P4-23]
CT.define('tests/transcripts/phase4/fhrp.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }
  function last(h, role, command) { h.type(role, command + '\n'); h.advance(1000); return h.screen(role).split('#' + command).pop(); }

  // R1 .1 and R2 .2 are the gateways (virtual 10.0.0.254); R3 .3 and SW1 .9 are hosts using the virtual address.
  function lab(r1, r2) {
    var h = harness.create({ preset: 'ospf-lan' });
    ['R1', 'R2', 'R3', 'SW1'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\n'); });
    config(h, 'R1', 'interface g0/0\nip address 10.0.0.1 255.255.255.0\nno shutdown\n' + r1);
    config(h, 'R2', 'interface g0/0\nip address 10.0.0.2 255.255.255.0\nno shutdown\n' + r2);
    config(h, 'R3', 'interface g0/0\nip address 10.0.0.3 255.255.255.0\nno shutdown\nexit\nip route 0.0.0.0 0.0.0.0 10.0.0.254');
    config(h, 'SW1', 'interface vlan 1\nip address 10.0.0.9 255.255.255.0\nno shutdown\nexit\nip default-gateway 10.0.0.254');
    h.advance(20000);
    return h;
  }
  function ping(t, h, from, target, ok) {
    h.type(from, 'ping ' + target + '\n'); h.advance(4000);
    var out = h.screen(from).split('ping ' + target).pop();
    t.ok(ok ? out.indexOf('!!!!') !== -1 : out.indexOf('Success rate is 0 percent') !== -1, out);
  }

  return {
    suite: 'phase4-fhrp',
    env: 'any',
    cases: [
      { name: 'VRRP: highest priority is master, the other backup, with state messages and brief output', run: function (t) {
        var h = lab('interface g0/0\nvrrp 1 ip 10.0.0.254\nvrrp 1 priority 110', 'interface g0/0\nvrrp 1 ip 10.0.0.254');
        var b1 = last(h, 'R1', 'show vrrp brief');
        t.ok(/Gi0\/0\s+1\s+110\s+3570\s+Y\s+Master\s+10\.0\.0\.1\s+10\.0\.0\.254/.test(b1.replace(/\s{2,}Y/, ' Y')) || /Gi0\/0\s+1\s+110\s+3570\s+Y\s+Master\s+10\.0\.0\.1\s+10\.0\.0\.254/.test(b1), b1);
        var b2 = last(h, 'R2', 'show vrrp brief');
        t.ok(/Gi0\/0\s+1\s+100\s+3609\s+Y\s+Backup\s+10\.0\.0\.1\s+10\.0\.0\.254/.test(b2), b2);
        t.ok(h.screen('R1').indexOf('%VRRP-6-STATECHANGE: GigabitEthernet0/0 Grp 1 state Backup -> Master') !== -1, h.screen('R1'));
        var d = last(h, 'R1', 'show vrrp');
        t.ok(/State is Master/.test(d) && /Virtual MAC address is 0000\.5e00\.0101/.test(d) && /Master Router is 10\.0\.0\.1 \(local\), priority is 110/.test(d) && /Preemption enabled/.test(d), d);
      } },
      { name: 'VRRP: the virtual address answers with the virtual MAC; failover and preemption', run: function (t) {
        var h = lab('interface g0/0\nvrrp 1 ip 10.0.0.254\nvrrp 1 priority 110', 'interface g0/0\nvrrp 1 ip 10.0.0.254');
        ping(t, h, 'R3', '10.0.0.254', true);
        t.ok(/10\.0\.0\.254\s+\d+\s+0000\.5e00\.0101/.test(last(h, 'R3', 'show ip arp')), h.screen('R3'));
        config(h, 'R1', 'interface g0/0\nshutdown');
        h.advance(8000);
        t.ok(/State is Master/.test(last(h, 'R2', 'show vrrp')), h.screen('R2'));
        config(h, 'R1', 'interface g0/0\nno shutdown');
        h.advance(20000);
        t.ok(/State is Master/.test(last(h, 'R1', 'show vrrp')), h.screen('R1'));
        t.ok(/State is Backup/.test(last(h, 'R2', 'show vrrp')), h.screen('R2'));
      } },
      { name: 'VRRP: the address owner has priority 255; options render in the running-config', run: function (t) {
        var h = lab('interface g0/0\nvrrp 1 ip 10.0.0.1', 'interface g0/0\nvrrp 1 ip 10.0.0.1\nvrrp 1 priority 200\nno vrrp 1 preempt\nvrrp 1 timers advertise 5\nvrrp 1 authentication text key1\nvrrp 1 description LAN gateway\nvrrp 1 track 1 decrement 20');
        var b = last(h, 'R1', 'show vrrp brief');
        t.ok(/Gi0\/0\s+1\s+255\s+3003\s+Y\s+Y\s+Master/.test(b), b);
        var c = last(h, 'R2', 'show running-config');
        t.ok(c.indexOf(' vrrp 1 description LAN gateway') !== -1 && c.indexOf(' vrrp 1 ip 10.0.0.1') !== -1 && c.indexOf(' vrrp 1 authentication text key1') !== -1 && c.indexOf(' vrrp 1 timers advertise 5') !== -1 &&
          c.indexOf(' vrrp 1 priority 200') !== -1 && c.indexOf(' no vrrp 1 preempt') !== -1 && c.indexOf(' vrrp 1 track 1 decrement 20') !== -1, c);
      } },
      { name: 'GLBP: the AVG and the forwarders', run: function (t) {
        var h = lab('interface g0/0\nglbp 1 ip 10.0.0.254\nglbp 1 priority 110\nglbp 1 preempt', 'interface g0/0\nglbp 1 ip 10.0.0.254');
        var b1 = last(h, 'R1', 'show glbp brief');
        t.ok(/Gi0\/0\s+1\s+-\s+110\s+Active\s+10\.0\.0\.254\s+local\s+10\.0\.0\.2/.test(b1), b1);
        t.ok(/Gi0\/0\s+1\s+1\s+-\s+Active\s+0007\.b400\.0101\s+local\s+-/.test(b1) && /Gi0\/0\s+1\s+2\s+-\s+Listen\s+0007\.b400\.0102\s+10\.0\.0\.2\s+-/.test(b1), b1);
        var b2 = last(h, 'R2', 'show glbp brief');
        t.ok(/Gi0\/0\s+1\s+-\s+100\s+Standby\s+10\.0\.0\.254\s+10\.0\.0\.1\s+local/.test(b2), b2);
        t.ok(/Gi0\/0\s+1\s+2\s+-\s+Active\s+0007\.b400\.0102\s+local/.test(b2), b2);
        t.ok(h.screen('R1').indexOf('%GLBP-6-STATECHANGE: GigabitEthernet0/0 Grp 1 state Standby -> Active') !== -1, h.screen('R1'));
        var d = last(h, 'R1', 'show glbp');
        t.ok(/State is Active/.test(d) && /Load balancing: round-robin/.test(d) && /There are 2 forwarders \(1 active\)/.test(d) && /Preemption enabled/.test(d), d);
      } },
      { name: 'GLBP: hosts are spread over the forwarders', run: function (t) {
        var h = lab('interface g0/0\nglbp 1 ip 10.0.0.254\nglbp 1 priority 110\nglbp 1 preempt', 'interface g0/0\nglbp 1 ip 10.0.0.254');
        ping(t, h, 'R3', '10.0.0.254', true);
        ping(t, h, 'SW1', '10.0.0.254', true);
        t.ok(/10\.0\.0\.254\s+\d+\s+0007\.b400\.0101/.test(last(h, 'R3', 'show ip arp')), h.screen('R3'));
        t.ok(/10\.0\.0\.254\s+\d+\s+0007\.b400\.0102/.test(last(h, 'SW1', 'show ip arp')), h.screen('SW1'));
      } },
      { name: 'GLBP: options render in the running-config and in show glbp', run: function (t) {
        var h = lab('interface g0/0\nglbp 1 ip 10.0.0.254\nglbp 1 load-balancing host-dependent\nglbp 1 weighting 120 lower 90 upper 110\nglbp 1 weighting track 1 decrement 30\nglbp 1 timers 1 4\nglbp 1 name WEB\nglbp 1 authentication text k', 'interface g0/0\nglbp 1 ip 10.0.0.254');
        var c = last(h, 'R1', 'show running-config');
        t.ok(c.indexOf(' glbp 1 load-balancing host-dependent') !== -1 && c.indexOf(' glbp 1 weighting 120 lower 90 upper 110') !== -1 && c.indexOf(' glbp 1 weighting track 1 decrement 30') !== -1 &&
          c.indexOf(' glbp 1 timers 1 4') !== -1 && c.indexOf(' glbp 1 name WEB') !== -1, c);
        var d = last(h, 'R1', 'show glbp');
        t.ok(/Load balancing: host-dependent/.test(d) && /Weighting 120 \(configured 120\), thresholds: lower 90, upper 110/.test(d) && /Hello time 1 sec, hold time 4 sec/.test(d), d);
        ping(t, h, 'R3', '10.0.0.254', true);
      } }
    ]
  };
});