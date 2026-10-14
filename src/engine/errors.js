// src/engine/errors.js — IOS error text and ^ caret-line positioning. [P1-06]
CT.define('engine/errors', [], function () {
  'use strict';

  function caretLine(promptLength, column) {
    var spaces = promptLength + column;
    return (spaces > 0 ? new Array(spaces + 1).join(' ') : '') + '^';
  }

  function invalidInput() { return "% Invalid input detected at '^' marker."; }
  function incompleteCommand() { return '% Incomplete command.'; }
  function ambiguousCommand(rawLine) { return '% Ambiguous command: "' + rawLine.trim() + '"'; }
  function unrecognizedCommand() { return '% Unrecognized command'; }
  function showNoSubcommands() { return '% Type "show ?" for a list of subcommands'; }

  return {
    caretLine: caretLine,
    invalidInput: invalidInput,
    incompleteCommand: incompleteCommand,
    ambiguousCommand: ambiguousCommand,
    unrecognizedCommand: unrecognizedCommand,
    showNoSubcommands: showNoSubcommands
  };
});
