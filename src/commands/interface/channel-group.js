// src/commands/interface/channel-group.js — "channel-group N mode ...": put switch ports in an EtherChannel. [P4-07]
CT.define('commands/interface/channel-group', ['model/config'], function (modelConfig) {
  'use strict';

  return {
    id: 'if.channel-group',
    modes: ['config-if', 'config-if-range'],
    scope: { ifKinds: ['l2', 'routed'], needL3For: ['routed'] }, // a routed port joins a layer 3 Port-channel on a multilayer switch
    syntax: 'channel-group <number(1-6):group> mode {on|active|passive|desirable|auto}:mode',
    help: {
      'channel-group': 'Etherchannel/port bundling configuration',
      '<number(1-6):group>': 'Channel group number',
      mode: 'Etherchannel Mode of the interface',
      on: 'Enable Etherchannel only',
      active: 'Enable LACP unconditionally',
      passive: 'Enable LACP only if a LACP device is present',
      desirable: 'Enable PAgP unconditionally',
      auto: 'Enable PAgP only if a PAgP device is present'
    },
    no: { syntax: 'channel-group' },
    render: {
      section: 'interface',
      order: 28,
      lines: function (ifc) { return ifc.channel ? [' channel-group ' + ifc.channel.group + ' mode ' + ifc.channel.mode] : []; }
    },
    examples: ['interface GigabitEthernet0/1\n channel-group 1 mode active'],
    examplesOn: 'switch',
    run: function (ctx) {
      var tree = ctx.config;
      if (ctx.negated) {
        ctx.modeContext.interfaces.forEach(function (name) {
          var group = tree.interfaces[name].channel && tree.interfaces[name].channel.group;
          tree.interfaces[name].channel = null;
          var left = Object.keys(tree.interfaces).some(function (other) {
            return tree.interfaces[other].channel && tree.interfaces[other].channel.group === group;
          });
          if (group && !left) delete tree.interfaces['Port-channel' + group]; // the last member takes its Port-channel with it
        });
        ctx.configChanged('config');
        return;
      }
      var po = 'Port-channel' + ctx.args.group;
      var clash = ctx.modeContext.interfaces.filter(function (name) { return tree.interfaces[po] && (tree.interfaces[po].switchport === null) !== (tree.interfaces[name].switchport === null); })[0];
      if (clash) { ctx.out.print('% Layer type of ' + clash + ' does not match ' + po + ' (routed ports need a routed Port-channel, switchports a switched one)'); return; }
      ctx.modeContext.interfaces.forEach(function (name) {
        var member = tree.interfaces[name];
        if (!tree.interfaces[po]) {
          // A new Port-channel starts from the first member's settings.
          ctx.out.print('Creating a port-channel interface Port-channel ' + ctx.args.group);
          tree.interfaces[po] = modelConfig.defaultPortChannelConfig(ctx.profile);
          tree.interfaces[po].switchport = member.switchport === null ? null : JSON.parse(JSON.stringify(member.switchport)); // a routed port makes a routed Port-channel
          tree.interfaces[po].stp = JSON.parse(JSON.stringify(member.stp));
        }
        member.channel = { group: ctx.args.group, mode: ctx.args.mode };
      });
      modelConfig.syncChannelMembers(tree, po);
      ctx.configChanged('config');
    }
  };
});
