// src/ui/keyboard-nav.js — Escape: close a dialog or the Keys list, else leave the terminal or return to it. [P3-10]
CT.define('ui/keyboard-nav', [], function () {
  'use strict';

  function visible(el) { return el.getClientRects().length > 0; }

  function firstVisible(root, selector) {
    return Array.prototype.filter.call(root.querySelectorAll(selector), visible)[0] || null;
  }

  // shell: the page root element. keysPopover: the Keys list. Returns a function that removes the listener.
  function attach(shell, keysPopover) {
    function onKey(e) {
      if (e.key !== 'Escape' || !visible(shell)) return;
      var target;
      var dismiss = shell.querySelector('.ct-modal-overlay [data-dismiss]');
      if (dismiss) {
        e.preventDefault();
        dismiss.click(); // the click also lets the view hand focus back to its terminal
        return;
      }
      var inTerminal = document.activeElement && document.activeElement.classList.contains('ct-input-sink');
      if (!keysPopover.hidden) {
        keysPopover.hidden = true;
        target = firstVisible(shell, '.ct-input-sink');
      } else if (inTerminal) {
        target = firstVisible(shell, '.ct-nav-active');
      } else {
        target = firstVisible(shell, '.ct-input-sink');
      }
      e.preventDefault();
      if (target) target.focus();
    }
    document.addEventListener('keydown', onKey);
    return function () { document.removeEventListener('keydown', onKey); };
  }

  return { attach: attach };
});
