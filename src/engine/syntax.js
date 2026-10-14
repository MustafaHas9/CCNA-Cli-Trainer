// src/engine/syntax.js — compiles a command's grammar DSL string into a node list. [P1-05]
// Grammar: syntax := element (' ' element)*
//          element := keyword | param | optional | group
//          keyword := [a-z0-9][a-z0-9.:_-]*
//          param   := '<' TYPE [ '(' ARG ')' ] ':' NAME '>'
//          optional:= '[' syntax ']'
//          group   := '{' syntax ('|' syntax)* '}' [':' NAME]
CT.define('engine/syntax', [], function () {
  'use strict';

  function SyntaxDslError(message, column) {
    var e = new Error(message + (column != null ? ' (column ' + column + ')' : ''));
    e.name = 'SyntaxDslError';
    e.column = column;
    return e;
  }

  var KEYWORD_RE = /^[a-z0-9][a-z0-9.:_-]*/;
  var PARAM_RE = /^([a-zA-Z0-9_]+)(\(([^)]*)\))?:([a-zA-Z0-9_]+)>/;
  var NAME_RE = /^[a-zA-Z0-9_]+/;

  function compile(str) {
    var pos = 0;
    var len = str.length;

    function error(msg) { throw new SyntaxDslError(msg, pos); }
    function skipSpaces() { while (pos < len && str.charAt(pos) === ' ') pos++; }

    function parseSequence(stopChars) {
      var nodes = [];
      skipSpaces();
      while (pos < len && stopChars.indexOf(str.charAt(pos)) === -1) {
        nodes.push(parseElement());
        skipSpaces();
      }
      return nodes;
    }

    function parseElement() {
      var ch = str.charAt(pos);
      if (ch === '[') return parseOptional();
      if (ch === '{') return parseGroup();
      if (ch === '<') return parseParam();
      return parseKeyword();
    }

    function parseKeyword() {
      var m = KEYWORD_RE.exec(str.slice(pos));
      if (!m) error('expected a keyword');
      pos += m[0].length;
      return { kind: 'keyword', text: m[0] };
    }

    function parseParam() {
      pos++; // consume '<'
      var m = PARAM_RE.exec(str.slice(pos));
      if (!m) error("malformed parameter (expected <type[(arg)]:name>)");
      pos += m[0].length;
      return { kind: 'param', type: m[1], arg: m[3] != null ? m[3] : null, name: m[4] };
    }

    function parseOptional() {
      pos++; // consume '['
      var nodes = parseSequence([']']);
      if (str.charAt(pos) !== ']') error("expected ']'");
      pos++;
      return { kind: 'optional', children: nodes };
    }

    function parseGroup() {
      pos++; // consume '{'
      var alternatives = [];
      var current = [];
      skipSpaces();
      while (pos < len && str.charAt(pos) !== '}') {
        if (str.charAt(pos) === '|') {
          alternatives.push(current);
          current = [];
          pos++;
          skipSpaces();
          continue;
        }
        current.push(parseElement());
        skipSpaces();
      }
      alternatives.push(current);
      if (str.charAt(pos) !== '}') error("expected '}'");
      pos++;
      var name = null;
      if (str.charAt(pos) === ':') {
        pos++;
        var m = NAME_RE.exec(str.slice(pos));
        if (!m) error("expected a group name after ':'");
        name = m[0];
        pos += m[0].length;
      }
      return { kind: 'group', alternatives: alternatives, name: name };
    }

    var result = parseSequence([]);
    if (pos < len) error('unexpected character "' + str.charAt(pos) + '"');
    return result;
  }

  return { compile: compile, SyntaxDslError: SyntaxDslError };
});
