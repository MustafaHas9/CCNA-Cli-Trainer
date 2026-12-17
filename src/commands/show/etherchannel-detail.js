// src/commands/show/etherchannel-detail.js — "show etherchannel detail" and "show etherchannel port-channel". [P4-24]
CT.define('commands/show/etherchannel-detail', ['model/ifname'], function (ifname) {
  'use strict';

  var ALT = { etherchannel: { deviceKinds: ['switch'] } };
  var MODES = ['user-exec', 'priv-exec'];
  var HELP = { show: 'Show running system information', etherchannel: 'Show etherchannel information', detail: 'Detail information', 'port-channel': 'Port-channel information' };
  var MODE_NAME = { on: 'On', active: 'Active', passive: 'Passive', desirable: 'Desirable', auto: 'Auto' };

  function numbers(groups) { return Object.keys(groups).map(Number).sort(function (a, b) { return a - b; }); }
  function stateWord(m) { return m.state === 'P' ? 'Up Mstr In-Bndl' : (m.state === 'I' ? 'Up Mstr Stand-alone' : 'Down'); }
  function age() { return '0d:00h:00m:00s'; }

  function detail(ctx) {
    var groups = ctx.lab.etherchannel().groups;
    var lines = ['                Channel-group listing: ', '                ----------------------', ''];
    numbers(groups).forEach(function (n) {
      var g = groups[n];
      lines.push('Group: ' + n + ' ', '----------', 'Group state = ' + (g.routed ? 'L3' : 'L2') + ' ',
        'Ports: ' + g.members.length + '   Maxports = 8', 'Port-channels: 1 Max Port-channels = 1', 'Protocol:   ' + (g.proto || '-'), 'Minimum Links: 0', '',
        '                Ports in the group:', '                -------------------');
      g.members.forEach(function (m) {
        lines.push('Port: ' + ifname.short(m.port, ctx.profile), '------------', '',
          'Port state    = ' + stateWord(m),
          'Channel group = ' + n + '           Mode = ' + MODE_NAME[m.mode] + '          Gcchange = -',
          'Port-channel  = Po' + n + '         GC   =   -             Pseudo port-channel = Po' + n,
          'Protocol      = ' + (g.proto || '-'), '', 'Age of the port in the current state: ' + age(), '');
      });
      lines.push('                Port-channels in the group: ', '                ---------------------------', '',
        'Port-channel: Po' + n + '    (Primary Aggregator)', '', '------------', '',
        'Age of the Port-channel   = ' + age(), 'Logical slot/port   = 2/' + n + '          Number of ports = ' + g.bundled.length, 'HotStandBy port = null',
        'Port state          = Port-channel ' + (g.up ? 'Ag-Inuse' : 'Ag-Not-Inuse'), 'Protocol            =   ' + (g.proto || '-'), 'Port security       = Disabled', '',
        'Ports in the Port-channel: ', '', 'Index   Load   Port     EC state        No of bits', '------+------+------+------------------+-----------');
      g.members.forEach(function (m, i) {
        lines.push('  ' + i + '     00     ' + (ifname.short(m.port, ctx.profile) + '        ').slice(0, 9) + (m.state === 'P' ? MODE_NAME[m.mode] : 'Not bundled') + '          0');
      });
      lines.push('');
    });
    ctx.out.lines(lines);
  }

  function portChannel(ctx) {
    var groups = ctx.lab.etherchannel().groups;
    var lines = ['                Channel-group listing: ', '                ----------------------', ''];
    numbers(groups).forEach(function (n) {
      var g = groups[n];
      lines.push('Group: ' + n + ' ', '----------', 'Port-channels in the group: ', '---------------------------', '',
        'Port-channel: Po' + n + '    (Primary Aggregator)', '', '------------', '',
        'Age of the Port-channel   = ' + age(), 'Logical slot/port   = 2/' + n + '          Number of ports = ' + g.bundled.length, 'Port state          = Port-channel ' + (g.up ? 'Ag-Inuse' : 'Ag-Not-Inuse'),
        'Protocol            =   ' + (g.proto || '-'), 'Port security       = Disabled', '');
    });
    ctx.out.lines(lines);
  }

  return [
    { id: 'show.etherchannel.detail', modes: MODES, altScope: ALT, syntax: 'show etherchannel detail', pipe: true, help: HELP, run: detail },
    { id: 'show.etherchannel.port-channel', modes: MODES, altScope: ALT, syntax: 'show etherchannel port-channel', pipe: true, help: HELP, run: portChannel }
  ];
});