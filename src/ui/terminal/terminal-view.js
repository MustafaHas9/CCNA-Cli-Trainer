// src/ui/terminal/terminal-view.js — renders a session's screen and owns the hidden input sink. [P1-14]
// Lines are set via textContent only (never innerHTML, even for user-typed text). Scrollback is
// capped at 2000 lines; the view stays pinned to the bottom unless the user scrolls up to read
// history (ARCH §4.2, this task's "Do").
CT.define('ui/terminal/terminal-view', ['ui/dom'], function (dom) {
  'use strict';

  var SCROLLBACK_LINES = 2000;
  var BOTTOM_SLACK_PX = 4;

  function capScrollback(text) {
    var lines = text.split('\n');
    if (lines.length <= SCROLLBACK_LINES) return text;
    return lines.slice(lines.length - SCROLLBACK_LINES).join('\n');
  }

  function create(root, session) {
    var wrap = dom.h('div', { className: 'ct-terminal-wrap' + (session.shell === 'windows' ? ' ct-terminal-windows' : '') });
    var screen = dom.h('pre', { className: 'ct-screen' });
    var committedSpan = dom.h('span', { className: 'ct-committed' });
    var beforeCursorSpan = dom.h('span', { className: 'ct-input-before' });
    var cursorSpan = dom.h('span', { className: 'ct-cursor' }, ' ');
    var afterCursorSpan = dom.h('span', { className: 'ct-input-after' });
    screen.appendChild(committedSpan);
    screen.appendChild(beforeCursorSpan);
    screen.appendChild(cursorSpan);
    screen.appendChild(afterCursorSpan);

    // The real focus/input target (ARCH P1-14 "Do": input goes to a hidden textarea). It carries
    // no visible text of its own — the <pre> above is the single source of rendered output — so a
    // screen reader or IME composing here doesn't duplicate anything on screen.
    var sink = dom.h('textarea', {
      className: 'ct-input-sink',
      'aria-hidden': 'true',
      autocomplete: 'off',
      autocapitalize: 'off',
      spellcheck: 'false'
    });

    wrap.appendChild(screen);
    wrap.appendChild(sink);
    root.appendChild(wrap);

    var pinnedToBottom = true;
    screen.addEventListener('scroll', function () {
      pinnedToBottom = screen.scrollTop + screen.clientHeight >= screen.scrollHeight - BOTTOM_SLACK_PX;
    });

    // Setting textContent replaces the text node, and that wipes any mouse selection inside it. The screen redraws every
    // 250 ms, so a span is only written when its text really changed: selected text stays selected long enough to copy.
    function setText(span, value) { if (span.textContent !== value) span.textContent = value; }

    function render() {
      setText(committedSpan, capScrollback(session.committedText()));
      var ed = session.editorState();
      setText(beforeCursorSpan, ed.buffer.slice(0, ed.cursor));
      var atCursor = ed.buffer.charAt(ed.cursor);
      setText(cursorSpan, atCursor || ' ');
      setText(afterCursorSpan, ed.buffer.slice(ed.cursor + 1));
      if (pinnedToBottom) screen.scrollTop = screen.scrollHeight;
    }

    function focus() { sink.focus(); }

    // Back to the prompt: from now on the view follows new output again (Enter or typing while scrolled up).
    function follow() { pinnedToBottom = true; }

    // Visual bell (IOS-BEHAVIOR §7). The reflow between remove and add restarts the animation.
    function bell() {
      screen.classList.remove('ct-bell');
      void screen.offsetWidth;
      screen.classList.add('ct-bell');
    }

    render();
    return { bell: bell, render: render, focus: focus, follow: follow, el: screen, sink: sink };
  }

  return { create: create, SCROLLBACK_LINES: SCROLLBACK_LINES };
});
