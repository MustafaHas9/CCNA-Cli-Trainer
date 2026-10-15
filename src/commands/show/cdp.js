// src/commands/show/cdp.js — "show cdp", "show cdp neighbors" and "... detail" (IOS-BEHAVIOR §14.8). [P2-07]
CT.define('commands/show/cdp', ['util/text'], function (text) {
  'use strict';

  var MODES = ['user-exec', 'priv-exec'];
  var NOT_ENABLED = '% CDP is not enabled';

  function help(extra) {
    var h = { cdp: 'CDP information' };
    Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }

  function neighborRows(entries) {
    var widths = [13, 17, 15, 8, 12];
    var lines = [
      'Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge',
      '                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone',
      'Device ID    Local Intrfce   Holdtme    Capability   Platform    Port ID'
    ];
    entries.forEach(function (e) {
      lines.push(text.columns([e.deviceName, e.localCdpShort, String(e.holdtime), e.capability, e.platform], widths) + e.portCdpShort);
    });
    return lines;
  }

  function detailLines(entries) {
    var lines = [];
    entries.forEach(function (e, i) {
      if (i > 0) lines.push('');
      lines.push('-------------------------', 'Device ID: ' + e.deviceName, 'Entry address(es): ');
      if (e.ip) lines.push('  IP address : ' + e.ip);
      lines.push('Platform: ' + e.platformDetail + ', Capabilities: ' + e.capabilityName);
      lines.push('Interface: ' + e.localPort + ', Port ID (outgoing port): ' + e.port);
      lines.push('Holdtime: ' + e.holdtime, '', 'Version :');
      e.versionLines.forEach(function (l) { lines.push(l); });
      lines.push('', 'advertisement version: 2', 'Duplex: ' + e.duplex, '');
    });
    return lines;
  }

  return [
    {
      id: 'show.cdp',
      modes: MODES,
      syntax: 'show cdp',
      pipe: true,
      help: help({}),
      run: function (ctx) {
        if (!ctx.config.cdp.run) { ctx.out.print(NOT_ENABLED); return; }
        ctx.out.lines([
          'Global CDP information:',
          '    Sending CDP packets every ' + ctx.config.cdp.timer + ' seconds',
          '    Sending a holdtime value of ' + ctx.config.cdp.holdtime + ' seconds',
          '    Sending CDPv2 advertisements is enabled'
        ]);
      }
    },
    {
      id: 'show.cdp.neighbors',
      modes: MODES,
      syntax: 'show cdp neighbors',
      pipe: true,
      help: help({ neighbors: 'CDP neighbor entries' }),
      run: function (ctx) {
        if (!ctx.config.cdp.run) { ctx.out.print(NOT_ENABLED); return; }
        ctx.out.lines(neighborRows(ctx.lab.cdpNeighbors()));
      }
    },
    {
      id: 'show.cdp.neighbors.detail',
      modes: MODES,
      syntax: 'show cdp neighbors detail',
      pipe: true,
      help: help({ neighbors: 'CDP neighbor entries', detail: 'Show detailed information' }),
      run: function (ctx) {
        if (!ctx.config.cdp.run) { ctx.out.print(NOT_ENABLED); return; }
        ctx.out.lines(detailLines(ctx.lab.cdpNeighbors()));
      }
    }
  ];
});
