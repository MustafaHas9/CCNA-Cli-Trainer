// src/model/config.js — builds a device's default running-config tree from its profile. [P1-04]
CT.define('model/config', [], function () {
  'use strict';

  function listInterfaceNames(profile) {
    var names = [];
    profile.interfaceTypes.forEach(function (t) {
      if (t.virtual) {
        (t.fixed || []).forEach(function (n) { names.push(n); });
      } else {
        (t.slots || []).forEach(function (slotDef) {
          for (var p = slotDef.ports[0]; p <= slotDef.ports[1]; p++) {
            names.push(t.type + slotDef.slot + '/' + p);
          }
        });
      }
    });
    return names;
  }

  function isSubinterface(name) { return name.indexOf('.') !== -1; }
  function parentOf(name) { return name.split('.')[0]; }

  // The profile's interfaces plus the subinterfaces this config tree has created, each after its parent.
  function interfaceNames(profile, tree) {
    var subs = Object.keys(tree.interfaces).filter(isSubinterface).sort(function (a, b) {
      return Number(a.split('.')[1]) - Number(b.split('.')[1]);
    });
    var out = [];
    listInterfaceNames(profile).forEach(function (name) {
      out.push(name);
      subs.forEach(function (s) { if (parentOf(s) === name) out.push(s); });
    });
    // Port-channels go after the ports and before the SVIs; extra SVIs follow Vlan1 in numeric order.
    var channels = Object.keys(tree.interfaces).filter(function (n) { return isDynamic(n) && !isSvi(n); }).sort(function (a, b) {
      return a.replace(/\d+$/, '') === b.replace(/\d+$/, '') ? numberOf(a) - numberOf(b) : (a < b ? -1 : 1);
    });
    var at = out.length;
    out.forEach(function (n, i) { if (at === out.length && typeDefForName(n, profile).virtual) at = i; });
    var svis = Object.keys(tree.interfaces).filter(isSvi).filter(function (n) { return n !== 'Vlan1'; }).sort(function (a, b) { return numberOf(a) - numberOf(b); });
    return out.slice(0, at).concat(channels, out.slice(at), svis);
  }

  function isPortChannel(name) { return name.indexOf('Port-channel') === 0; }
  function isLoopback(name) { return name.indexOf('Loopback') === 0; }
  function isSvi(name) { return /^Vlan\d+$/.test(name); }
  // Interfaces created by the user rather than listed in the profile (Vlan1 is always there).
  function isDynamic(name) { return isPortChannel(name) || isLoopback(name) || (isSvi(name) && name !== 'Vlan1'); }
  // Can this device forward IP packets right now? Routers always; a multilayer switch once "ip routing" is on.
  function canRoute(device) { return device.profile.kind === 'router' || !!(device.profile.l3 && device.running.ipRouting); }
  function numberOf(name) { return parseInt(name.replace(/^\D+/, ''), 10); }
  function groupOf(name) { return numberOf(name); }

  // The access lists applied to an interface, by name; null = none.
  function defaultAccessGroup() { return { in: null, out: null }; }

  function defaultOspf() { return { cost: null, priority: 1, hello: null, dead: null, network: null, area: null, pid: null }; }

  function defaultLoopbackConfig() {
    var cfg = defaultInterfaceConfig(null);
    cfg.ospf = defaultOspf();
    cfg.ipv6 = defaultIpv6();
    cfg.ospf3 = defaultOspf3();
    return cfg;
  }

  function defaultSwitchport() { return { mode: null, accessVlan: 1, nativeVlan: 1, allowed: null }; }
  // HSRP: version 1 or 2, groups { number: { ip, priority, preempt, delay, hello, hold, auth, name, tracks: [{ id, decrement }] } }.
  function defaultHsrp() { return { version: 1, groups: {} }; }
  // VRRP and GLBP: groups { number: {...} } (commands/interface/vrrp.js and glbp.js define the fields).
  function defaultFhrp() { return { groups: {} }; }
  // IPv6 on an interface: enabled (ipv6 enable), addresses [{ addr, len, eui64, linkLocal }], autoconfig (SLAAC) false | { defaultRoute }.
  function defaultOspf3() { return { pid: null, area: null, cost: null, priority: 1, hello: null, dead: null, network: null }; }
  function defaultIpv6() { return { enabled: false, addresses: [], autoconfig: false }; }
  // PortFast in effect on a switchport (explicit, or the global default on an access port) and the BPDU filter that goes with it.
  function portfastOn(running, ifc) { return !!(ifc.stp.portfast || (running.stp.portfastDefault && ifc.switchport && ifc.switchport.mode === 'access')); }
  function bpduFilterOn(running, ifc) { return ifc.stp.bpdufilter === null ? !!(running.stp.bpdufilterDefault && portfastOn(running, ifc)) : ifc.stp.bpdufilter; }
  function defaultSpanningTree() { return { cost: null, priority: 128, portfast: false, bpduguard: null, guard: null, bpdufilter: null }; } // bpduguard: null = follow the global default
  // Port security: macs [{ mac, sticky }] are the configured (static) and sticky addresses; aging.time in minutes (0 = never).
  function defaultPortSec() { return { enabled: false, max: 1, violation: 'shutdown', sticky: false, macs: [], aging: { time: 0, type: 'absolute' } }; }

  function defaultPortChannelConfig(profile) {
    var cfg = defaultInterfaceConfig(null);
    cfg.switchport = defaultSwitchport();
    cfg.stp = defaultSpanningTree();
    return profile && profile.l3 ? addRoutedFields(cfg) : cfg; // a multilayer switch's Port-channel can become routed
  }

  // A Port-channel's switchport and spanning tree settings are pushed onto its member ports.
  function syncChannelMembers(tree, poName) {
    var po = tree.interfaces[poName];
    var group = groupOf(poName);
    Object.keys(tree.interfaces).forEach(function (name) {
      var ifc = tree.interfaces[name];
      if (!ifc.channel || ifc.channel.group !== group) return;
      ifc.switchport = JSON.parse(JSON.stringify(po.switchport));
      ifc.stp = JSON.parse(JSON.stringify(po.stp));
    });
  }

  function defaultSubinterfaceConfig() {
    var cfg = defaultInterfaceConfig(null);
    cfg.encapsulation = null; // { vlan, native }
    cfg.servicePolicy = { input: null, output: null }; cfg.bandwidth = null; cfg.delay = null;
    cfg.ospf = defaultOspf();
    cfg.accessGroup = defaultAccessGroup();
    cfg.nat = null;
    cfg.hsrp = defaultHsrp(); cfg.vrrp = defaultFhrp(); cfg.glbp = defaultFhrp();
    cfg.ipv6 = defaultIpv6();
    cfg.ospf3 = defaultOspf3();
    return cfg;
  }

  function typeDefForName(name, profile) {
    var found = null;
    profile.interfaceTypes.forEach(function (t) {
      if (name.indexOf(t.type) === 0 && (!found || t.type.length > found.type.length)) found = t;
    });
    return found;
  }

  // What the selected interfaces have in common, for command scoping (ARCH §5): their kinds, and the
  // speeds every one of them supports. Empty names (not in an interface mode) -> null.
  function interfaceScope(names, profile, running) {
    if (!names || !names.length) return null;
    var kinds = [];
    var speeds = null;
    names.forEach(function (name) {
      var def = typeDefForName(name, profile);
      if (!def) return;
      var kind = isSubinterface(name) ? 'subif' : def.kind;
      // A multilayer switch port that is not a switchport is a routed port.
      if ((kind === 'l2' || kind === 'pchan') && running && running.interfaces[name] && !running.interfaces[name].switchport) kind = 'routed';
      if (kinds.indexOf(kind) === -1) kinds.push(kind);
      var own = def.speeds || [];
      speeds = speeds === null ? own.slice() : speeds.filter(function (s) { return own.indexOf(s) !== -1; });
    });
    return { ifKinds: kinds, ifSpeeds: speeds || [] };
  }

  // A multilayer switch gives every port, SVI and port-channel the layer 3 settings a router interface has.
  function addRoutedFields(cfg) {
    cfg.ospf = defaultOspf();
    cfg.accessGroup = defaultAccessGroup();
    cfg.nat = null;
    cfg.dhcp = { client: false, helpers: [] };
    cfg.hsrp = defaultHsrp(); cfg.vrrp = defaultFhrp(); cfg.glbp = defaultFhrp();
    cfg.ipv6 = defaultIpv6();
    cfg.ospf3 = defaultOspf3();
    cfg.servicePolicy = { input: null, output: null }; cfg.bandwidth = null; cfg.delay = null;
    cfg.bandwidth = null; cfg.delay = null;
    return cfg;
  }

  // A new SVI (interface vlan N) on a switch.
  function defaultSviConfig(profile, name) {
    var cfg = defaultInterfaceConfig(typeDefForName(name, profile));
    return profile.l3 ? addRoutedFields(cfg) : cfg;
  }

  function defaultInterfaceConfig(typeDef) {
    var cfg = {
      shutdown: !!(typeDef && typeDef.defaultShutdown),
      description: null,
      ip: null,
      speed: 'auto',
      duplex: 'auto',
      cdp: true,
      lldp: { transmit: true, receive: true }
    };
    if (typeDef && (typeDef.kind === 'routed' || typeDef.kind === 'loopback')) cfg.ospf = defaultOspf();
    if (typeDef && typeDef.kind === 'routed') { cfg.accessGroup = defaultAccessGroup(); cfg.nat = null; cfg.dhcp = { client: false, helpers: [] }; cfg.hsrp = defaultHsrp(); cfg.vrrp = defaultFhrp(); cfg.glbp = defaultFhrp(); cfg.servicePolicy = { input: null, output: null }; cfg.bandwidth = null; cfg.delay = null; } // nat: 'inside' | 'outside'
    if (typeDef && (typeDef.kind === 'routed' || typeDef.kind === 'loopback')) cfg.ipv6 = defaultIpv6();
    if (typeDef && (typeDef.kind === 'routed' || typeDef.kind === 'loopback')) cfg.ospf3 = defaultOspf3();
    return cfg;
  }

  function defaultLineConfig(profile, lineKey) {
    var lineDefaults = (profile.lineDefaults && profile.lineDefaults[lineKey]) || {};
    return {
      password: null,
      accessClass: { in: null, out: null },
      login: !!lineDefaults.login,
      loginLocal: false,
      loginAuth: null, // login authentication <list> (with aaa new-model)
      transport: null, // null = the IOS default (all); otherwise ['telnet', 'ssh'] | ['none'] ...
      execTimeout: [10, 0],
      loggingSynchronous: false
    };
  }

  function createDefaultTree(profile) {
    var tree = {
      hostname: profile.defaultHostname,
      service: { passwordEncryption: false },
      enable: { secret: null, password: null },
      ip: { domainLookup: true, domainName: null, sshVersion: null },
      aaa: { newModel: false, lists: [], tacacs: [], radius: [] }, // lists: { kind, type, level, name, record, methods }; tacacs/radius: named servers (model/aaa.js)
      users: [], // { name, privilege, kind: 'secret'|'password', enc: 0|5|7, value }
      banner: { motd: null, login: null, exec: null },
      logging: { hosts: [], buffered: null, console: null, trap: null, monitor: null },
      ntp: { servers: [], master: null },
      snmp: { communities: [], location: null, contact: null, hosts: [], traps: false },
      cdp: { run: true, timer: 60, holdtime: 180 },
      lldp: { run: false, timer: 30, holdtime: 120, reinit: 2 }, // LLDP is off until "lldp run" (unlike CDP)
      interfaces: {},
      lines: {}
    };
    if (profile.kind === 'switch') {
      tree.ip.defaultGateway = null;
      // DHCP snooping: enabled, vlans [id], option82 (insertion of option 82; 'no ip dhcp snooping information option' turns it off).
      tree.snooping = { enabled: false, vlans: [], option82: true };
      tree.arpInspect = { vlans: [] }; // Dynamic ARP Inspection: VLANs where it is on
      tree.errdisable = { recovery: [], interval: 300 }; // recovery: causes that heal themselves
      tree.stp = { mode: 'pvst', priority: {}, portfastDefault: false, bpduguardDefault: false, bpdufilterDefault: false, loopguardDefault: false }; // priority: VLAN id -> configured bridge priority
    }
    if (profile.l3) tree.ipRouting = false; // ip routing: the switch forwards packets between its routed interfaces and SVIs
    if (profile.kind === 'router' || profile.l3) {
      tree.ip.routes = [];
      // OSPF: { pid, routerId, networks: [{ network, wildcard, area }], passive: [], passiveDefault, nonPassive: [], defaultOriginate, refBw }
      tree.ospf = null;
      // Access lists: [{ name, type: 'standard'|'extended', entries: [...] }] (model/acl.js).
      tree.acls = [];
      // NAT: pools [{ name, start, end, mask }], static [{ local, global }], rules [{ acl, pool | interface, overload }].
      tree.nat = { pools: [], static: [], rules: [] };
      // Object tracking for HSRP: [{ id, iface }] (interface line-protocol).
      tree.tracks = [];
      // IPv6: unicastRouting, routes [{ prefix, len, next, iface, ad }] ('2001:DB8::' and a next hop or interface).
      tree.ipv6 = { unicastRouting: false, routes: [] };
      // OSPFv3 (ipv6 router ospf): { pid, routerId, passive: [], passiveDefault, nonPassive: [], defaultOriginate, refBw } or null.
      tree.ospfv3 = null;
      // DHCP server: excluded [{ low, high }], pools [{ name, network, mask, routers: [], dns: [], domain, lease: { days, hours, minutes } | 'infinite' | null }].
      tree.dhcp = { excluded: [], pools: [] };
      // QoS (MQC): classMaps [{ name, type: 'match-all'|'match-any', matches: [text] }], policyMaps [{ name, classes: [{ name, actions: { key: text } }] }].
      tree.qos = { classMaps: [], policyMaps: [] };
      // EIGRP (classic): { as, routerId, networks: [{ network, wildcard|null }], passive: [], passiveDefault, nonPassive: [], autoSummary, maxPaths, variance } or null.
      tree.eigrp = null;
      // BGP: { as, routerId, neighbors: [{ ip, remoteAs, updateSource, nextHopSelf, shutdown, description, multihop }], networks: [{ network, mask }] } or null.
      tree.bgp = null;
    }

    listInterfaceNames(profile).forEach(function (name) {
      var def = typeDefForName(name, profile);
      tree.interfaces[name] = defaultInterfaceConfig(def);
      if (profile.l3) addRoutedFields(tree.interfaces[name]);
      // mode null is the 2960 default, dynamic auto; allowed null means every VLAN.
      if (def && def.kind === 'l2') tree.interfaces[name].switchport = defaultSwitchport();
      if (def && def.kind === 'l2') tree.interfaces[name].channel = null; // { group, mode }
      if (def && def.kind === 'l2') tree.interfaces[name].stp = defaultSpanningTree();
      if (def && def.kind === 'l2') tree.interfaces[name].portSec = defaultPortSec();
      if (def && def.kind === 'l2') tree.interfaces[name].storm = { broadcast: null, multicast: null, unicast: null, action: null }; // each kind: { level, lower } (lower may be null)
      if (def && def.kind === 'l2') tree.interfaces[name].snoop = { trust: false, rate: null, arpTrust: false };
    });

    (profile.lineBlocks || []).forEach(function (lineKey) {
      tree.lines[lineKey] = defaultLineConfig(profile, lineKey);
    });

    return tree;
  }

  return {
    listInterfaceNames: listInterfaceNames,
    interfaceNames: interfaceNames,
    isPortChannel: isPortChannel,
    isLoopback: isLoopback,
    isSvi: isSvi, portfastOn: portfastOn, bpduFilterOn: bpduFilterOn,
    defaultSwitchport: defaultSwitchport,
    canRoute: canRoute,
    defaultSviConfig: defaultSviConfig,
    isDynamic: isDynamic,
    numberOf: numberOf,
    defaultLoopbackConfig: defaultLoopbackConfig,
    groupOf: groupOf,
    defaultPortChannelConfig: defaultPortChannelConfig,
    syncChannelMembers: syncChannelMembers,
    isSubinterface: isSubinterface,
    parentOf: parentOf,
    defaultSubinterfaceConfig: defaultSubinterfaceConfig,
    typeDefForName: typeDefForName,
    interfaceScope: interfaceScope,
    defaultInterfaceConfig: defaultInterfaceConfig,
    defaultPortSec: defaultPortSec,
    defaultLineConfig: defaultLineConfig,
    createDefaultTree: createDefaultTree
  };
});
