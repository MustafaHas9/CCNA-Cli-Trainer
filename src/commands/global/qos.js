// src/commands/global/qos.js - MQC: "class-map", "policy-map" and the commands of the class-map, policy-map and policy-map class modes. [P4-26]
CT.define('commands/global/qos', ['model/qos'], function (qos) {
  'use strict';

  var SCOPE = { deviceKinds: ['router'] };
  var CM = ['config-cmap'];
  var PM = ['config-pmap'];
  var PMC = ['config-pmap-c'];

  function changed(ctx) { ctx.configChanged('config'); }
  function cmap(ctx) { return qos.findClassMap(ctx.config.qos, ctx.modeContext.classMap); }
  function pclass(ctx) { var p = qos.findPolicyMap(ctx.config.qos, ctx.modeContext.policy); return p.classes.filter(function (c) { return c.name === ctx.modeContext.cls; })[0]; }

  function lines(tree) {
    var out = [];
    if (!tree.qos) return out;
    tree.qos.classMaps.forEach(function (c) {
      if (c.name === 'class-default') return;
      out.push('class-map ' + c.type + ' ' + c.name);
      c.matches.forEach(function (m) { out.push(' match ' + m); });
      out.push('!');
    });
    tree.qos.policyMaps.forEach(function (p) {
      out.push('policy-map ' + p.name);
      p.classes.forEach(function (c) {
        out.push(' class ' + c.name);
        qos.actionKeys(c.actions).forEach(function (k) { out.push('  ' + c.actions[k]); });
      });
      out.push('!');
    });
    return out;
  }

  function addMatch(ctx, text) {
    var c = cmap(ctx);
    c.matches = c.matches.filter(function (m) { return m !== text; });
    if (!ctx.negated) c.matches.push(text);
    changed(ctx);
  }

  function matchSpec(id, syntax, helpExtra, textOf, example) {
    var help = Object.assign({ match: 'classification criteria' }, helpExtra);
    return {
      id: id, modes: CM, syntax: syntax, help: help, no: { syntax: syntax },
      examples: example ? [example] : undefined,
      run: function (ctx) {
        var text = textOf(ctx.args);
        if (text === null) { ctx.out.print('% Invalid DSCP value'); return; }
        addMatch(ctx, text);
      }
    };
  }

  function dscpText(prefix) {
    return function (a) { var list = qos.parseDscpList(a.values); return list ? prefix + 'dscp ' + list.join(' ') : null; };
  }

  // set / police / priority ... : one action per kind, replacing the previous one. "set" keeps one line per field (dscp, ip dscp, ip precedence, cos).
  function action(id, syntax, noSyntax, help, key, textOf, prefix) {
    return {
      id: id, modes: PMC, syntax: syntax, help: help, no: { syntax: noSyntax },
      run: function (ctx) {
        var c = pclass(ctx);
        if (ctx.negated) {
          if (key !== 'set') delete c.actions[key];
          else if (c.actions.set && c.actions.set.indexOf(prefix) === 0) delete c.actions.set;
          changed(ctx);
          return;
        }
        var text = textOf(ctx.args);
        if (text === null) { ctx.out.print('% Invalid DSCP value'); return; }
        if (key === 'priority') delete c.actions.bandwidth;
        if (key === 'bandwidth') delete c.actions.priority;
        c.actions[key] = text;
        changed(ctx);
      }
    };
  }
  var H_CLASS = { 'class-map': 'Configure Class Map', 'match-all': 'Logical-AND all matching statements under this classmap', 'match-any': 'Logical-OR all matching statements under this classmap', '<word:name>': 'class-map name' };

  return [
    {
      id: 'global.class-map', modes: ['global-config'], scope: SCOPE,
      syntax: 'class-map [{match-all|match-any}:type] <word:name>',
      help: H_CLASS,
      no: { syntax: 'class-map [{match-all|match-any}:type] <word:name>' },
      render: { section: 'qos', order: 10, lines: lines },
      examples: ['class-map match-all VOICE\n match dscp ef\nclass-map match-any WEB\n match access-group 101\n match access-group name WEBACL\n match protocol http\n match ip dscp af31\n match ip precedence 5\n match cos 5\n match input-interface GigabitEthernet0/0\n match any\npolicy-map WAN\n class VOICE\n  set dscp ef\n  police cir 128000 bc 4000\n  priority 128\n class WEB\n  bandwidth percent 20\n  set ip precedence 3\n  queue-limit 64\n class class-default\n  fair-queue\n  shape average 1000000\n  bandwidth remaining percent 10\n  set cos 3\n  random-detect\npolicy-map P2\n class VOICE\n  priority percent 10\n class WEB\n  bandwidth 500\n  set ip dscp af21'],
      run: function (ctx) {
        var name = ctx.args.name;
        var list = ctx.config.qos.classMaps;
        if (ctx.negated) { ctx.config.qos.classMaps = list.filter(function (c) { return c.name !== name; }); changed(ctx); return; }
        if (!qos.findClassMap(ctx.config.qos, name)) { list.push({ name: name, type: ctx.args.type || 'match-all', matches: [] }); changed(ctx); }
        ctx.enterMode('config-cmap', { classMap: name, promptSuffix: '(config-cmap)#' });
      }
    },
    {
      id: 'global.policy-map', modes: ['global-config'], scope: SCOPE,
      syntax: 'policy-map <word:name>',
      help: { 'policy-map': 'Configure QoS Policy Map', '<word:name>': 'policy-map name' },
      no: { syntax: 'policy-map <word:name>' },
      run: function (ctx) {
        var name = ctx.args.name;
        if (ctx.negated) { ctx.config.qos.policyMaps = ctx.config.qos.policyMaps.filter(function (p) { return p.name !== name; }); changed(ctx); return; }
        if (!qos.findPolicyMap(ctx.config.qos, name)) { ctx.config.qos.policyMaps.push({ name: name, classes: [] }); changed(ctx); }
        ctx.enterMode('config-pmap', { policy: name });
      }
    },

    matchSpec('cmap.match.any', 'match any', { any: 'Any packets' }, function () { return 'any'; }),
    matchSpec('cmap.match.acl-name', 'match access-group name <word:acl>', { 'access-group': 'Access group', name: 'Named Access List', '<word:acl>': 'Named Access List' }, function (a) { return 'access-group name ' + a.acl; }),
    matchSpec('cmap.match.acl', 'match access-group <number(1-2699):acl>', { 'access-group': 'Access group', '<number(1-2699):acl>': 'Access list index' }, function (a) { return 'access-group ' + a.acl; }),
    matchSpec('cmap.match.dscp', 'match dscp <line:values>', { dscp: 'Match DSCP in IP(v4) and IPv6 packets', '<line:values>': 'Differentiated services codepoint value' }, dscpText('')),
    matchSpec('cmap.match.ip-dscp', 'match ip dscp <line:values>', { ip: 'IP specific values', dscp: 'Match IP DSCP (DiffServ CodePoint)', '<line:values>': 'Differentiated services codepoint value' }, dscpText('ip ')),
    matchSpec('cmap.match.ip-prec', 'match ip precedence <line:values>', { ip: 'IP specific values', precedence: 'Match Precedence in IP packets', '<line:values>': 'IP precedence value' }, function (a) {
      var w = a.values.trim().split(/\s+/);
      return w.length <= 4 && w.every(function (x) { return /^[0-7]$/.test(x); }) ? 'ip precedence ' + w.join(' ') : null;
    }),
    matchSpec('cmap.match.cos', 'match cos <line:values>', { cos: 'IEEE 802.1Q/ISL class of service/user priority values', '<line:values>': 'Specify up to 4 CoS values separated by white-spaces' }, function (a) {
      var w = a.values.trim().split(/\s+/);
      return w.length <= 4 && w.every(function (x) { return /^[0-7]$/.test(x); }) ? 'cos ' + w.join(' ') : null;
    }),
    matchSpec('cmap.match.protocol', 'match protocol <word:name>', { protocol: 'Protocol', '<word:name>': 'Protocol name' }, function (a) { return 'protocol ' + a.name.toLowerCase(); }),
    matchSpec('cmap.match.input', 'match input-interface <interface:if>', { 'input-interface': 'Select an input interface to match', '<interface:if>': 'Interface name' }, function (a) { return 'input-interface ' + a.if; }),
    matchSpec('cmap.match.class', 'match class-map <word:name>', { 'class-map': 'Class map', '<word:name>': 'Class map name' }, function (a) { return 'class-map ' + a.name; }),

    {
      id: 'pmap.class', modes: PM, syntax: 'class <word:name>',
      help: { class: 'policy criteria', '<word:name>': 'class-map name' },
      no: { syntax: 'class <word:name>' },
      run: function (ctx) {
        var p = qos.findPolicyMap(ctx.config.qos, ctx.modeContext.policy);
        var name = ctx.args.name;
        if (ctx.negated) { p.classes = p.classes.filter(function (c) { return c.name !== name; }); changed(ctx); return; }
        if (!qos.findClassMap(ctx.config.qos, name)) ctx.config.qos.classMaps.push({ name: name, type: name === 'class-default' ? 'match-any' : 'match-all', matches: name === 'class-default' ? ['any'] : [] });
        if (!p.classes.some(function (c) { return c.name === name; })) {
          var entry = { name: name, actions: {} };
          if (name === 'class-default') p.classes.push(entry); else p.classes.splice(p.classes.filter(function (c) { return c.name !== 'class-default'; }).length, 0, entry);
          changed(ctx);
        }
        ctx.enterMode('config-pmap-c', { policy: ctx.modeContext.policy, cls: name });
      }
    },

    action('pmap.priority', 'priority <number(8-2000000):kbps>', 'priority [<number(8-2000000):kbps>]', { priority: 'Strict Scheduling Priority for this Class', '<number(8-2000000):kbps>': 'Kilo Bits per second' }, 'priority', function (a) { return 'priority ' + a.kbps; }),
    action('pmap.priority.percent', 'priority percent <number(1-100):pct>', 'priority percent [<number(1-100):pct>]', { priority: 'Strict Scheduling Priority for this Class', percent: '% of total bandwidth', '<number(1-100):pct>': 'Percentage' }, 'priority', function (a) { return 'priority percent ' + a.pct; }),
    action('pmap.bandwidth', 'bandwidth <number(8-10000000):kbps>', 'bandwidth [<number(8-10000000):kbps>]', { bandwidth: 'Bandwidth', '<number(8-10000000):kbps>': 'Kilo Bits per second' }, 'bandwidth', function (a) { return 'bandwidth ' + a.kbps; }),
    action('pmap.bandwidth.percent', 'bandwidth percent <number(1-100):pct>', 'bandwidth percent [<number(1-100):pct>]', { bandwidth: 'Bandwidth', percent: '% of total Bandwidth', '<number(1-100):pct>': 'Percentage' }, 'bandwidth', function (a) { return 'bandwidth percent ' + a.pct; }),
    action('pmap.bandwidth.remaining', 'bandwidth remaining percent <number(1-100):pct>', 'bandwidth remaining percent [<number(1-100):pct>]', { bandwidth: 'Bandwidth', remaining: 'percent of the remaining bandwidth', percent: '% of the remaining Bandwidth', '<number(1-100):pct>': 'Percentage' }, 'bandwidth', function (a) { return 'bandwidth remaining percent ' + a.pct; }),
    action('pmap.police', 'police cir <number(8000-100000000000):bps> [bc <number(1000-512000000):burst>] [conform-action transmit] [exceed-action {drop|transmit}:ex]', 'police cir [<number(8000-100000000000):bps>]', { police: 'Police', cir: 'Committed information rate', '<number(8000-100000000000):bps>': 'Bits per second', bc: 'Conform burst', 'conform-action': 'action when rate is less than conform burst', 'exceed-action': 'action when rate is within conform and conform + exceed burst', transmit: 'transmit packet', drop: 'drop packet', '<number(1000-512000000):burst>': 'Burst bytes' }, 'police', function (a) { return 'police cir ' + a.bps + (a.burst ? ' bc ' + a.burst : '') + ' conform-action transmit exceed-action ' + (a.ex || 'drop'); }),
    action('pmap.shape', 'shape average <number(8000-100000000000):bps>', 'shape average [<number(8000-100000000000):bps>]', { shape: 'Traffic Shaping', average: 'Target Bit Rate', '<number(8000-100000000000):bps>': 'Target Bit Rate (bits/sec)' }, 'shape', function (a) { return 'shape average ' + a.bps; }),
    action('pmap.queue-limit', 'queue-limit <number(1-32768):packets>', 'queue-limit [<number(1-32768):packets>]', { 'queue-limit': 'Queue Max Threshold for Tail Drop', '<number(1-32768):packets>': 'Threshold in packets' }, 'queue-limit', function (a) { return 'queue-limit ' + a.packets; }),
    action('pmap.random-detect', 'random-detect', 'random-detect', { 'random-detect': 'Enable Weighted Random Early Detect (WRED) on an Interface' }, 'random-detect', function () { return 'random-detect'; }),
    action('pmap.fair-queue', 'fair-queue', 'fair-queue', { 'fair-queue': 'Enable Flow-based Fair Queuing in this Class' }, 'fair-queue', function () { return 'fair-queue'; }),
    action('pmap.set.dscp', 'set dscp <word:value>', 'set dscp [<word:value>]', { set: 'Set QoS values', dscp: 'Set DSCP in IP(v4) and IPv6 packets', '<word:value>': 'Differentiated services codepoint value' }, 'set', function (a) { return qos.dscpValue(a.value) === null ? null : 'set dscp ' + a.value.toLowerCase(); }, 'set dscp '),
    action('pmap.set.ip-dscp', 'set ip dscp <word:value>', 'set ip dscp [<word:value>]', { set: 'Set QoS values', ip: 'Set IP specific values', dscp: 'Set IP DSCP (DiffServ CodePoint)', '<word:value>': 'Differentiated services codepoint value' }, 'set', function (a) { return qos.dscpValue(a.value) === null ? null : 'set ip dscp ' + a.value.toLowerCase(); }, 'set ip dscp '),
    action('pmap.set.ip-prec', 'set ip precedence <number(0-7):value>', 'set ip precedence [<number(0-7):value>]', { set: 'Set QoS values', ip: 'Set IP specific values', precedence: 'Set precedence in IP(v4) and IPv6 packets', '<number(0-7):value>': 'Precedence value' }, 'set', function (a) { return 'set ip precedence ' + a.value; }, 'set ip precedence '),
    action('pmap.set.cos', 'set cos <number(0-7):value>', 'set cos [<number(0-7):value>]', { set: 'Set QoS values', cos: 'Set IEEE 802.1Q/ISL class of service/user priority', '<number(0-7):value>': 'Class of service value' }, 'set', function (a) { return 'set cos ' + a.value; }, 'set cos ')  ];
});