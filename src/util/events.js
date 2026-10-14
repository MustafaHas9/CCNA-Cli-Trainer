// src/util/events.js — a tiny synchronous event emitter (on/off/emit). [P1-03]
CT.define('util/events', [], function () {
  'use strict';

  function createEmitter() {
    var listeners = Object.create(null);

    function on(name, fn) {
      if (!listeners[name]) listeners[name] = [];
      listeners[name].push(fn);
      return function off() { offFn(name, fn); };
    }

    function offFn(name, fn) {
      var list = listeners[name];
      if (!list) return;
      var idx = list.indexOf(fn);
      if (idx !== -1) list.splice(idx, 1);
    }

    function emit(name) {
      var args = Array.prototype.slice.call(arguments, 1);
      var list = listeners[name];
      if (!list) return;
      list.slice().forEach(function (fn) { fn.apply(null, args); });
    }

    return { on: on, off: offFn, emit: emit };
  }

  return { createEmitter: createEmitter };
});
