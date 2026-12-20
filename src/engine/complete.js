// src/engine/complete.js — derives Tab completion of the current input buffer. [P1-07]
CT.define('engine/complete', ['engine/tokenizer', 'engine/matcher'], function (tokenizer, matcher) {
  'use strict';

  // Returns the completed buffer string, or null (ambiguous / no match / nothing to do: bell).
  function complete(env, modeId, buffer) {
    var tok = tokenizer.tokenize(buffer);
    if (tok.comment || tok.tokens.length === 0) return null;

    var tokens = tok.tokens;
    var endsWithSpace = /\s$/.test(buffer);
    if (endsWithSpace) return null; // nothing partial to complete

    var last = tokens[tokens.length - 1];
    var priorTokens = tokens.slice(0, -1);

    var root = env.roots[modeId];
    var adv = matcher.advanceTokens(root, priorTokens, env);
    if (adv.status !== 'complete') return null;

    var lower = last.text.toLowerCase();
    var kwChildren = matcher.offeredChildren(adv.node, env).filter(function (c) {
      return c.kind === 'keyword' && !c.hidden && c.text.toLowerCase().indexOf(lower) === 0;
    });
    // A word typed in full wins over longer words that start the same way ("ip" with "ipv6"), as it does on Enter.
    var exact = kwChildren.filter(function (c) { return c.text.toLowerCase() === lower; });
    if (exact.length === 1) kwChildren = exact;
    if (kwChildren.length === 1) {
      return buffer.slice(0, last.start) + kwChildren[0].text + ' ';
    }
    if (kwChildren.length > 1) return null;

    var paramChildren = matcher.offeredChildren(adv.node, env).filter(function (c) { return c.kind === 'param'; });
    for (var i = 0; i < paramChildren.length; i++) {
      var pnode = paramChildren[i];
      var ptype = env.paramTypes[pnode.type];
      if (ptype && typeof ptype.help === 'function') {
        var options = ptype.help(tokens, tokens.length - 1, pnode.arg, env) || [];
        var matches = options.filter(function (o) { return o.label.toLowerCase().indexOf(lower) === 0; });
        if (matches.length === 1) return buffer.slice(0, last.start) + matches[0].label;
      }
    }

    return null;
  }

  return { complete: complete };
});
