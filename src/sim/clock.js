// src/sim/clock.js — injected time source: real clock in the browser, virtual clock in tests. [P1-08]
CT.define('sim/clock', [], function () {
  'use strict';

  function createRealClock() {
    var startWall = Date.now();
    function now() { return Date.now() - startWall; }
    function schedule(delayMs, fn) { return setTimeout(fn, delayMs); }
    function scheduleRepeating(intervalMs, fn) { return setInterval(fn, intervalMs); }
    function cancel(id) { clearTimeout(id); clearInterval(id); }
    return { now: now, schedule: schedule, scheduleRepeating: scheduleRepeating, cancel: cancel, kind: 'real' };
  }

  // A deterministic clock for tests. One-shot timers (`schedule`) and repeating timers
  // (`scheduleRepeating`) are tracked separately so `runUntilIdle` can drain only the
  // one-shot queue (what a real keystroke's immediate async effects would trigger)
  // without being dragged forward by periodic background ticks (CDP, MAC aging, ...).
  function createVirtualClock(startAt) {
    var t = startAt || 0;
    var oneShot = [];
    var periodic = [];
    var nextId = 1;

    function now() { return t; }

    function schedule(delayMs, fn) {
      var id = nextId++;
      oneShot.push({ id: id, at: t + delayMs, fn: fn });
      oneShot.sort(function (a, b) { return a.at - b.at; });
      return id;
    }

    function scheduleRepeating(intervalMs, fn) {
      var id = nextId++;
      periodic.push({ id: id, at: t + intervalMs, interval: intervalMs, fn: fn });
      return id;
    }

    function cancel(id) {
      oneShot = oneShot.filter(function (e) { return e.id !== id; });
      periodic = periodic.filter(function (e) { return e.id !== id; });
    }

    function runUntilIdle(maxMs) {
      maxMs = maxMs == null ? 10 * 60 * 1000 : maxMs;
      var deadline = t + maxMs;
      while (oneShot.length && oneShot[0].at <= deadline) {
        var e = oneShot.shift();
        t = e.at;
        e.fn();
      }
    }

    function advance(ms) {
      var target = t + ms;
      while (true) {
        var nextOne = oneShot[0];
        periodic.sort(function (a, b) { return a.at - b.at; });
        var nextPeriodic = periodic[0];
        var pick = null;
        if (nextOne && nextOne.at <= target) pick = { queue: 'one', entry: nextOne };
        if (nextPeriodic && nextPeriodic.at <= target) {
          if (!pick || nextPeriodic.at < pick.entry.at) pick = { queue: 'per', entry: nextPeriodic };
        }
        if (!pick) break;
        if (pick.queue === 'one') {
          oneShot.shift();
        } else {
          periodic.shift();
          periodic.push({ id: pick.entry.id, at: pick.entry.at + pick.entry.interval, interval: pick.entry.interval, fn: pick.entry.fn });
        }
        t = pick.entry.at;
        pick.entry.fn();
      }
      t = target;
    }

    return {
      now: now, schedule: schedule, scheduleRepeating: scheduleRepeating, cancel: cancel,
      advance: advance, runUntilIdle: runUntilIdle, kind: 'virtual'
    };
  }

  return { createRealClock: createRealClock, createVirtualClock: createVirtualClock };
});
