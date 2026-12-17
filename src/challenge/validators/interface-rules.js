// src/challenge/validators/interface-rules.js — interface address, description, admin, state, speed/duplex rules (ARCH §8.3). [P3-02]
CT.define('challenge/validators/interface-rules', ['model/config'], function (modelConfig) {
  'use strict';

  // The interface a check names, in any spelling. -> { name, cfg, state } or null.
  function target(view, p) {
    var name = view.iface(p.device, p.interface);
    var cfg = name && view.config(p.device).interfaces[name];
    if (!cfg) return null;
    return { name: name, cfg: cfg, state: view.derived(p.device)[name] };
  }

  function label(p, text) { return p.device + ' ' + p.interface + ' ' + text; }
  function missing() { return { pass: false, detail: 'no such interface' }; }

  return [
    {
      rule: 'interface.ip',
      params: { device: 'role', interface: 'string', ip: 'ip', mask: 'ip' },
      describe: function (p) { return label(p, 'is ' + p.ip + ' ' + p.mask); },
      check: function (view, p) {
        var t = target(view, p);
        if (!t) return missing();
        var ip = t.cfg.ip;
        if (!ip) return { pass: false, detail: 'no IP address' };
        return { pass: ip.address === p.ip && ip.mask === p.mask, detail: 'address is ' + ip.address + ' ' + ip.mask };
      }
    },
    {
      rule: 'interface.noIp',
      params: { device: 'role', interface: 'string' },
      describe: function (p) { return label(p, 'has no IP address'); },
      check: function (view, p) {
        var t = target(view, p);
        if (!t) return missing();
        return { pass: !t.cfg.ip, detail: t.cfg.ip ? 'address is ' + t.cfg.ip.address : 'no IP address' };
      }
    },
    {
      rule: 'interface.description',
      params: { device: 'role', interface: 'string', 'equals?': 'string', 'contains?': 'string' },
      describe: function (p) { return label(p, p.equals !== undefined ? 'is described as "' + p.equals + '"' : 'description contains "' + p.contains + '"'); },
      check: function (view, p) {
        var t = target(view, p);
        if (!t) return missing();
        var text = t.cfg.description || '';
        var pass = p.equals !== undefined ? text === p.equals : text.indexOf(p.contains) !== -1;
        return { pass: pass, detail: text ? 'description is "' + text + '"' : 'no description' };
      }
    },
    {
      rule: 'interface.admin',
      params: { device: 'role', interface: 'string', shutdown: 'bool' },
      describe: function (p) { return label(p, p.shutdown ? 'is shut down' : 'is enabled'); },
      check: function (view, p) {
        var t = target(view, p);
        if (!t) return missing();
        return { pass: !!t.cfg.shutdown === p.shutdown, detail: t.cfg.shutdown ? 'shut down' : 'not shut down' };
      }
    },
    {
      rule: 'interface.state',
      params: { device: 'role', interface: 'string', status: 'string', protocol: 'string' },
      describe: function (p) { return label(p, 'is ' + p.status + '/' + p.protocol); },
      check: function (view, p) {
        var t = target(view, p);
        if (!t) return missing();
        return { pass: t.state.status === p.status && t.state.protocol === p.protocol, detail: 'state is ' + t.state.status + '/' + t.state.protocol };
      }
    },
    {
      rule: 'interface.speed',
      params: { device: 'role', interface: 'string', value: 'string' },
      describe: function (p) { return label(p, 'speed is ' + p.value); },
      check: function (view, p) {
        var t = target(view, p);
        if (!t) return missing();
        return { pass: String(t.cfg.speed) === String(p.value), detail: 'speed is ' + t.cfg.speed };
      }
    },
    {
      rule: 'interface.duplex',
      params: { device: 'role', interface: 'string', value: 'string' },
      describe: function (p) { return label(p, 'duplex is ' + p.value); },
      check: function (view, p) {
        var t = target(view, p);
        if (!t) return missing();
        return { pass: t.cfg.duplex === p.value, detail: 'duplex is ' + t.cfg.duplex };
      }
    },
    {
      rule: 'interface.oper',
      params: { device: 'role', interface: 'string', 'speed?': 'int', 'duplex?': 'string' },
      describe: function (p) {
        return label(p, 'runs at ' + (p.speed !== undefined ? p.speed : 'any speed') + (p.duplex ? ' ' + p.duplex + ' duplex' : ''));
      },
      check: function (view, p) {
        var t = target(view, p);
        if (!t) return missing();
        if (!t.state.oper) return { pass: false, detail: 'the link is not up' };
        var ok = (p.speed === undefined || t.state.oper.speed === p.speed) && (p.duplex === undefined || t.state.oper.duplex === p.duplex);
        return { pass: ok, detail: 'running ' + t.state.oper.speed + ' ' + t.state.oper.duplex };
      }
    },
    {
      rule: 'interfaces.shutdownAllExcept',
      params: { device: 'role', except: 'strings' },
      describe: function (p) { return p.device + ' has every other port shut down'; },
      check: function (view, p) {
        var keep = p.except.map(function (n) { return view.iface(p.device, n); });
        var profile = view.profile(p.device);
        var open = modelConfig.listInterfaceNames(profile).filter(function (name) {
          return !modelConfig.typeDefForName(name, profile).virtual && keep.indexOf(name) === -1 && !view.config(p.device).interfaces[name].shutdown;
        });
        return { pass: open.length === 0, detail: open.length ? open.length + ' other port(s) still enabled, e.g. ' + open[0] : 'all other ports shut down' };
      }
    }
  ];
});
