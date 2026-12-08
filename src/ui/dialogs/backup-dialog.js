// src/ui/dialogs/backup-dialog.js — modal: download / copy a backup, import from file or pasted text (ARCH §7.4). [P1-15]
CT.define('ui/dialogs/backup-dialog', ['ui/dom'], function (dom) {
  'use strict';

  function summaryLines(s) {
    return [
      'Exported: ' + s.exportedAt + (s.appVersion ? ' (app ' + s.appVersion + ')' : ''),
      'From install: ' + (s.installId || 'unknown'),
      s.attempts + ' attempt(s), ' + s.challenges + ' challenge record(s), ' + s.labs + ' saved lab(s)'
    ];
  }

  function button(label) { return dom.h('button', { className: 'ct-btn', type: 'button' }, label); }

  // deps: { prepareExport() -> {filename,url,text}, exportDone(), previewImport(text) -> {ok,errors,summary},
  //         applyImport(mode, alsoLabs) -> {ok,message}, canUndo(), undo() -> message }
  function open(host, deps) {
    var overlay = dom.h('div', { className: 'ct-modal-overlay' });
    var box = dom.h('div', { className: 'ct-modal ct-modal-wide', role: 'dialog', 'aria-label': 'Backup' });
    overlay.appendChild(box);
    box.appendChild(dom.h('h2', { className: 'ct-modal-title' }, 'Backup'));
    box.appendChild(dom.h('p', { className: 'ct-note' },
      'Your work is saved in this browser profile only. A private/InPrivate window, cleared site data or ' +
      'another PC will not see it — download a backup to move or protect it.'));

    var status = dom.h('p', { className: 'ct-status' });
    function say(text, isError) { status.textContent = text; status.className = 'ct-status' + (isError ? ' ct-status-error' : ''); }

    // ---- export ----
    box.appendChild(dom.h('h3', { className: 'ct-modal-sub' }, 'Export'));
    var exportRow = dom.h('div', { className: 'ct-modal-buttons' });
    var dl = button('Download backup file');
    var cp = button('Copy backup text');
    exportRow.appendChild(dl);
    exportRow.appendChild(cp);
    box.appendChild(exportRow);
    var fallbackArea = dom.h('textarea', { className: 'ct-textarea', readonly: 'readonly', rows: '4' });
    fallbackArea.hidden = true;
    box.appendChild(fallbackArea);

    dl.addEventListener('click', function () {
      var ex = deps.prepareExport();
      var a = dom.h('a', { href: ex.url, download: ex.filename });
      a.style.display = 'none';
      host.appendChild(a);
      a.click();
      host.removeChild(a);
      deps.exportDone();
      say('Downloaded ' + ex.filename + '.');
    });

    cp.addEventListener('click', function () {
      var ex = deps.prepareExport();
      function fallback() {
        fallbackArea.value = ex.text;
        fallbackArea.hidden = false;
        fallbackArea.focus();
        fallbackArea.select();
        say('Clipboard access was blocked — the text is selected below; press Ctrl+C.');
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(ex.text).then(function () {
          deps.exportDone();
          say('Backup text copied to the clipboard.');
        }, fallback);
      } else {
        fallback();
      }
    });

    // ---- import ----
    box.appendChild(dom.h('h3', { className: 'ct-modal-sub' }, 'Import'));
    var fileInput = dom.h('input', { type: 'file', accept: '.json,application/json' });
    box.appendChild(fileInput);
    var paste = dom.h('textarea', { className: 'ct-textarea', rows: '4', placeholder: 'Or paste backup text here' });
    box.appendChild(paste);
    var previewBtn = button('Preview import');
    box.appendChild(previewBtn);

    var preview = dom.h('div', { className: 'ct-preview' });
    preview.hidden = true;
    box.appendChild(preview);

    function showPreview(text) {
      dom.clear(preview);
      var r = deps.previewImport(text);
      preview.hidden = false;
      if (!r.ok) {
        r.errors.forEach(function (e) { preview.appendChild(dom.h('p', { className: 'ct-status-error' }, e)); });
        return;
      }
      summaryLines(r.summary).forEach(function (l) { preview.appendChild(dom.h('p', null, l)); });
      var mode = 'merge';
      var mergeLbl = dom.h('label', { className: 'ct-field' });
      var mergeRadio = dom.h('input', { type: 'radio', name: 'ct-import-mode', checked: 'checked' });
      mergeLbl.appendChild(mergeRadio);
      mergeLbl.appendChild(dom.h('span', null, 'Merge progress (recommended for home ↔ work)'));
      var replLbl = dom.h('label', { className: 'ct-field' });
      var replRadio = dom.h('input', { type: 'radio', name: 'ct-import-mode' });
      replLbl.appendChild(replRadio);
      replLbl.appendChild(dom.h('span', null, 'Replace everything'));
      var labsLbl = dom.h('label', { className: 'ct-field' });
      var labsBox = dom.h('input', { type: 'checkbox' });
      labsLbl.appendChild(labsBox);
      labsLbl.appendChild(dom.h('span', null, 'Also import the saved router config (hostname, interfaces, passwords). Otherwise the config currently in this browser is kept.'));
      mergeRadio.addEventListener('change', function () { mode = 'merge'; });
      replRadio.addEventListener('change', function () { mode = 'replace'; });
      var apply = button('Apply import');
      apply.addEventListener('click', function () {
        var res = deps.applyImport(mode, labsBox.checked);
        say(res.message, !res.ok);
        if (res.ok) { preview.hidden = true; refreshUndo(); }
      });
      [mergeLbl, replLbl, labsLbl, apply].forEach(function (el) { preview.appendChild(el); });
    }

    previewBtn.addEventListener('click', function () { showPreview(paste.value); });
    fileInput.addEventListener('change', function () {
      var file = fileInput.files && fileInput.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () { paste.value = String(reader.result); showPreview(paste.value); };
      reader.onerror = function () { say('That file could not be read.', true); };
      reader.readAsText(file);
    });

    // ---- undo + close ----
    var undoBtn = button('Undo last import');
    undoBtn.addEventListener('click', function () { say(deps.undo()); refreshUndo(); });
    function refreshUndo() { undoBtn.hidden = !deps.canUndo(); }
    refreshUndo();
    box.appendChild(undoBtn);

    box.appendChild(status);
    var closeRow = dom.h('div', { className: 'ct-modal-buttons' });
    var closeBtn = button('Close');
    closeBtn.setAttribute('data-dismiss', '');
    closeRow.appendChild(closeBtn);
    box.appendChild(closeRow);

    host.appendChild(overlay);
    dl.focus();
    function close() { if (overlay.parentNode) host.removeChild(overlay); }
    closeBtn.addEventListener('click', close);
    return { close: close };
  }

  return { open: open };
});
