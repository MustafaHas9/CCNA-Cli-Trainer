// tests/transcripts/phase4/l3-etherchannel.test.js — routed Port-channels on multilayer switches and show etherchannel detail. [P4-24]
CT.define('tests/transcripts/phase4/l3-etherchannel.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }
  function last(h, role, command) { h.type(role, command + '\n'); h.advance(2000); return h.screen(role).split('#' + command).pop(); }
  function ping(t, h, from, target, ok) {
    var out = last(h, from, 'ping ' + target);
    t.ok(ok ? out.indexOf('!!!!') !== -1 : out.indexOf('Success rate is 0 percent') !== -1, out);
  }

  // SW1 10.0.0.1/30 and SW2 10.0.0.2/30 on Port-channel 1 (Gi0/1 and Gi0/2 routed members).
  function lab(modeA, modeB) {
    var h = harness.create({ preset: 'l3-channel' });
    ['SW1', 'SW2'].forEach(function (r) { h.open(r); h.type(r, 'enable\nterminal length 0\n'); });
    config(h, 'SW1', 'interface range g0/1 - 2\nno switchport\nchannel-group 1 mode ' + modeA + '\nexit\ninterface port-channel 1\nip address 10.0.0.1 255.255.255.252\nno shutdown');
    config(h, 'SW2', 'interface range g0/1 - 2\nno switchport\nchannel-group 1 mode ' + modeB + '\nexit\ninterface port-channel 1\nip address 10.0.0.2 255.255.255.252\nno shutdown');
    h.advance(10000);
    return h;
  }

  return {
    suite: 'phase4-l3-etherchannel',
    env: 'any',
    cases: [
      { name: 'a routed Port-channel comes up with LACP and carries pings', run: function (t) {
        var h = lab('active', 'passive');
        var s = last(h, 'SW1', 'show etherchannel summary');
        t.ok(/1\s+Po1\(RU\)\s+LACP\s+Gi0\/1\(P\)\s+Gi0\/2\(P\)/.test(s), s);
        var b = last(h, 'SW1', 'show ip interface brief');
        t.ok(/Port-channel1\s+10\.0\.0\.1\s+YES manual up\s+up/.test(b), b);
        ping(t, h, 'SW1', '10.0.0.2', true);
        ping(t, h, 'SW2', '10.0.0.1', true);
      } },
      { name: 'the Port-channel stays down when the two ends cannot negotiate', run: function (t) {
        var h = lab('active', 'auto');
        var s = last(h, 'SW1', 'show etherchannel summary');
        t.ok(/Po1\(RD\)\s+LACP\s+Gi0\/1\(I\)\s+Gi0\/2\(I\)/.test(s), s);
        ping(t, h, 'SW1', '10.0.0.2', false);
      } },
      { name: 'mode on bundles without negotiation and the running-config shows a routed channel', run: function (t) {
        var h = lab('on', 'on');
        ping(t, h, 'SW1', '10.0.0.2', true);
        var c = last(h, 'SW1', 'show running-config');
        t.ok(/interface Port-channel1\n no switchport\n ip address 10\.0\.0\.1 255\.255\.255\.252/.test(c), c);
        t.ok(/interface GigabitEthernet0\/1\n no switchport\n channel-group 1 mode on\n no ip address/.test(c), c);
      } },
      { name: 'one member failing leaves the channel up, both failing takes it down', run: function (t) {
        var h = lab('active', 'active');
        config(h, 'SW1', 'interface g0/1\nshutdown');
        h.advance(3000);
        ping(t, h, 'SW2', '10.0.0.1', true);
        t.ok(/Po1\(RU\)\s+LACP\s+Gi0\/1\(D\)\s+Gi0\/2\(P\)/.test(last(h, 'SW1', 'show etherchannel summary')), h.screen('SW1'));
        config(h, 'SW1', 'interface g0/2\nshutdown');
        h.advance(3000);
        ping(t, h, 'SW2', '10.0.0.1', false);
        t.ok(/Po1\(RD\)/.test(last(h, 'SW1', 'show etherchannel summary')), h.screen('SW1'));
      } },
      { name: 'a switchport cannot join a routed Port-channel', run: function (t) {
        var h = lab('active', 'active');
        var out = last(h, 'SW1', 'conf t\ninterface fa0/3\nchannel-group 1 mode active');
        t.ok(/Layer type of FastEthernet0\/3 does not match Port-channel1/.test(out), out);
      } },
      { name: 'show etherchannel detail and port-channel describe the layer 3 group', run: function (t) {
        var h = lab('active', 'active');
        var d = last(h, 'SW1', 'show etherchannel detail');
        t.ok(/Group: 1/.test(d) && /Group state = L3/.test(d) && /Ports: 2   Maxports = 8/.test(d) && /Protocol:   LACP/.test(d) && /Port: Gi0\/1/.test(d) && /Port state    = Up Mstr In-Bndl/.test(d) && /Port-channel: Po1    \(Primary Aggregator\)/.test(d), d);
        t.ok(/Number of ports = 2/.test(d) && /Port state          = Port-channel Ag-Inuse/.test(d), d);
        var p = last(h, 'SW1', 'show etherchannel port-channel');
        t.ok(/Port-channel: Po1/.test(p) && /Number of ports = 2/.test(p), p);
      } },
      { name: 'OSPF runs over a routed Port-channel', run: function (t) {
        var h = lab('active', 'active');
        config(h, 'SW1', 'ip routing\nrouter ospf 1\nrouter-id 1.1.1.1\nnetwork 10.0.0.0 0.0.0.3 area 0');
        config(h, 'SW2', 'ip routing\nrouter ospf 1\nrouter-id 2.2.2.2\nnetwork 10.0.0.0 0.0.0.3 area 0');
        h.advance(40000);
        var n = last(h, 'SW1', 'show ip ospf neighbor');
        t.ok(/2\.2\.2\.2\s+1\s+FULL\/\w+\s+\d\d:\d\d:\d\d\s+10\.0\.0\.2\s+Port-channel1/.test(n), n);
      } }
    ]
  };
});