// src/boot/loader.js — tiny AMD-style module system with layer enforcement. [P1-01]
(function (globalRoot) {
  'use strict';

  var LAYER_DEPS = {
    util: ['util'],
    model: ['util', 'model'],
    devices: ['util', 'model'],
    modes: [],
    paramtypes: ['util', 'model'],
    engine: ['util', 'model', 'engine'],
    sim: ['util', 'model', 'sim'],
    commands: ['util', 'model', 'commands'],
    challenge: ['util', 'model', 'sim', 'engine', 'challenge'],
    content: [],
    store: ['util', 'model', 'store'],
    ui: ['util', 'ui'],
    boot: ['app'],
    app: ['util', 'model', 'devices', 'modes', 'paramtypes', 'engine', 'sim', 'commands', 'challenge', 'content', 'store', 'ui', 'app'],
    tests: ['util', 'model', 'devices', 'modes', 'paramtypes', 'engine', 'sim', 'commands', 'challenge', 'content', 'store', 'ui', 'app', 'tests']
  };

  function ModuleError(message) {
    var e = new Error(message);
    e.name = 'ModuleError';
    return e;
  }

  function layerOf(id) { return id.split('/')[0]; }

  function layerAllowed(fromId, toId) {
    var fromLayer = layerOf(fromId);
    var toLayer = layerOf(toId);
    var allowed = LAYER_DEPS[fromLayer];
    if (!allowed) throw new ModuleError('UnknownLayer: "' + fromLayer + '" (from "' + fromId + '")');
    if (allowed.indexOf(toLayer) === -1) {
      throw new ModuleError('LayerViolation: "' + fromLayer + '" may not depend on "' + toLayer + '" (' + fromId + ' -> ' + toId + ')');
    }
  }

  var registry = Object.create(null);    // id -> { deps, factory }
  var instances = Object.create(null);   // id -> exports (cached)
  var resolving = Object.create(null);   // id -> true while its dependency chain is being resolved
  var factoryStack = [];                 // ids currently executing their own factory (sync only)

  function define(id, deps, factory) {
    if (typeof id !== 'string' || !id) throw new ModuleError('CT.define: invalid id');
    if (registry[id]) throw new ModuleError('DuplicateModule: "' + id + '" is already defined');
    if (typeof factory !== 'function') throw new ModuleError('CT.define: factory must be a function ("' + id + '")');
    registry[id] = { deps: deps || [], factory: factory };
  }

  function requireOne(id) {
    if (Object.prototype.hasOwnProperty.call(instances, id)) return instances[id];
    var mod = registry[id];
    if (!mod) throw new ModuleError('MissingModule: "' + id + '" is not defined');
    if (resolving[id]) throw new ModuleError('ModuleCycleError: cycle detected while resolving "' + id + '"');
    resolving[id] = true;
    var args;
    try {
      args = mod.deps.map(function (depId) {
        layerAllowed(id, depId);
        return requireOne(depId);
      });
    } finally {
      delete resolving[id];
    }
    factoryStack.push(id);
    var exportsValue;
    try {
      exportsValue = mod.factory.apply(null, args);
    } finally {
      factoryStack.pop();
    }
    instances[id] = exportsValue;
    return exportsValue;
  }

  // Public require: if called synchronously from inside another module's factory,
  // the layer rule is enforced against that caller. Called later (e.g. from an
  // event callback after the triggering factory already returned), no caller
  // context remains, so no layer check applies — this is how boot/start.js is
  // allowed to dynamically require the chosen entry point (app/main or
  // tests/lib/browser-runner) without boot depending on both layers statically.
  function publicRequire(id) {
    if (factoryStack.length) {
      layerAllowed(factoryStack[factoryStack.length - 1], id);
    }
    return requireOne(id);
  }

  function requireAll(prefix) {
    var ids = Object.keys(registry).filter(function (id) {
      if (id.indexOf(prefix) !== 0) return false;
      var rest = id.slice(prefix.length);
      var segments = rest.split('/');
      for (var i = 0; i < segments.length; i++) {
        if (segments[i].charAt(0) === '_') return false;
      }
      return true;
    }).sort();
    return ids.map(function (id) { return { id: id, exports: requireOne(id) }; });
  }

  var CT = {
    define: define,
    require: publicRequire,
    requireAll: requireAll,
    ModuleError: ModuleError,
    _registry: registry,
    _instances: instances
  };

  globalRoot.CT = CT;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
