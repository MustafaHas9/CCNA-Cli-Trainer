// src/commands/show/lldp.js — "show lldp", "show lldp neighbors [detail]" and "show lldp interface [name]".
CT.define('commands/show/lldp', ['util/text', 'model/config'], function (text, modelConfig) {
  'use strict';

  var MODES = ['user-exec', 'priv-exec'];
  var NOT_ENABLED = '% LLDP is not enabled';

  function help(extra) {
    var h = { lldp: 'LLDP information' };
    Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }

  function neighborRows(entries) {
    var lines = [
      'Capability codes:',
      '    (R) Router, (B) Bridge, (T) Telephone, (C) DOCSIS Cable Device',
      '    (W) WLAN Access Point, (P) Repeater, (S) Station, (O) Other',
      '',
      'Device ID           Local Intf     Hold-time  Capability      Port ID'
    ];
    entries.forEach(function (e) {
      lines.push(text.columns([e.deviceName, e.localShort, String(e.holdtime), e.capabilities.join(',')], [20, 15, 11, 16]) + e.portShort);
    });
    lines.push('', 'Total entries displayed: ' + entries.length);
    return lines;
  }

  function detailLines(entries) {
    var lines = [];
    entries.forEach(function (e) {
      lines.push('------------------------------------------------',
        'Local Intf: ' + e.localShort,
        'Chassis id: ' + e.chassisId,
        'Port id: ' + e.portShort,
        'Port Description: ' + e.port,
        'System Name: ' + e.deviceName,
        '',
        'System Description: ');
      e.versionLines.forEach(function (l) { lines.push(l); });
      lines.push('',
        'Time remaining: ' + e.holdtime + ' seconds',
        'System Capabilities: ' + e.capabilities.join(','),
        'Enabled Capabilities: ' + e.enabledCapabilities.join(','),
        'Management Addresses - not advertised',
        'Auto Negotiation - supported, enabled',
        'Physical media capabilities:',
        '    100base-TX(FD)', '    100base-TX(HD)', '    10base-T(FD)', '    10base-T(HD)',
        'Media Attachment Unit type: 16',
        'Vlan ID: - not advertised', '');
    });
    lines.push('Total entries displayed: ' + entries.length);
    return lines;
  }

  function interfaceLines(ctx, names) {
    var out = [];
    names.forEach(function (name, i) {
      var l = ctx.config.interfaces[name].lldp;
      if (i > 0) out.push('');
      out.push(name + ':',
        '    Tx: ' + (l.transmit ? 'enabled' : 'disabled'),
        '    Rx: ' + (l.receive ? 'enabled' : 'disabled'),
        '    Tx state: ' + (l.transmit ? 'IDLE' : 'INIT'),
        '    Rx state: ' + (l.receive ? 'WAIT FOR FRAME' : 'INIT'));
    });
    return out;
  }

  return [
    {
      id: 'show.lldp',
      modes: MODES,
      syntax: 'show lldp',
      pipe: true,
      help: help({}),
      run: function (ctx) {
        var l = ctx.config.lldp;
        if (!l.run) { ctx.out.print(NOT_ENABLED); return; }
        ctx.out.lines([
          '',
          'Global LLDP Information:',
          '    Status: ACTIVE',
          '    LLDP advertisements are sent every ' + l.timer + ' seconds',
          '    LLDP hold time advertised is ' + l.holdtime + ' seconds',
          '    LLDP interface reinitialisation delay is ' + l.reinit + ' seconds'
        ]);
      }
    },
    {
      id: 'show.lldp.neighbors',
      modes: MODES,
      syntax: 'show lldp neighbors',
      pipe: true,
      help: help({ neighbors: 'LLDP neighbor entries' }),
      run: function (ctx) {
        if (!ctx.config.lldp.run) { ctx.out.print(NOT_ENABLED); return; }
        ctx.out.lines(neighborRows(ctx.lab.lldpNeighbors()));
      }
    },
    {
      id: 'show.lldp.neighbors.detail',
      modes: MODES,
      syntax: 'show lldp neighbors detail',
      pipe: true,
      help: help({ neighbors: 'LLDP neighbor entries', detail: 'Show detailed information' }),
      run: function (ctx) {
        if (!ctx.config.lldp.run) { ctx.out.print(NOT_ENABLED); return; }
        ctx.out.lines(detailLines(ctx.lab.lldpNeighbors()));
      }
    },
    {
      id: 'show.lldp.interface',
      modes: MODES,
      syntax: 'show lldp interface [<interface:if>]',
      pipe: true,
      help: help({ interface: 'LLDP interface status and configuration', '<interface:if>': 'Interface name' }),
      run: function (ctx) {
        if (!ctx.config.lldp.run) { ctx.out.print(NOT_ENABLED); return; }
        var names = ctx.args.if ? [ctx.args.if] : modelConfig.interfaceNames(ctx.profile, ctx.config).filter(function (n) { return !!ctx.config.interfaces[n].lldp && !modelConfig.isDynamic(n) && n !== 'Vlan1'; });
        ctx.out.lines(interfaceLines(ctx, names));
      }
    }
  ];
});
