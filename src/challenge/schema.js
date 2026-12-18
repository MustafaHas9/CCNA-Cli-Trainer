// src/challenge/schema.js — validates a challenge object and says exactly where it is wrong (ARCH §8.1). [P3-01]
CT.define('challenge/schema', ['util/ip'], function (ip) {
  'use strict';

  var TYPES = ['config', 'troubleshoot', 'recall', 'quiz'];
  var MODES = ['user-exec', 'priv-exec', 'global-config', 'config-if', 'config-line'];
  var ID_RE = /^d\d{2}-[a-z]{3}-[a-z0-9-]+$/;
  var LOGICAL = { all: true, any: true, not: true };

  function isString(x) { return typeof x === 'string' && x.length > 0; }
  function isStringList(x) { return Array.isArray(x) && x.every(function (s) { return typeof s === 'string'; }); }

  // Does `value` fit a validator param type?
  function typeProblem(type, value, roles) {
    if (type === 'role') return roles.length && roles.indexOf(value) === -1 ? 'unknown role "' + value + '"' : null;
    if (type === 'string') return typeof value === 'string' ? null : 'expected text';
    if (type === 'bool') return typeof value === 'boolean' ? null : 'expected true or false';
    if (type === 'int') return typeof value === 'number' && value % 1 === 0 ? null : 'expected a whole number';
    if (type === 'ip') return typeof value === 'string' && ip.parse(value) !== null ? null : 'expected an IPv4 address';
    if (type === 'strings') return isStringList(value) ? null : 'expected a list of text';
    if (type === 'minsec') {
      var ok = Array.isArray(value) && value.length === 2 && value.every(function (n) { return typeof n === 'number'; });
      return ok ? null : 'expected [minutes, seconds]';
    }
    return null;
  }

  // One check (recursing into all/any/not). env.rules: { ruleName: { params: { name: type, 'opt?': type } } }.
  function validateCheck(check, path, env, roles, errors) {
    if (!check || typeof check !== 'object') { errors.push(path + ': expected a check object'); return; }
    if (!isString(check.rule)) { errors.push(path + '.rule: missing'); return; }
    if (LOGICAL[check.rule]) {
      var isNot = check.rule === 'not';
      var kids = isNot ? [check.check] : check.checks;
      if (!Array.isArray(kids) || !kids.length || kids.some(function (k) { return !k; })) {
        errors.push(path + (isNot ? '.check' : '.checks') + ': needs ' + (isNot ? 'one check' : 'a list of checks'));
        return;
      }
      kids.forEach(function (k, i) { validateCheck(k, path + (isNot ? '.check' : '.checks[' + i + ']'), env, roles, errors); });
      return;
    }
    var rule = env.rules[check.rule];
    if (!rule) { errors.push(path + '.rule: unknown rule "' + check.rule + '"'); return; }
    Object.keys(rule.params || {}).forEach(function (name) {
      var optional = name.charAt(name.length - 1) === '?';
      var key = optional ? name.slice(0, -1) : name;
      if (check[key] === undefined) {
        if (!optional) errors.push(path + '.' + key + ': required by rule "' + check.rule + '"');
        return;
      }
      var problem = typeProblem(rule.params[name], check[key], roles);
      if (problem) errors.push(path + '.' + key + ': ' + problem);
    });
  }

  // env: { presets: { id: preset }, rules: { name: validator } }.
  // -> [] when valid, else readable "path: message" lines.
  function validate(ch, env) {
    var errors = [];
    if (!ch || typeof ch !== 'object') return ['challenge: expected an object'];

    if (!isString(ch.id) || !ID_RE.test(ch.id)) errors.push('id: must look like d08-cfg-r1-g00');
    if (!(ch.version >= 1 && ch.version % 1 === 0)) errors.push('version: must be a whole number from 1');
    if (TYPES.indexOf(ch.type) === -1) errors.push('type: must be one of ' + TYPES.join(', '));
    if (!(ch.day >= 1 && ch.day % 1 === 0)) errors.push('day: must be a whole number from 1');
    if (!isString(ch.title)) errors.push('title: missing');
    if ([1, 2, 3].indexOf(ch.difficulty) === -1) errors.push('difficulty: must be 1, 2 or 3');
    if (!isStringList(ch.tags)) errors.push('tags: expected a list of text');
    if (ch.blueprint !== undefined && !isStringList(ch.blueprint)) errors.push('blueprint: expected a list of text');
    if (!isString(ch.task)) errors.push('task: missing');
    if (!isString(ch.explanation)) errors.push('explanation: missing');
    if (!isStringList(ch.hints) || !ch.hints.length) errors.push('hints: needs at least one hint');

    var roles = [];
    var lab = ch.lab;
    if (!lab || typeof lab !== 'object') {
      errors.push('lab: missing');
    } else {
      var preset = env.presets[lab.preset];
      if (!preset) {
        errors.push('lab.preset: unknown preset "' + lab.preset + '"');
      } else {
        roles = preset.devices.map(function (d) { return d.role; });
        Object.keys(lab.devices || {}).forEach(function (role) {
          var entry = lab.devices[role];
          if (roles.indexOf(role) === -1) { errors.push('lab.devices.' + role + ': role not in preset ' + lab.preset); return; }
          if (!entry || !isStringList(entry.config)) errors.push('lab.devices.' + role + '.config: expected a list of config lines');
          if (entry && entry.saveStartup !== undefined && typeof entry.saveStartup !== 'boolean') {
            errors.push('lab.devices.' + role + '.saveStartup: expected true or false');
          }
        });
        if (lab.start) {
          if (roles.indexOf(lab.start.device) === -1) errors.push('lab.start.device: unknown role "' + lab.start.device + '"');
          if (MODES.indexOf(lab.start.mode) === -1) errors.push('lab.start.mode: must be one of ' + MODES.join(', '));
        }
      }
    }

    if (!Array.isArray(ch.checks) || !ch.checks.length) {
      errors.push('checks: needs at least one check');
    } else {
      ch.checks.forEach(function (c, i) { validateCheck(c, 'checks[' + i + ']', env, roles, errors); });
    }

    if (ch.type === 'quiz') {
      if (!Array.isArray(ch.choices) || ch.choices.length < 2 || !ch.choices.every(isString)) errors.push('choices: a quiz needs at least two answer choices');
      else if (!(ch.answer >= 0 && ch.answer % 1 === 0 && ch.answer < ch.choices.length)) errors.push('answer: must be the index of one of the choices');
    } else if (!ch.solution || typeof ch.solution !== 'object') {
      errors.push('solution: missing');
    }
    if (ch.type !== 'quiz' && ch.solution && typeof ch.solution === 'object') {
      Object.keys(ch.solution).forEach(function (role) {
        if (roles.length && roles.indexOf(role) === -1) errors.push('solution.' + role + ': role not in preset ' + (lab && lab.preset));
        else if (!isStringList(ch.solution[role])) errors.push('solution.' + role + ': expected a list of lines to type');
      });
    }
    return errors;
  }

  return { validate: validate, TYPES: TYPES, MODES: MODES };
});
