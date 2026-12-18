// src/app/challenge-area.js — the challenge side of the app: list view, detail view and the controller behind them. [P3-05]
CT.define('app/challenge-area', [
  'app/challenge-controller', 'app/actions', 'ui/views/challenge-list-view', 'ui/views/challenge-view'
], function (challengeController, actions, listView, detailView) {
  'use strict';

  // opts: { shell, listHost, detailHost, env, clock, state, persist, showView(name), onProgress() }
  function create(opts) {
    var byId = {};
    opts.env.challenges.forEach(function (c) { byId[c.id] = c; });

    var controller = challengeController.create({
      env: opts.env, clock: opts.clock, settings: opts.state.settings,
      now: function () { return opts.persist.now(); },
      onAttemptEnd: function (attempt) {
        actions.recordAttempt(opts.persist, attempt);
        if (opts.onProgress) opts.onProgress();
      }
    });

    var list = listView.create(opts.listHost, {
      challenges: opts.env.challenges,
      maxDay: function () { return opts.state.settings.courseDay; },
      statusOf: function (id) { return actions.challengeStatus(opts.persist, id); },
      onOpen: function (id) { open(id); }
    });

    var detail = detailView.create(opts.detailHost, {
      overlayHost: opts.shell.overlayHost,
      setAbortVisible: opts.shell.setAbortVisible,
      onBack: function () {
        controller.leave();
        detail.close();
        list.render();
        opts.showView('challenges');
      },
      onCheck: function () { controller.check(); },
      onAnswer: function (i) { controller.answer(i); },
      onHint: function () { controller.hint(); },
      onGiveUp: function () { controller.giveUp(); },
      onReset: function () { controller.reset(); },
      labOpts: function (state) {
        return {
          terminals: state.runtime.entries.map(function (e) {
            return { id: e.id, title: function () { return e.device.running.hostname; }, session: e.session };
          }),
          snapshot: function () { return actions.topologySnapshot(state.lab); }
        };
      }
    });

    function open(id) {
      var state = controller.start(byId[id]);
      detail.open(state);
      opts.showView('challenge');
    }

    return {
      open: open,
      renderList: function () { list.render(); },
      showStatus: function (status) { list.setStatus(status); },
      // Called on a short timer while the detail view is showing: recall challenges complete themselves.
      tick: function () { controller.poll(); detail.render(); },
      abort: function () { detail.abort(); },
      focus: function () { detail.focus(); }
    };
  }

  return { create: create };
});
