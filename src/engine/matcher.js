// src/engine/matcher.js — resolves tokens against a mode's (and its fallback chain's) command tree. [P1-06]
CT.define('engine/matcher', [], function () {
  'use strict';

  function visibleChildren(node, mctx) {
    var kind = mctx && mctx.deviceKind;
    // A multilayer switch (profile.kinds = ['switch', 'router']) offers the commands of both.
    var kinds = mctx && mctx.profile && mctx.profile.kinds || (kind ? [kind] : null);
    var l3 = !!(mctx && mctx.profile && mctx.profile.l3);
    return node.children.filter(function (c) {
      if (!c.scope) return true;
      if (c.scope.deviceKinds && kinds && !kinds.some(function (k) { return c.scope.deviceKinds.indexOf(k) !== -1; })) return false;
      if (c.scope.l3 && !l3) return false;
      if (c.scope.routerOnly && l3) return false; // features a multilayer switch lacks (IPv6 routing, NAT)
      // Some interface kinds (a switch's routed ports and SVIs) only take this node on a multilayer switch.
      if (c.scope.needL3For && !l3 && mctx && mctx.ifKinds && c.scope.needL3For.some(function (k) { return mctx.ifKinds.indexOf(k) !== -1; })) return false;
      // ifKinds / ifSpeeds only apply inside an interface mode (mctx.ifKinds / mctx.ifSpeeds are set there).
      if (c.scope.ifKinds && mctx && mctx.ifKinds && !mctx.ifKinds.every(function (k) { return c.scope.ifKinds.indexOf(k) !== -1; })) return false;
      if (c.scope.ifSpeeds && mctx && mctx.ifSpeeds && !c.scope.ifSpeeds.every(function (s) { return mctx.ifSpeeds.indexOf(s) !== -1; })) return false;
      return true;
    });
  }

  // What Tab and "?" offer: the visible words, minus any whose every continuation belongs to another kind of
  // device ("clear ip" on a switch, where both "clear ip" commands are router ones). A word whose only
  // continuations are hidden commands has nothing to offer either.
  function offeredChildren(node, mctx) {
    return visibleChildren(node, mctx).filter(function (c) {
      return !c.children.length || c.accepts.length || offeredChildren(c, mctx).some(function (x) { return !x.hidden; });
    });
  }

  // Advance through a tree for as many of the given tokens as match. Returns:
  //  { status:'complete', node, consumed, args, viaDo }   -- every token consumed, no error
  //  { status:'ambiguous'|'invalid', column, node, consumed }  -- stopped partway, at this token's column
  // This is the shared primitive used by walkTree (full command resolution) and by
  // engine/help and engine/complete (which only need "the node reached so far").
  function advanceTokens(root, tokens, mctx) {
    var node = root;
    var i = 0;
    var args = {};
    var viaDo = false;

    while (i < tokens.length) {
      var tok = tokens[i];
      var visible = visibleChildren(node, mctx);
      var lower = tok.text.toLowerCase();

      var kwCandidates = visible.filter(function (c) { return c.kind === 'keyword' && c.text.toLowerCase().indexOf(lower) === 0; });
      var exact = kwCandidates.filter(function (c) { return c.text.toLowerCase() === lower; });
      if (exact.length === 1) kwCandidates = exact;

      if (kwCandidates.length === 1) {
        var chosen = kwCandidates[0];
        if (chosen.groupBinding) args[chosen.groupBinding] = chosen.text;
        if (chosen.viaDo) viaDo = true;
        node = chosen;
        i++;
        continue;
      }
      if (kwCandidates.length > 1) {
        return { status: 'ambiguous', column: tok.start, node: node, consumed: i };
      }

      var paramCandidates = visible.filter(function (c) { return c.kind === 'param'; });
      var matched = null;
      var failColumn = tok.start;
      for (var p = 0; p < paramCandidates.length; p++) {
        var pnode = paramCandidates[p];
        var ptype = mctx.paramTypes[pnode.type];
        if (!ptype) continue;
        var res = ptype.match(tokens, i, pnode.arg, mctx);
        if (res.ok) { matched = { pnode: pnode, res: res }; break; }
        // Composite params (an interface name, a range) may point inside or past their first token.
        if (typeof res.column === 'number' && res.column > failColumn) failColumn = res.column;
      }
      if (matched) {
        args[matched.pnode.name] = matched.res.value;
        node = matched.pnode;
        i += matched.res.consumed;
        continue;
      }

      return { status: 'invalid', column: failColumn, node: node, consumed: i };
    }

    return { status: 'complete', node: node, consumed: i, args: args, viaDo: viaDo };
  }

  // Walk one mode's tree for the given tokens. Returns one of:
  //  { type:'ok', node, args, viaDo }
  //  { type:'ambiguous', column }
  //  { type:'incomplete', column }
  //  { type:'invalid', column }
  function walkTree(root, tokens, mctx) {
    var adv = advanceTokens(root, tokens, mctx);
    if (adv.status === 'ambiguous' || adv.status === 'invalid') {
      return { type: adv.status, column: adv.column };
    }
    if (adv.node.accepts && adv.node.accepts.length > 0) {
      return { type: 'ok', node: adv.node, args: adv.args, viaDo: adv.viaDo };
    }
    var lastTok = tokens[tokens.length - 1];
    var endColumn = lastTok ? lastTok.start + lastTok.text.length : 0;
    return { type: 'incomplete', column: endColumn };
  }

  function modeChain(modeId, modes) {
    var chain = [modeId];
    var seen = {};
    seen[modeId] = true;
    var cur = modes[modeId];
    while (cur && cur.fallbackTo && !seen[cur.fallbackTo]) {
      chain.push(cur.fallbackTo);
      seen[cur.fallbackTo] = true;
      cur = modes[cur.fallbackTo];
    }
    return chain;
  }

  // A real command outranks a not-yet-implemented stub, so a stub in a submode (interface "ip ...") cannot
  // swallow a global command that exists ("ip route", "ip default-gateway").
  function rank(result) {
    if (result.type === 'ok') return result.node.accepts.some(function (a) { return !a.stub; }) ? 4 : 3;
    if (result.type === 'ambiguous' || result.type === 'incomplete') return 2;
    return 1;
  }

  // resolve(tokens, currentModeId, { roots, modes, paramTypes, deviceKind, profile, rawLine })
  function resolve(tokens, currentModeId, env) {
    var chain = modeChain(currentModeId, env.modes);
    var results = chain.map(function (modeId) {
      var root = env.roots[modeId];
      var result = walkTree(root, tokens, env);
      return { modeId: modeId, result: result };
    });

    var champion = results[0];
    for (var i = 1; i < results.length; i++) {
      var r = results[i];
      // A stub in a parent mode must not swallow a line the current mode already recognised as its own command
      // but found incomplete or wrong ("ip address 10.1.1.1", "shutdown now"): IOS reports that error instead.
      var stubOnly = r.result.type === 'ok' && !r.result.node.accepts.some(function (a) { return !a.stub; });
      var c = champion.result;
      var recognised = c.type === 'incomplete' || c.type === 'ambiguous' || (c.type === 'invalid' && tokens.length && (c.column || 0) > tokens[0].start);
      if (stubOnly && recognised) continue;
      var rr = rank(r.result);
      var cr = rank(champion.result);
      if (rr > cr) { champion = r; continue; }
      if (rr === cr && rr === 1 && (r.result.column || 0) > (champion.result.column || 0)) {
        champion = r;
      }
    }

    var out = { modeId: champion.modeId, result: champion.result, fallback: champion.modeId !== currentModeId };

    if (champion.result.type === 'invalid' && tokens.length === 1 && env.modes[currentModeId] && env.modes[currentModeId].level === 'exec') {
      out.result = { type: 'unknown-host', host: tokens[0].text };
    }

    return out;
  }

  return { resolve: resolve, walkTree: walkTree, advanceTokens: advanceTokens, modeChain: modeChain, visibleChildren: visibleChildren, offeredChildren: offeredChildren };
});
