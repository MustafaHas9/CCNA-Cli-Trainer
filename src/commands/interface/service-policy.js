// src/commands/interface/service-policy.js - "service-policy {input|output} NAME": attach a policy-map to a routed port or subinterface. [P4-26]
CT.define('commands/interface/service-policy', ['model/qos'], function (qos) {
  'use strict';

  var SCOPE = { ifKinds: ['routed', 'subif'] };

  return {
    id: 'if.service-policy',
    modes: ['config-if'],
    scope: SCOPE,
    syntax: 'service-policy {input|output}:dir <word:name>',
    help: { 'service-policy': 'Configure QoS Service Policy', input: 'Assign policy-map to the input of an interface', output: 'Assign policy-map to the output of an interface', '<word:name>': 'policy-map name' },
    no: { syntax: 'service-policy {input|output}:dir [<word:name>]' },
    render: {
      section: 'interface',
      order: 46,
      lines: function (ifc) {
        var s = ifc.servicePolicy;
        if (!s) return [];
        var out = [];
        if (s.input) out.push(' service-policy input ' + s.input);
        if (s.output) out.push(' service-policy output ' + s.output);
        return out;
      }
    },
    examples: ['policy-map P\ninterface GigabitEthernet0/0\n service-policy input P\n service-policy output P'],
    run: function (ctx) {
      var dir = ctx.args.dir;
      if (!ctx.negated && !qos.findPolicyMap(ctx.config.qos, ctx.args.name)) { ctx.out.print('Policy map ' + ctx.args.name + ' not configured'); return; }
      ctx.modeContext.interfaces.forEach(function (name) {
        var s = ctx.config.interfaces[name].servicePolicy;
        if (!s) return;
        if (ctx.negated) {
          if (!s[dir]) { ctx.out.print('%No policy-map is attached to ' + dir + ' of this interface'); return; }
          s[dir] = null;
        } else s[dir] = ctx.args.name;
      });
      ctx.configChanged('config');
    }
  };
});