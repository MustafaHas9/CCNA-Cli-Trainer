// src/challenge/validators/line-rules.js — console/vty line password, login and option rules (ARCH §8.3). [P3-02]
CT.define('challenge/validators/line-rules', ['util/hash'], function (hash) {
  'use strict';

  // "console 0" and "con 0" are the same line.
  function lineKey(text) { return String(text).replace(/^console/, 'con'); }

  function lineOf(view, p) {
    var lines = view.config(p.device).lines;
    return lines[lineKey(p.line)] || null;
  }

  return [
    {
      rule: 'line.password',
      params: { device: 'role', line: 'string', set: 'bool', 'password?': 'string' },
      describe: function (p) { return p.device + ' line ' + p.line + ' password ' + (p.set ? 'is set' : 'is not set'); },
      check: function (view, p) {
        var line = lineOf(view, p);
        if (!line) return { pass: false, detail: 'no such line' };
        if (!p.set) return { pass: !line.password, detail: line.password ? 'a password exists' : 'no password' };
        if (!line.password) return { pass: false, detail: 'no password' };
        if (p.password !== undefined) {
          var plain = line.passwordEncrypted ? hash.type7Decode(line.password) : line.password;
          if (plain !== p.password) return { pass: false, detail: 'the password is different' };
        }
        return { pass: true, detail: 'password set' };
      }
    },
    {
      rule: 'line.login',
      params: { device: 'role', line: 'string', value: 'bool' },
      describe: function (p) { return p.device + ' line ' + p.line + (p.value ? ' requires login' : ' does not require login'); },
      check: function (view, p) {
        var line = lineOf(view, p);
        if (!line) return { pass: false, detail: 'no such line' };
        return { pass: !!line.login === p.value, detail: line.login ? 'login configured' : 'login not configured' };
      }
    },
    {
      rule: 'line.option',
      params: { device: 'role', line: 'string', 'execTimeout?': 'minsec', 'loggingSynchronous?': 'bool' },
      describe: function (p) { return p.device + ' line ' + p.line + ' options are set'; },
      check: function (view, p) {
        var line = lineOf(view, p);
        if (!line) return { pass: false, detail: 'no such line' };
        if (p.execTimeout && (line.execTimeout[0] !== p.execTimeout[0] || line.execTimeout[1] !== p.execTimeout[1])) {
          return { pass: false, detail: 'exec-timeout is ' + line.execTimeout.join(' ') };
        }
        if (p.loggingSynchronous !== undefined && !!line.loggingSynchronous !== p.loggingSynchronous) {
          return { pass: false, detail: 'logging synchronous is ' + (line.loggingSynchronous ? 'on' : 'off') };
        }
        return { pass: true, detail: 'options match' };
      }
    }
  ];
});
