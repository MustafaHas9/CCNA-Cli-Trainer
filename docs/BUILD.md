# BUILD — build script specification (`tools/build.js`)

## 1. Choice: plain Node.js, no packages
Node 24 or newer is recommended. JavaScript tooling shares the language and module format with the app,
handles UTF-8 reliably (Windows PowerShell 5.1 defaults to ANSI/BOM encodings in places), and also powers the
headless test runner. Only built-in modules are allowed: `fs`, `path`, `vm`, `child_process`, `os`, `url`.
Node is needed **only to build**. The output HTML has no runtime dependencies.

## 2. Inputs
| Input | Rule |
|---|---|
| `src/index.template.html` | The page shell. Contains the CSP meta and the placeholders in §3. |
| CSS | `src/ui/styles/base.css` first, then every other `src/**/*.css` sorted by path. |
| JS (app build) | `src/boot/loader.js` first, then every `src/**/*.js` sorted by path, except `src/boot/start.js`, which comes last. |
| JS (tests build) | As above plus every `tests/**/*.js` (sorted), inserted before `src/boot/start.js`. |
| Version | `src/app/version.js` is a normal module; the build also reads its `version` string with a regex for the banner and summary. |

`tools/lib/sources.js` provides: `listFiles(dir, ext)` (recursive, sorted, forward slashes), `readText(path)`
(UTF-8, strips a BOM if present), `toModuleId(path)`.

## 3. Template placeholders
```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src 'none'; connect-src 'none'; media-src 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'; form-action 'none'; base-uri 'none'">
<title>CCNA CLI Trainer</title>
<style>/*CT:STYLES*/</style>
</head>
<body>
<div id="app"></div>
<script>/*CT:SCRIPTS*/</script>
</body>
</html>
```
- `/*CT:STYLES*/` → concatenated CSS, each file preceded by `/* ---- src/ui/styles/x.css ---- */`.
- `/*CT:SCRIPTS*/` → `window.CT_ENTRY = 'app/main';` (or `'tests/lib/browser-runner'` for the tests build), then
  each JS file preceded by `// ---- src/engine/matcher.js ----` and followed by `\n;\n`.
- A comment `<!-- CCNA CLI Trainer v{version} built {ISO time} -->` is inserted right after `<!doctype html>`.
- `src/boot/start.js` calls `CT.require(window.CT_ENTRY).start(document.getElementById('app'))` on
  `DOMContentLoaded`. Any startup exception is shown in `#app` as plain text (a developer aid).

## 4. Escaping and assembly rules
- Inside the scripts, replace every `</script` with `<\/script` and every `<!--` with `<\!--`.
- Inside the styles, reject (error) any `</style`.
- Normalize line endings to `\n`. Write the output as UTF-8 **without BOM**.
- The output is deterministic apart from the build comment.

## 5. Checks (build fails with exit code 1 and `file:line` messages)
1. **Forbidden patterns** in every JS/CSS/HTML source: `fetch(`, `XMLHttpRequest`, `WebSocket`, `EventSource`,
   `navigator.sendBeacon`, `import(`, `importScripts`, `eval(`, `new Function`, `atob(`, `document.write`,
   `@import`, `<link`, `<iframe`, `<img src=` (non-data), `url(http`, `.innerHTML =` (UI must use text nodes).
   Plain strings that merely contain `http://` (e.g. `Technical Support: http://www.cisco.com/techsupport` in show
   version text) are allowed: they are output text, not requests.
2. **Final HTML checks:** exactly one `<style>` and one `<script>`; no `src=`/`href=` attributes except `href="#..."`;
   the CSP meta is present and unchanged; `<meta charset="utf-8">` is first in `<head>`.
3. **Size budget** of the final file: `> 1.5 MB` prints a WARN, `> 2 MB` is an error. (The hard platform limit is
   25 MB; the realistic target is < 1 MB.) The tests build has its own budget: warn 3 MB, fail 5 MB.
4. **Header comments**: every `src/**/*.js` and `*.css` starts with its one-line header (also checked by
   `tools/check.js`).

## 6. CLI and output
```
node tools/build.js            # app only
node tools/build.js --tests    # app + tests page
node tools/build.js --check    # run checks, write nothing
```
Summary line (one per output file):
```
dist/ccna-cli-trainer.html  183.4 KB  (budget 1536 KB)  OK
dist/ccna-cli-trainer.tests.html  402.9 KB  (budget 3072 KB)  OK
```
Warnings start with `WARN`, errors with `ERROR`. The exit code is 0 only without errors.

## 7. Release procedure (per phase)
1. `node tools/test.js` → green. 2. `node tools/check.js` → clean. 3. `node tools/build.js --tests` and
   `node tools/browser-test.js` → green. 4. Bump `src/app/version.js`. 5. `node tools/build.js`.
6. Copy `dist/ccna-cli-trainer.html` to your email/OneDrive. Keep the previous release next to it as a fallback.
