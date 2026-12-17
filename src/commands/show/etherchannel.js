// src/commands/show/etherchannel.js — "show etherchannel summary". [P4-07]
CT.define('commands/show/etherchannel', ['util/text', 'model/ifname'], function (text, ifname) {
  'use strict';

  var HEAD = [
    'Flags:  D - down        P - bundled in port-channel',
    '        I - stand-alone s - suspended',
    '        H - Hot-standby (LACP only)',
    '        R - Layer3      S - Layer2',
    '        U - in use      f - failed to allocate aggregator',
    '',
    '        M - not in use, minimum links not met',
    '        u - unsuitable for bundling',
    '        w - waiting to be aggregated',
    '        d - default port',
    '', ''
  ];

  return {
    id: 'show.etherchannel.summary',
    modes: ['user-exec', 'priv-exec'],
    altScope: { etherchannel: { deviceKinds: ['switch'] } },
    syntax: 'show etherchannel summary',
    pipe: true,
    help: { etherchannel: 'Show etherchannel information', summary: 'One-line summary per channel-group' },
    run: function (ctx) {
      var groups = ctx.lab.etherchannel().groups;
      var numbers = Object.keys(groups).map(Number).sort(function (a, b) { return a - b; });
      var up = numbers.filter(function (n) { return groups[n].up; }).length;
      var lines = HEAD.concat([
        'Number of channel-groups in use: ' + numbers.length,
        'Number of aggregators:           ' + up,
        '',
        'Group  Port-channel  Protocol    Ports',
        '------+-------------+-----------+-----------------------------------------------']);
      numbers.forEach(function (n) {
        var g = groups[n];
        var members = g.members.map(function (m) { return ifname.short(m.port, ctx.profile) + '(' + m.state + ')'; }).join('    ');
        lines.push(text.columns([String(n), 'Po' + n + '(' + (g.routed ? 'R' : 'S') + (g.up ? 'U' : 'D') + ')', g.proto || '-'], [7, 16, 10]) + members);
      });
      ctx.out.lines(lines.concat(['']));
    }
  };
});
