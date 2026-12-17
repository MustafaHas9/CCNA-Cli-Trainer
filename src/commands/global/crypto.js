// src/commands/global/crypto.js — "crypto key generate rsa", "crypto key zeroize rsa": the device's RSA key pair (needed for SSH). [P4-12]
CT.define('commands/global/crypto', [], function () {
  'use strict';

  var GEN = 'crypto key generate rsa [modulus <number(360-4096):bits>]';
  var ZERO = 'crypto key zeroize rsa';
  var HELP = {
    crypto: 'Encryption module', key: 'Long term key operations', generate: 'Generate new keys', zeroize: 'Remove keys', rsa: 'Generate RSA keys',
    modulus: 'The key modulus size', '<number(360-4096):bits>': 'size of the key modulus [360-4096]'
  };

  function keyName(ctx) { return ctx.config.hostname + '.' + ctx.config.ip.domainName; }
  function yes(answer) { return /^y(es)?$/i.test(answer); }

  return [
    {
      id: 'global.crypto.key.generate.rsa', modes: ['global-config'], syntax: GEN, help: HELP,
      run: function* (ctx) {
        if (!ctx.config.ip.domainName) { ctx.out.print('% Please define a domain-name first.'); return; }
        var flash = ctx.device.flash;
        if (flash.rsa) {
          ctx.out.lines(['% You already have RSA keys defined named ' + flash.rsa.name + '.', '% Do you really want to replace them? [yes/no]:']);
          var replace = yield ctx.ask({ kind: 'line', prompt: '', default: 'no' });
          if (!yes(replace)) return;
        }
        var name = keyName(ctx);
        var bits;
        ctx.out.print('The name for the keys will be: ' + name);
        if (ctx.args.bits !== undefined) {
          bits = Number(ctx.args.bits);
          ctx.out.print('% The key modulus size is ' + bits + ' bits');
        } else {
          ctx.out.lines(['Choose the size of the key modulus in the range of 360 to 4096 for your', '  General Purpose Keys. Choosing a key modulus greater than 512 may take', '  a few minutes.', '']);
          for (;;) {
            var answer = yield ctx.ask({ kind: 'line', prompt: 'How many bits in the modulus [512]: ', default: '512' });
            bits = /^\d+$/.test(answer) ? Number(answer) : NaN;
            if (bits >= 360 && bits <= 4096) break;
            ctx.out.print('% Please enter a number between 360 and 4096');
          }
        }
        flash.rsa = { name: name, bits: bits, at: ctx.clock.now() };
        ctx.out.print('% Generating ' + bits + ' bit RSA keys, keys will be non-exportable...[OK]');
      }
    },
    {
      id: 'global.crypto.key.zeroize.rsa', modes: ['global-config'], syntax: ZERO, help: HELP,
      run: function* (ctx) {
        if (!ctx.device.flash.rsa) { ctx.out.print('% No Signature RSA Keys found in configuration.'); return; }
        ctx.out.lines(['% All RSA keys will be removed.', '% All router certs issued using these keys will also be removed.']);
        var answer = yield ctx.ask({ kind: 'line', prompt: 'Do you really want to remove these keys? [yes/no]: ', default: 'no' });
        if (yes(answer)) delete ctx.device.flash.rsa;
      }
    }
  ];
});
