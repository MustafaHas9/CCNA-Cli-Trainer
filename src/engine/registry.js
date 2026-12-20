// src/engine/registry.js — merges command specs into per-mode trees (the single source for help/tab/abbrev). [P1-05]
CT.define('engine/registry', ['engine/syntax'], function (syntax) {
  'use strict';

  function RegistryError(message, errors) {
    var e = new Error(message);
    e.name = 'RegistryError';
    e.errors = errors || [message];
    return e;
  }

  function paramKey(el) {
    return '<' + el.type + (el.arg != null ? '(' + el.arg + ')' : '') + ':' + el.name + '>';
  }

  function findChildKeyword(node, text) {
    for (var i = 0; i < node.children.length; i++) {
      var c = node.children[i];
      if (c.kind === 'keyword' && c.text === text) return c;
    }
    return null;
  }

  function findChildParam(node, type, arg) {
    for (var i = 0; i < node.children.length; i++) {
      var c = node.children[i];
      if (c.kind === 'param' && c.type === type && c.arg === arg) return c;
    }
    return null;
  }

  // A word shared by several commands is hidden from Tab and "?" only when every one of them is hidden
  // (the hidden "ipv6 cef" must not take "ipv6" with it).
  function mark(node, spec) {
    if (!spec.hidden) node.shown = true;
    node.hidden = !node.shown && !!spec.hidden;
  }

  function newNode(kind, extra) {
    var n = { kind: kind, help: null, hidden: false, scope: null, children: [], accepts: [] };
    return Object.assign(n, extra || {});
  }

  // A stub spec and a real (non-stub) spec may both reach the same node (the stub catalogs hold
  // the complete PT lists, including keywords later tasks implement for real). When that happens
  // the real spec shadows the stub: the stub's accept is dropped and recorded in `shadowed`, rather
  // than raising "Duplicate command". Two specs of the same stub-ness at the same node is still an error.
  function addAccept(node, spec, negated, errors, pathLabel, shadowed) {
    for (var i = 0; i < node.accepts.length; i++) {
      if (node.accepts[i].specId === spec.id && node.accepts[i].negated === negated) return; // already recorded
    }
    for (var j = 0; j < node.accepts.length; j++) {
      if (node.accepts[j].specId !== spec.id) {
        var existing = node.accepts[j];
        if (!!existing.stub !== !!spec.stub) {
          if (existing.stub) {
            shadowed.push({ stub: existing.specId, by: spec.id, path: pathLabel });
            node.shadowedStub = true;
            node.accepts.splice(j, 1);
            break; // fall through to push the real spec's accept below
          }
          shadowed.push({ stub: spec.id, by: existing.specId, path: pathLabel });
          node.shadowedStub = true;
          return;
        }
        errors.push('Duplicate command: ' + pathLabel);
        return;
      }
    }
    node.accepts.push({ specId: spec.id, negated: negated, stub: !!spec.stub, pipe: !!spec.pipe });
  }

  // Walk a flat sequence of compiled syntax nodes (with optional/group expansion) into the tree.
  function insertSeq(node, remaining, spec, negated, errors, paramTypes, modeId, pathParts, groupBinding, shadowed) {
    if (remaining.length === 0) {
      addAccept(node, spec, negated, errors, modeId + ' › ' + pathParts.join(' '), shadowed);
      return;
    }
    var el = remaining[0];
    var rest = remaining.slice(1);

    if (el.kind === 'optional') {
      insertSeq(node, rest, spec, negated, errors, paramTypes, modeId, pathParts, groupBinding, shadowed);
      insertSeq(node, el.children.concat(rest), spec, negated, errors, paramTypes, modeId, pathParts, groupBinding, shadowed);
      return;
    }

    if (el.kind === 'group') {
      el.alternatives.forEach(function (alt) {
        insertSeq(node, alt.concat(rest), spec, negated, errors, paramTypes, modeId, pathParts, el.name, shadowed);
      });
      return;
    }

    if (el.kind === 'keyword') {
      var child = findChildKeyword(node, el.text);
      if (!child) {
        child = newNode('keyword', { text: el.text, groupBinding: groupBinding || null, scope: scopeFor(spec, el.text) });
        node.children.push(child);
      }
      var key = el.text;
      if (spec.help && spec.help[key] && !child.help) child.help = spec.help[key];
      mark(child, spec);
      insertSeq(child, rest, spec, negated, errors, paramTypes, modeId, pathParts.concat(el.text), null, shadowed);
      return;
    }

    if (el.kind === 'param') {
      if (!paramTypes[el.type]) {
        errors.push('Unknown param type: ' + el.type);
        return;
      }
      var pchild = findChildParam(node, el.type, el.arg);
      if (!pchild) {
        pchild = newNode('param', { type: el.type, arg: el.arg, name: el.name, scope: spec.scope || null });
        node.children.push(pchild);
      }
      var pkey = paramKey(el);
      if (spec.help && spec.help[pkey] && !pchild.help) pchild.help = spec.help[pkey];
      mark(pchild, spec);
      insertSeq(pchild, rest, spec, negated, errors, paramTypes, modeId, pathParts.concat(pkey), null, shadowed);
      return;
    }
  }

  // spec.altScope: { keywordText: scope } narrows individual alternatives of a {a|b|c} group
  // (e.g. only offer "speed 1000" on ports that support it); other keywords use spec.scope.
  function scopeFor(spec, text) {
    return spec.altScope && spec.altScope[text] || spec.scope || null;
  }

  // Help-only prefix specs: { helpOnly: true, modes, help: { 'show': '...', 'show ip': '...' } }.
  // Each key is a space-separated keyword path; only the final node on that path gets the text.
  function insertHelpOnly(root, spec, errors, modeId) {
    Object.keys(spec.help || {}).forEach(function (pathStr) {
      var parts = pathStr.split(' ').filter(Boolean);
      var node = root;
      parts.forEach(function (text) {
        var child = findChildKeyword(node, text);
        if (!child) {
          child = newNode('keyword', { text: text, scope: spec.scope || null });
          node.children.push(child);
        }
        node = child;
      });
      if (!node.help) node.help = spec.help[pathStr];
    });
  }

  function collectMissingHelp(root, modeId, pathParts, errors) {
    root.children.forEach(function (child) {
      var label = child.kind === 'keyword' ? child.text : paramKey(child);
      var nextPath = pathParts.concat(label);
      if (!child.help) {
        errors.push('Missing help: ' + modeId + ' › ' + nextPath.join(' '));
      }
      collectMissingHelp(child, modeId, nextPath, errors);
    });
  }

  function build(input) {
    var specs = input.specs || [];
    var modes = input.modes || {};
    var paramTypes = input.paramTypes || {};
    var errors = [];

    var roots = {};
    Object.keys(modes).forEach(function (id) { roots[id] = newNode('root'); });
    var shadowed = [];

    specs.forEach(function (spec) {
      (spec.modes || []).forEach(function (modeId) {
        if (!modes[modeId]) {
          errors.push('Unknown mode: ' + modeId);
          return;
        }
        var root = roots[modeId];

        if (spec.helpOnly) {
          insertHelpOnly(root, spec, errors, modeId);
          return;
        }

        var nodes;
        try {
          nodes = syntax.compile(spec.syntax);
        } catch (e) {
          errors.push(spec.id + ': ' + e.message);
          return;
        }
        insertSeq(root, nodes, spec, false, errors, paramTypes, modeId, [], null, shadowed);

        if (spec.no) {
          var noRoot = findChildKeyword(root, 'no');
          if (!noRoot) {
            noRoot = newNode('keyword', { text: 'no' });
            root.children.push(noRoot);
          }
          if (!noRoot.help) noRoot.help = 'Negate a command or set its defaults';
          var noNodes;
          try {
            noNodes = syntax.compile(spec.no.syntax || spec.syntax);
          } catch (e) {
            errors.push(spec.id + ' (no form): ' + e.message);
            return;
          }
          var noHelp = spec.no.help || spec.help || {};
          insertSeq(noRoot, noNodes, spec, true, errors, paramTypes, modeId, ['no'], null, shadowed);
          // merge no-help text onto the nodes we just created/reused (best-effort; same shape as insertSeq's own help handling)
          applyNoHelp(noRoot, noNodes, noHelp);
        }
      });
    });

    if (errors.length) throw new RegistryError(errors[0], errors);

    // A stub's free-text tail ("[<line:rest>]") must not swallow extra words after a keyword that has a real
    // command ("shutdown now" is invalid in IOS), and a bare keyword that only the stub accepts is incomplete when real
    // sub-commands exist ("ip", "description").
    function hasReal(node) {
      if (node.accepts.some(function (a) { return !a.stub; })) return true;
      return node.children.some(hasReal);
    }
    function isStubTail(c) { return c.kind === 'param' && c.type === 'line' && c.accepts.length > 0 && c.accepts.every(function (a) { return a.stub; }); }
    function prune(node) {
      node.children.forEach(prune);
      if (node.shadowedStub) node.children = node.children.filter(function (c) { return !isStubTail(c); });
      if (node.kind === 'keyword' && node.accepts.length && node.accepts.every(function (a) { return a.stub; }) && node.children.some(function (c) { return !isStubTail(c) && hasReal(c); })) node.accepts = [];
    }
    Object.keys(roots).forEach(function (id) { prune(roots[id]); });

    // Wire 'do': every config-level mode gets a 'do' keyword whose children are a live
    // reference to priv-exec's root children, so any priv-exec command works after 'do'.
    var privRoot = roots['priv-exec'];
    if (privRoot) {
      Object.keys(modes).forEach(function (id) {
        if (modes[id].level === 'config') {
          var root = roots[id];
          var doNode = findChildKeyword(root, 'do');
          if (!doNode) {
            doNode = newNode('keyword', { text: 'do', help: 'To run exec commands in config mode' });
            root.children.push(doNode);
          }
          doNode.children = privRoot.children;
          doNode.viaDo = true;
        }
      });
    }

    var missing = [];
    Object.keys(roots).forEach(function (modeId) {
      collectMissingHelp(roots[modeId], modeId, [], missing);
    });
    if (missing.length) throw new RegistryError(missing[0], missing);

    return { roots: roots, shadowedStubs: shadowed };
  }

  function applyNoHelp(node, nodes, helpMap) {
    if (!nodes.length) return;
    var el = nodes[0];
    if (el.kind === 'keyword') {
      var child = findChildKeyword(node, el.text);
      if (child && helpMap[el.text] && !child.help) child.help = helpMap[el.text];
      if (child) applyNoHelp(child, nodes.slice(1), helpMap);
    } else if (el.kind === 'param') {
      var pchild = findChildParam(node, el.type, el.arg);
      var pkey = paramKey(el);
      if (pchild && helpMap[pkey] && !pchild.help) pchild.help = helpMap[pkey];
      if (pchild) applyNoHelp(pchild, nodes.slice(1), helpMap);
    } else if (el.kind === 'optional') {
      applyNoHelp(node, el.children.concat(nodes.slice(1)), helpMap);
    }
  }

  return { build: build, RegistryError: RegistryError, findChildKeyword: findChildKeyword, findChildParam: findChildParam };
});
