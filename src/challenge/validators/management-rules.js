// src/challenge/validators/management-rules.js — SSH key and NTP synchronisation outcome rules. [P4-12]
CT.define('challenge/validators/management-rules', [], function () {
  'use strict';

  return [
    {
      // A regular expression that must match one line of the running configuration.
      rule: 'running.matches',
      params: { device: 'role', pattern: 'string', 'label?': 'string' },
      describe: function (p) { return p.label || (p.device + ' running-config has a line matching ' + p.pattern); },
      check: function (view, p) {
        var re = new RegExp(p.pattern);
        var hit = view.running(p.device).split('\n').some(function (l) { return re.test(l); });
        return { pass: hit, detail: hit ? 'found' : 'no matching line' };
      }
    },
    {
      // The exact line must NOT appear in the running configuration.
      rule: 'running.lacks',
      params: { device: 'role', line: 'string' },
      describe: function (p) { return p.device + ' no longer has the line "' + p.line + '"'; },
      check: function (view, p) {
        var hit = view.running(p.device).split('\n').some(function (l) { return l === p.line; });
        return { pass: !hit, detail: hit ? 'the line is still there' : 'the line is gone' };
      }
    },
    {
      rule: 'ssh.keys',
      params: { device: 'role', 'minBits?': 'int' },
      describe: function (p) { return p.device + ' has an RSA key pair' + (p.minBits ? ' of at least ' + p.minBits + ' bits' : '') + ' (so SSH is enabled)'; },
      check: function (view, p) {
        var rsa = view.device(p.device).flash.rsa;
        if (!rsa) return { pass: false, detail: 'no RSA keys generated' };
        return { pass: rsa.bits >= (p.minBits || 0), detail: 'key size is ' + rsa.bits + ' bits' };
      }
    },
    {
      rule: 'ntp.synced',
      params: { device: 'role', 'reference?': 'ip' },
      describe: function (p) { return p.device + '\'s clock is synchronised' + (p.reference ? ' to ' + p.reference : ''); },
      check: function (view, p) {
        var s = view.ntp(p.device);
        if (!s.synced) return { pass: false, detail: 'the clock is unsynchronised' };
        return { pass: !p.reference || s.reference === p.reference, detail: 'reference is ' + s.reference };
      }
    }
  ];
});