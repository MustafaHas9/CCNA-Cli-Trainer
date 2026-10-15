// src/challenge/validators/device-basics.js — hostname, enable secret/password and password-encryption rules (ARCH §8.3). [P3-02]
CT.define('challenge/validators/device-basics', ['util/hash'], function (hash) {
  'use strict';

  function yesNo(set) { return set ? 'is set' : 'is not set'; }

  return [
    {
      rule: 'hostname.is',
      params: { device: 'role', value: 'string' },
      describe: function (p) { return p.device + ' hostname is ' + p.value; },
      check: function (view, p) {
        var actual = view.config(p.device).hostname;
        return { pass: actual === p.value, detail: 'hostname is "' + actual + '"' };
      }
    },
    {
      rule: 'enable.secret',
      params: { device: 'role', set: 'bool', 'password?': 'string' },
      describe: function (p) { return p.device + ' enable secret ' + yesNo(p.set) + (p.password ? ' to the right password' : ''); },
      check: function (view, p) {
        var secret = view.config(p.device).enable.secret;
        if (!p.set) return { pass: !secret, detail: secret ? 'an enable secret exists' : 'no enable secret' };
        if (!secret) return { pass: false, detail: 'no enable secret' };
        if (p.password !== undefined && !hash.verifyMd5Crypt(p.password, secret)) return { pass: false, detail: 'the secret is a different password' };
        return { pass: true, detail: 'enable secret set' };
      }
    },
    {
      rule: 'enable.password',
      params: { device: 'role', set: 'bool', 'password?': 'string', 'encrypted?': 'bool' },
      describe: function (p) {
        return p.device + ' enable password ' + yesNo(p.set) + (p.encrypted ? ' and encrypted' : '');
      },
      check: function (view, p) {
        var enable = view.config(p.device).enable;
        if (!p.set) return { pass: !enable.password, detail: enable.password ? 'an enable password exists' : 'no enable password' };
        if (!enable.password) return { pass: false, detail: 'no enable password' };
        if (p.encrypted && !enable.passwordEncrypted) return { pass: false, detail: 'the enable password is stored in plain text' };
        if (p.password !== undefined) {
          var plain = enable.passwordEncrypted ? hash.type7Decode(enable.password) : enable.password;
          if (plain !== p.password) return { pass: false, detail: 'the enable password is different' };
        }
        return { pass: true, detail: 'enable password set' };
      }
    },
    {
      rule: 'service.passwordEncryption',
      params: { device: 'role', enabled: 'bool' },
      describe: function (p) { return p.device + ' service password-encryption is ' + (p.enabled ? 'on' : 'off'); },
      check: function (view, p) {
        var on = !!view.config(p.device).service.passwordEncryption;
        return { pass: on === p.enabled, detail: 'password-encryption is ' + (on ? 'on' : 'off') };
      }
    }
  ];
});
