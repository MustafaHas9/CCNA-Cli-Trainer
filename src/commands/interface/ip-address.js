// src/commands/interface/ip-address.js — "ip address A.B.C.D A.B.C.D [secondary]": set the primary
// IPv4 address on the selected interface(s). [P1-12]
CT.define('commands/interface/ip-address', ['util/ip', 'model/config'], function (ip, modelConfig) {
  'use strict';

  function overlapWith(ctx, names, network) {
    var found = null;
    Object.keys(ctx.config.interfaces).forEach(function (otherName) {
      if (names.indexOf(otherName) !== -1 || found) return;
      var other = ctx.config.interfaces[otherName];
      if (other.ip && ip.network(other.ip.address, other.ip.mask) === network) found = otherName;
    });
    return found;
  }

  return {
    id: 'if.ip-address',
    modes: ['config-if'],
    scope: { ifKinds: ['routed', 'svi', 'subif', 'loopback'] },
    syntax: 'ip address <ipv4:ip> <ipv4:mask> [secondary]',
    help: {
      ip: 'Interface Internet Protocol config commands',
      address: 'Set the IP address of an interface',
      '<ipv4:ip>': 'IP address',
      '<ipv4:mask>': 'IP subnet mask',
      secondary: 'Make this IP address a secondary address'
    },
    no: { syntax: 'ip address [<ipv4:ip> <ipv4:mask>]' },
    render: {
      section: 'interface',
      order: 40,
      lines: function (ifc, name, profile) {
        var typeDef = modelConfig.typeDefForName(name, profile);
        if (typeDef && ((typeDef.kind === 'l2' && ifc.switchport) || typeDef.kind === 'pchan')) return []; // a routed port of a multilayer switch has no switchport
        if (ifc.dhcp && ifc.dhcp.client) return [' ip address dhcp'];
        return ifc.ip ? [' ip address ' + ifc.ip.address + ' ' + ifc.ip.mask] : [' no ip address'];
      }
    },
    examples: ['interface GigabitEthernet0/0\n ip address 192.168.1.1 255.255.255.0'],
    run: function (ctx) {
      var names = ctx.modeContext.interfaces;
      if (ctx.negated) {
        names.forEach(function (name) { ctx.config.interfaces[name].ip = null; if (ctx.config.interfaces[name].dhcp) ctx.config.interfaces[name].dhcp.client = false; });
        ctx.configChanged('config');
        return;
      }

      var address = ctx.args.ip;
      var mask = ctx.args.mask;

      if (!ip.isValidMask(mask)) {
        ctx.out.print('Bad mask ' + ip.maskHex(mask) + ' for address ' + address);
        return;
      }
      var hostRoute = mask === '255.255.255.255' && names.every(function (n) { return modelConfig.isLoopback(n); });
      if (!hostRoute && ip.classifyHost(address, mask) !== 'host') {
        ctx.out.print('Bad mask /' + ip.maskToPrefix(mask) + ' for address ' + address);
        return;
      }
      var bare = names.some(function (name) { return modelConfig.isSubinterface(name) && !ctx.config.interfaces[name].encapsulation; });
      if (bare) {
        ctx.out.print('% Configuring IP routing on a LAN subinterface is only allowed if that');
        ctx.out.print('subinterface is already configured as part of an IEEE 802.10, IEEE 802.1Q,');
        ctx.out.print('or ISL vLAN.');
        return;
      }
      var overlap = overlapWith(ctx, names, ip.network(address, mask));
      if (overlap) {
        ctx.out.print('% ' + ip.network(address, mask) + ' overlaps with ' + overlap);
        return;
      }

      names.forEach(function (name) {
        ctx.config.interfaces[name].ip = { address: address, mask: mask, method: 'manual' };
        if (ctx.config.interfaces[name].dhcp) ctx.config.interfaces[name].dhcp.client = false;
      });
      ctx.configChanged('config');
    }
  };
});
