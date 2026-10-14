// tools/build.js — assembles src/ (and optionally tests/) into dist/*.html with budget and safety checks. [P1-01]
'use strict';

const fs = require('fs');
const path = require('path');
const { listFiles, readText } = require('./lib/sources');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const TESTS = path.join(ROOT, 'tests');
const DIST = path.join(ROOT, 'dist');

const FORBIDDEN = [
  'fetch(', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'navigator.sendBeacon',
  'import(', 'importScripts', 'eval(', 'new Function', 'atob(', 'document.write',
  '@import', '<link', '<iframe', 'url(http', '.innerHTML ='
];

function relPath(p) {
  return path.relative(ROOT, p).split(path.sep).join('/');
}

function checkForbidden(rp, text) {
  const errors = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    for (const pattern of FORBIDDEN) {
      if (line.indexOf(pattern) !== -1) {
        errors.push(`${rp}:${i + 1}: ERROR forbidden pattern "${pattern}"`);
      }
    }
    const imgMatch = line.match(/<img\s+src=["']([^"']*)["']/i);
    if (imgMatch && imgMatch[1].indexOf('data:') !== 0) {
      errors.push(`${rp}:${i + 1}: ERROR forbidden pattern "<img src=" (non-data)`);
    }
  });
  return errors;
}

function headerOk(text) {
  const first = (text.split(/\r?\n/)[0] || '').trim();
  if (first.indexOf('/*') === 0) return first.indexOf('*/') > 2;
  if (first.indexOf('//') === 0) return first.length > 3;
  return false;
}

function orderedCss() {
  const dir = path.join(SRC, 'ui', 'styles');
  const all = listFiles(dir, '.css');
  const base = all.filter((p) => p.endsWith('/base.css'));
  const rest = all.filter((p) => !p.endsWith('/base.css')).sort();
  return base.concat(rest);
}

function orderedJs(includeTests) {
  const loader = path.join(SRC, 'boot', 'loader.js').split(path.sep).join('/');
  const start = path.join(SRC, 'boot', 'start.js').split(path.sep).join('/');
  let all = listFiles(SRC, '.js').filter((p) => p !== loader && p !== start);
  all.sort();
  const testFiles = includeTests ? listFiles(TESTS, '.js').sort() : [];
  return [loader].concat(all, testFiles, [start]);
}

function build(opts) {
  opts = opts || {};
  const includeTests = !!opts.tests;
  const errors = [];
  const warnings = [];

  let cssOut = '';
  for (const f of orderedCss()) {
    const rp = relPath(f);
    const text = readText(f);
    if (!headerOk(text)) errors.push(`${rp}:1: ERROR missing one-line header comment`);
    errors.push(...checkForbidden(rp, text));
    cssOut += `/* ---- ${rp} ---- */\n${text}\n`;
  }

  let jsOut = `window.CT_ENTRY = ${JSON.stringify(includeTests ? 'tests/lib/browser-runner' : 'app/main')};\n`;
  for (const f of orderedJs(includeTests)) {
    const rp = relPath(f);
    const text = readText(f);
    if (!rp.startsWith('tests/') && !headerOk(text)) {
      errors.push(`${rp}:1: ERROR missing one-line header comment`);
    }
    errors.push(...checkForbidden(rp, text));
    const escaped = text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
    jsOut += `// ---- ${rp} ----\n${escaped}\n;\n`;
  }

  if (errors.length) {
    errors.forEach((e) => console.error(e));
    return { ok: false, errors, warnings };
  }

  let html = readText(path.join(SRC, 'index.template.html'));
  html = html.replace('/*CT:STYLES*/', () => cssOut);
  html = html.replace('/*CT:SCRIPTS*/', () => jsOut);

  const versionText = readText(path.join(SRC, 'app', 'version.js'));
  const versionMatch = versionText.match(/version:\s*['"]([^'"]+)['"]/);
  const version = versionMatch ? versionMatch[1] : '0.0.0-dev';
  html = html.replace('<!doctype html>', `<!doctype html>\n<!-- CCNA CLI Trainer v${version} built ${new Date().toISOString()} -->`);
  html = html.replace(/\r\n/g, '\n');

  const styleCount = (html.match(/<style[ >]/gi) || []).length;
  const scriptCount = (html.match(/<script[ >]/gi) || []).length;
  if (styleCount !== 1) errors.push(`ERROR expected exactly one <style>, found ${styleCount}`);
  if (scriptCount !== 1) errors.push(`ERROR expected exactly one <script>, found ${scriptCount}`);
  if (!/Content-Security-Policy/.test(html)) errors.push('ERROR missing CSP meta tag');
  const extRefs = html.match(/\s(?:src|href)=(["'])(?!#)(?!data:)[^"']*\1/gi) || [];
  if (extRefs.length) errors.push(`ERROR external src/href attribute found: ${extRefs[0]}`);

  if (errors.length) {
    errors.forEach((e) => console.error(e));
    return { ok: false, errors, warnings };
  }

  if (opts.check) return { ok: true, errors, warnings, html, version };

  if (!fs.existsSync(DIST)) fs.mkdirSync(DIST, { recursive: true });
  const outName = includeTests ? 'ccna-cli-trainer.tests.html' : 'ccna-cli-trainer.html';
  const outPath = path.join(DIST, outName);
  fs.writeFileSync(outPath, html, 'utf8');

  const sizeKb = Buffer.byteLength(html, 'utf8') / 1024;
  const warnBudget = includeTests ? 3072 : 1536;
  const failBudget = includeTests ? 5120 : 2048;
  let status = 'OK';
  if (sizeKb > failBudget) {
    status = 'ERROR';
    errors.push(`ERROR ${outName} is ${sizeKb.toFixed(1)} KB, over the ${failBudget} KB limit`);
  } else if (sizeKb > warnBudget) {
    status = 'WARN';
    warnings.push(`WARN ${outName} is ${sizeKb.toFixed(1)} KB, over the ${warnBudget} KB budget`);
  }

  console.log(`${relPath(outPath)}  ${sizeKb.toFixed(1)} KB  (budget ${warnBudget} KB)  ${status}`);
  warnings.forEach((w) => console.warn(w));
  errors.forEach((e) => console.error(e));

  return { ok: errors.length === 0, errors, warnings, outPath, sizeKb };
}

function main() {
  const args = process.argv.slice(2);
  const opts = { tests: args.includes('--tests'), check: args.includes('--check') };
  if (opts.check) {
    const r1 = build({ tests: false, check: true });
    const r2 = build({ tests: true, check: true });
    process.exit(r1.ok && r2.ok ? 0 : 1);
  }
  const results = [build({ tests: false })];
  if (opts.tests) results.push(build({ tests: true }));
  process.exit(results.every((r) => r.ok) ? 0 : 1);
}

if (require.main === module) main();
module.exports = { build };
