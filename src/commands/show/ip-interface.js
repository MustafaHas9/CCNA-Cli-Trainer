// src/commands/show/ip-interface.js — "show ip interface [IF]": the layer-3 settings of each interface. [P4-09]
CT.define('commands/show/ip-interface', ['util/ip', 'model/config'], function (ip, modelConfig) {
  'use strict';

  function block(ctx, name) {
    var ifc = ctx.config.interfaces[name];
    var st = ctx.lab.iface(name);
    var lines = [name + ' is ' + st.status + ', line protocol is ' + st.protocol];
    if (!ifc.ip) return lines.concat(['  Internet protocol processing disabled']);
    var g = ifc.accessGroup || {};
    return lines.concat([
      '  Internet address is ' + ifc.ip.address + '/' + ip.maskToPrefix(ifc.ip.mask),
      '  Broadcast address is 255.255.255.255',
      '  Address determined by setup command',
      '  MTU is 1500 bytes',
      '  Helper address is not set',
      '  Directed broadcast forwarding is disabled',
      '  Outgoing access list is ' + (g.out || 'not set'),
      '  Inbound  access list is ' + (g.in || 'not set'),
      '  Proxy ARP is enabled',
      '  Local Proxy ARP is disabled',
      '  Security level is default',
      '  Split horizon is enabled',
      '  ICMP redirects are always sent',
      '  ICMP unreachables are always sent',
      '  ICMP mask replies are never sent',
      '  IP fast switching is enabled',
      '  IP fast switching on the same interface is disabled',
      '  IP Flow switching is disabled',
      '  IP CEF switching is enabled',
      '  IP CEF switching turbo vector',
      '  IP Null turbo vector',
      '  Associated unicast routing topologies:',
      '        Topology "base", operation state is UP',
      '  IP multicast fast switching is enabled',
      '  IP multicast distributed fast switching is disabled',
      '  IP route-cache flags are Fast, CEF',
      '  Router Discovery is disabled',
      '  IP output packet accounting is disabled',
      '  IP access violation accounting is disabled',
      '  TCP/IP header compression is disabled',
      '  RTP/IP header compression is disabled',
      '  Policy routing is disabled',
      '  Network address translation is disabled',
      '  BGP Policy Mapping is disabled',
      '  Input features: MCI Check',
      '  IPv4 WCCP Redirect outbound is disabled',
      '  IPv4 WCCP Redirect inbound is disabled',
      '  IPv4 WCCP Redirect exclude is disabled'
    ]);
  }

  return {
    id: 'show.ip.interface',
    modes: ['user-exec', 'priv-exec'],
    syntax: 'show ip interface [<interface:if>]',
    pipe: true,
    help: { ip: 'IP information', interface: 'IP interface status and configuration', '<interface:if>': 'Interface name' },
    run: function (ctx) {
      if (ctx.args.if && !ctx.config.interfaces[ctx.args.if]) { ctx.out.print("% Invalid input detected at '^' marker."); return; }
      var names = ctx.args.if ? [ctx.args.if] : modelConfig.interfaceNames(ctx.profile, ctx.config);
      var lines = [];
      names.forEach(function (n) { block(ctx, n).forEach(function (l) { lines.push(l); }); });
      ctx.out.lines(lines);
    }
  };
});
