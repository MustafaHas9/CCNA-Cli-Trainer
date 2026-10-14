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

  function typeDefForName(name, profile) {
    var found = null;
    profile.interfaceTypes.forEach(function (t) {
      if (name.indexOf(t.type) === 0 && (!found || t.type.length > found.type.length)) found = t;
    });
    return found;
  }

  function defaultInterfaceConfig(typeDef) {
    return {
      shutdown: !!(typeDef && typeDef.defaultShutdown),
      description: null,
      ip: null,
      speed: 'auto',
      duplex: 'auto',
      cdp: true
    };
  }

  function defaultLineConfig(profile, lineKey) {
    var lineDefaults = (profile.lineDefaults && profile.lineDefaults[lineKey]) || {};
    return {
      password: null,
      login: !!lineDefaults.login,
      execTimeout: [10, 0],
      loggingSynchronous: false
    };
  }

  function createDefaultTree(profile) {
    var tree = {
      hostname: profile.defaultHostname,
      service: { passwordEncryption: false },
      enable: { secret: null, password: null },
      ip: { domainLookup: true },
      cdp: { run: true, timer: 60, holdtime: 180 },
      interfaces: {},
      lines: {}
    };
    if (profile.kind === 'switch') tree.ip.defaultGateway = null;

    listInterfaceNames(profile).forEach(function (name) {
      tree.interfaces[name] = defaultInterfaceConfig(typeDefForName(name, profile));
    });

    (profile.lineBlocks || []).forEach(function (lineKey) {
      tree.lines[lineKey] = defaultLineConfig(profile, lineKey);
    });

    return tree;
  }

  return {
    listInterfaceNames: listInterfaceNames,
    typeDefForName: typeDefForName,
    defaultInterfaceConfig: defaultInterfaceConfig,
    defaultLineConfig: defaultLineConfig,
    createDefaultTree: createDefaultTree
  };
});
