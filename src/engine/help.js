// src/engine/help.js — derives '?' help output (full list, next-token list, partial-word list). [P1-07]
CT.define('engine/help', ['engine/matcher', 'util/text'], function (matcher, text) {
  'use strict';

  function labelFor(childNode, env) {
    if (childNode.kind === 'keyword') return childNode.text;
    var ptype = env.paramTypes[childNode.type];
    return ptype ? ptype.label(childNode.arg) : ('<' + childNode.name + '>');
  }

  function visibleSortedChildren(node, env) {
    var children = matcher.visibleChildren(node, env).filter(function (c) { return !c.hidden; });
    var withLabels = children.map(function (c) { return { node: c, label: labelFor(c, env) }; });
    withLabels.sort(function (a, b) { return a.label < b.label ? -1 : (a.label > b.label ? 1 : 0); });
    return withLabels;
  }

  function hasPipe(node) {
    return (node.accepts || []).some(function (a) { return a.pipe; });
  }

  function formatList(items) {
    var maxLen = 0;
    items.forEach(function (it) { if (it.label.length > maxLen) maxLen = it.label.length; });
    var width = maxLen + 2;
    return items.map(function (it) {
      if (it.label === '<cr>') return '  <cr>';
      return it.desc ? '  ' + text.padRight(it.label, width) + it.desc : '  ' + it.label;
    });
  }

  // '?' on an empty (or whitespace-only) line: the mode's full command list.
  function fullList(env, modeId) {
    var root = env.roots[modeId];
    var header = env.modes[modeId].helpHeader;
    var withLabels = visibleSortedChildren(root, env);
    var items = withLabels.map(function (x) { return { label: x.label, desc: x.node.help || '' }; });
    return [header].concat(formatList(items));
  }

  // '?' right after a space: list what can follow the already-typed tokens.
  function nextTokenList(env, modeId, priorTokens) {
    var root = env.roots[modeId];
    var adv = matcher.advanceTokens(root, priorTokens, env);
    if (adv.status !== 'complete') return { error: adv.status, column: adv.column };

    var node = adv.node;
    var withLabels = visibleSortedChildren(node, env);
    var items = withLabels.map(function (x) { return { label: x.label, desc: x.node.help || '' }; });
    if (hasPipe(node)) items.push({ label: '|', desc: 'Output modifiers' });
    if (node.accepts && node.accepts.length) items.push({ label: '<cr>' });
    return { lines: formatList(items) };
  }

  // '?' touching the last (partial) token: list matching keywords, one line, two spaces apart.
  function partialWordList(env, modeId, priorTokens, partialText) {
    var root = env.roots[modeId];
    var adv = priorTokens.length ? matcher.advanceTokens(root, priorTokens, env) : { status: 'complete', node: root };
    if (adv.status !== 'complete') return { error: adv.status, column: adv.column };

    var lower = partialText.toLowerCase();
    var children = matcher.visibleChildren(adv.node, env).filter(function (c) {
      return c.kind === 'keyword' && !c.hidden && c.text.toLowerCase().indexOf(lower) === 0;
    });
    if (children.length === 0) return { error: 'unrecognized' };
    var labels = children.map(function (c) { return c.text; }).sort();
    var tokens = labels.map(function (l) { return l + '  '; });
    // Real IOS keeps the trailing two spaces after each match, including the last on the line.
    return { lines: text.joinWrapped(tokens, 80) };
  }

  return {
    fullList: fullList,
    nextTokenList: nextTokenList,
    partialWordList: partialWordList,
    labelFor: labelFor,
    visibleSortedChildren: visibleSortedChildren
  };
});
