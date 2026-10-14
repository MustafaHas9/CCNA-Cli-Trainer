// tests/fixtures/mini-registry.js — a small, hand-built spec/mode/param set for engine unit tests. [P1-05]
CT.define('tests/fixtures/mini-registry', [], function () {
  'use strict';

  function modes() {
    return {
      'user-exec': { id: 'user-exec', level: 'exec', promptSuffix: '>', parent: null, fallbackTo: null, helpHeader: 'Exec commands:' },
      'priv-exec': { id: 'priv-exec', level: 'exec', promptSuffix: '#', parent: null, fallbackTo: null, helpHeader: 'Exec commands:' },
      'global-config': { id: 'global-config', level: 'config', promptSuffix: '(config)#', parent: 'priv-exec', fallbackTo: null, helpHeader: 'Configure commands:' },
      'config-if': { id: 'config-if', level: 'config', promptSuffix: '(config-if)#', parent: 'global-config', fallbackTo: 'global-config', helpHeader: 'Interface configuration commands:' }
    };
  }

  function paramTypes() {
    return {
      ipv4: { name: 'ipv4', label: function () { return 'A.B.C.D'; }, match: function (tokens, i) {
        var t = tokens[i];
        if (!t) return { ok: false, column: null };
        if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(t.text)) return { ok: false, column: t.start };
        return { ok: true, consumed: 1, value: t.text };
      } },
      word: { name: 'word', label: function () { return 'WORD'; }, match: function (tokens, i) {
        var t = tokens[i];
        if (!t) return { ok: false, column: null };
        return { ok: true, consumed: 1, value: t.text };
      } }
    };
  }

  // A small but representative command set: shared "show ip" prefix, a config command with
  // abbreviation-prone siblings (interfaces/ip/ipv6-like), hostname, and an interface command.
  function specs() {
    return [
      { id: 'show.prefix', helpOnly: true, modes: ['user-exec', 'priv-exec'], help: { show: 'Show running system information' } },
      { id: 'show.ip.interface.brief', modes: ['user-exec', 'priv-exec'],
        syntax: 'show ip interface brief',
        help: { ip: 'IP information', interface: 'IP interface status and configuration', brief: 'Brief summary of IP status and configuration' } },
      { id: 'show.ip.other', modes: ['user-exec', 'priv-exec'],
        syntax: 'show ip other',
        help: { ip: 'IP information', other: 'Some other IP thing' } },
      { id: 'show.interfaces', modes: ['user-exec', 'priv-exec'],
        syntax: 'show interfaces',
        help: { interfaces: 'Interface status and configuration' } },
      { id: 'show.version', modes: ['user-exec', 'priv-exec'],
        syntax: 'show version',
        pipe: true,
        help: { version: 'System hardware and software status' } },
      { id: 'exec.ssh', modes: ['user-exec', 'priv-exec'],
        syntax: 'ssh',
        help: { ssh: 'Open a secure shell client connection' } },
      { id: 'priv.configure', modes: ['priv-exec'],
        syntax: 'configure terminal',
        help: { configure: 'Enter configuration mode', terminal: 'Configure from the terminal' } },
      { id: 'global.hostname', modes: ['global-config'],
        syntax: 'hostname <word:name>',
        help: { hostname: "Set system's network name", '<word:name>': "This system's network name" } },
      { id: 'global.interface', modes: ['global-config'],
        syntax: 'interface <word:if>',
        help: { interface: 'Select an interface to configure', '<word:if>': 'Interface name' } },
      { id: 'if.shutdown', modes: ['config-if'],
        syntax: 'shutdown',
        no: { syntax: 'shutdown' },
        help: { shutdown: 'Shutdown the selected interface' } },
      { id: 'if.speed', modes: ['config-if'],
        syntax: 'speed {10|100|1000|auto}:speed',
        help: { speed: 'Configure speed operation.', '10': 'Force 10 Mbps operation', '100': 'Force 100 Mbps operation', '1000': 'Force 1000 Mbps operation', auto: 'Enable AUTO speed configuration' } },
      { id: 'if.ip-address', modes: ['config-if'],
        syntax: 'ip address <ipv4:ip> <ipv4:mask>',
        help: { ip: 'Interface Internet Protocol config commands', address: 'Set the IP address of an interface', '<ipv4:ip>': 'IP address', '<ipv4:mask>': 'IP subnet mask' } }
    ];
  }

  return { modes: modes, paramTypes: paramTypes, specs: specs };
});
