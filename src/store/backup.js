// src/store/backup.js — BackupFile export, validation, import summary and merge (ARCH §7.4). [P1-15]
CT.define('store/backup', ['store/schema'], function (schema) {
  'use strict';

  var FORMAT = 'ccna-cli-trainer-backup';
  var FORMAT_VERSION = 1;
  var UNSAFE_KEYS = ['__proto__', 'constructor', 'prototype'];

  function isObject(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }

  function exportObject(snapshot, info) {
    return {
      format: FORMAT, formatVersion: FORMAT_VERSION, schemaVersion: schema.CURRENT_SCHEMA_VERSION,
      appVersion: info.appVersion, exportedAt: new Date(info.now).toISOString(),
      source: { installId: info.installId },
      data: {
        settings: snapshot.settings, labs: snapshot.labs,
        progress: snapshot.progress, history: snapshot.history
      }
    };
  }

  // -> { ok, errors[] } where every error is a sentence a person can read.
  function validate(obj) {
    var errors = [];
    if (!isObject(obj)) return { ok: false, errors: ['This is not a backup file (expected a JSON object).'] };
    if (obj.format !== FORMAT) errors.push('This is not a CCNA CLI Trainer backup (missing format "' + FORMAT + '").');
    if (obj.formatVersion !== FORMAT_VERSION) errors.push('Unsupported backup format version: ' + String(obj.formatVersion) + '.');
    if (typeof obj.schemaVersion !== 'number') errors.push('The backup has no schema version.');
    else if (obj.schemaVersion > schema.CURRENT_SCHEMA_VERSION) errors.push(
      'This backup is from a newer version (schema ' + obj.schemaVersion + ') — update the trainer before importing it.');
    if (typeof obj.exportedAt !== 'string') errors.push('The backup has no export date.');
    if (!isObject(obj.data)) {
      errors.push('The backup has no data section.');
      return { ok: false, errors: errors };
    }
    var d = obj.data;
    if (!isObject(d.settings)) errors.push('The backup is missing its settings.');
    if (!isObject(d.labs)) errors.push('The backup is missing its saved labs.');
    if (!isObject(d.progress) || !isObject(d.progress.challenges)) errors.push('The backup is missing its progress records.');
    if (!isObject(d.history) || !Array.isArray(d.history.attempts)) errors.push('The backup is missing its attempt history.');
    else d.history.attempts.forEach(function (a, i) {
      if (!isObject(a) || typeof a.attemptId !== 'string') errors.push('Attempt #' + (i + 1) + ' has no attemptId.');
    });
    return { ok: errors.length === 0, errors: errors };
  }

  // text or object -> { ok:true, backup, summary } | { ok:false, errors[] }
  function importObject(input) {
    var obj = input;
    if (typeof input === 'string') {
      try { obj = JSON.parse(input); } catch (e) {
        return { ok: false, errors: ['This text is not valid JSON, so it cannot be a backup (' + e.message + ').'] };
      }
    }
    var v = validate(obj);
    if (!v.ok) return { ok: false, errors: v.errors };
    return { ok: true, backup: obj, summary: summary(obj) };
  }

  function summary(backup) {
    var labs = backup.data.labs;
    return {
      exportedAt: backup.exportedAt, installId: backup.source && backup.source.installId || '',
      appVersion: backup.appVersion || '',
      attempts: backup.data.history.attempts.length,
      challenges: Object.keys(backup.data.progress.challenges).length,
      labs: Object.keys(labs).filter(function (k) { return labs[k]; }).length
    };
  }

  function latest(rec) { return rec && (rec.updatedAt || rec.lastAttemptAt || rec.endedAt) || 0; }

  // Default progress recompute: per challenge, the record backed by the most recent activity wins
  // (ties keep the current install's). challenge/srs.js can supply an exact replay later via opts.
  function defaultRecompute(attempts, current, incoming) {
    var out = {};
    [current, incoming].forEach(function (side, i) {
      Object.keys(side).forEach(function (id) {
        if (UNSAFE_KEYS.indexOf(id) !== -1) return;
        if (!Object.prototype.hasOwnProperty.call(out, id) || latest(side[id]) > latest(out[id])) out[id] = side[id];
      });
    });
    return out;
  }

  // Lab records: keep the higher best score, and the unfinished work that was saved last.
  function mergeLabs(current, incoming) {
    var out = {};
    [current || {}, incoming || {}].forEach(function (side) {
      Object.keys(side).forEach(function (id) {
        if (UNSAFE_KEYS.indexOf(id) !== -1) return;
        var had = out[id];
        var next = Object.assign({}, !had || latest(side[id]) > latest(had) ? Object.assign({}, had, side[id]) : Object.assign({}, side[id], had));
        var best = Math.max(had && had.best || 0, side[id].best || 0);
        if (best) next.best = best;
        out[id] = next;
      });
    });
    return out;
  }

  // current: a persist snapshot. -> a new snapshot; neither input is modified.
  function merge(current, backup, opts) {
    opts = opts || {};
    var seen = {};
    var attempts = [];
    current.history.attempts.concat(backup.data.history.attempts).forEach(function (a) {
      if (seen[a.attemptId]) return;
      seen[a.attemptId] = true;
      attempts.push(a);
    });
    attempts.sort(function (a, b) { return (a.startedAt || 0) - (b.startedAt || 0); });
    if (attempts.length > schema.HISTORY_MAX) attempts = attempts.slice(attempts.length - schema.HISTORY_MAX);

    var recompute = opts.recomputeProgress || defaultRecompute;
    var result = {
      settings: current.settings,
      labs: opts.alsoLabs ? backup.data.labs : current.labs,
      progress: {
        challenges: recompute(attempts, current.progress.challenges, backup.data.progress.challenges),
        labs: mergeLabs(current.progress.labs, backup.data.progress.labs)
      },
      history: { attempts: attempts }
    };
    return JSON.parse(JSON.stringify(result));
  }

  function replace(backup) {
    return JSON.parse(JSON.stringify({
      settings: backup.data.settings, labs: backup.data.labs,
      progress: backup.data.progress, history: backup.data.history
    }));
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function filename(nowMs) {
    var d = new Date(nowMs);
    return 'ccna-trainer-backup-' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) +
      '-' + pad2(d.getHours()) + pad2(d.getMinutes()) + '.json';
  }

  // A data: URL, not a Blob (ARCH §7.4).
  function dataUrl(backup) {
    return 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(backup, null, 2));
  }

  return {
    FORMAT: FORMAT, exportObject: exportObject, validate: validate, importObject: importObject,
    summary: summary, merge: merge, replace: replace, filename: filename, dataUrl: dataUrl
  };
});
