// tools/check.js — static project rules: layering, headers, module ids, forbidden literals/APIs. [P1-02]
'use strict';

const fs = require('fs');
const path = require('path');
const { listFiles, readText, toModuleId } = require('./lib/sources');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');

const FORBIDDEN = [
  'fetch(', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'navigator.sendBeacon',
  'import(', 'importScripts', 'eval(', 'new Function', 'atob(', 'document.write',
  '@import', '<link', '<iframe', 'url(http', '.innerHTML ='
];

const TIME_RANDOM_PATTERNS = [/\bsetTimeout\s*\(/, /\bsetInterval\s*\(/, /\bDate\.now\s*\(/, /\bnew Date\s*\(/, /\bMath\.random\s*\(/];
const TIME_RANDOM_ALLOWED = ['src/sim/clock.js', 'src/util/hash.js', 'src/util/time.js'];

const ROLE_LITERALS = [/\bdev-r1\b/, /\bdev-sw1\b/, /(['"])R1\1/, /(['"])SW1\1/];

function relPath(p) { return path.relative(ROOT, p).split(path.sep).join('/'); }

function headerOk(text, isCss) {
  const first = (text.split(/\r?\n/)[0] || '').trim();
  if (isCss) return first.indexOf('/*') === 0 && first.indexOf('*/') > 2;
  return first.indexOf('//') === 0 && first.length > 3;
}

function isStubFile(text) {
  const lines = text.split(/\r?\n/);
  const rest = lines.slice(1).join('\n').trim();
  return rest.length === 0;
}

function main() {
  const errors = [];
  const infos = [];

  const jsFiles = listFiles(SRC, '.js');
  const cssFiles = listFiles(SRC, '.css');

  for (const f of jsFiles) {
    const rp = relPath(f);
    const text = readText(f);

    if (!headerOk(text, false)) errors.push(`${rp}:1: missing one-line header comment`);

    if (isStubFile(text)) {
      infos.push(`${rp}: INFO stub (header-only placeholder, not yet implemented)`);
      continue; // a stub has nothing else to check
    }

    const defineMatches = text.match(/CT\.define\(\s*['"]([^'"]+)['"]/g) || [];
    if (defineMatches.length > 1) errors.push(`${rp}: more than one CT.define in a single file`);
    if (defineMatches.length === 1) {
      const id = defineMatches[0].match(/['"]([^'"]+)['"]/)[1];
      const expected = toModuleId(rp);
      if (id !== expected) errors.push(`${rp}: CT.define id "${id}" does not match file path (expected "${expected}")`);
    }

    const layer = rp.split('/')[1];
    if (/CT\.requireAll\(/.test(text) && layer !== 'app') {
      errors.push(`${rp}: CT.requireAll used outside src/app/`);
    }

    const lines = text.split(/\r?\n/);
    lines.forEach((line, i) => {
      for (const pattern of FORBIDDEN) {
        if (line.indexOf(pattern) !== -1) errors.push(`${rp}:${i + 1}: forbidden pattern "${pattern}"`);
      }
      if (/\.innerHTML\s*=/.test(line) && rp.startsWith('src/ui/')) {
        errors.push(`${rp}:${i + 1}: innerHTML assignment in src/ui/ (use text nodes / textContent)`);
      }
      if (/\b(localStorage|sessionStorage)\b/.test(line) && rp !== 'src/store/storage.js') {
        errors.push(`${rp}:${i + 1}: localStorage/sessionStorage used outside src/store/storage.js`);
      }
      for (const pattern of TIME_RANDOM_PATTERNS) {
        if (pattern.test(line) && TIME_RANDOM_ALLOWED.indexOf(rp) === -1 && layer !== 'store') {
          errors.push(`${rp}:${i + 1}: time/random API "${line.match(pattern)[0]}" used outside sim/clock, util/hash, util/time or store/`);
        }
      }
      // Migrations describe a historical save's exact shape, so they may name its devices (like content/ presets).
      if (!rp.startsWith('src/content/') && !rp.startsWith('src/store/migrations/')) {
        for (const pattern of ROLE_LITERALS) {
          if (pattern.test(line)) errors.push(`${rp}:${i + 1}: hardcoded role/device-id literal outside src/content/`);
        }
      }
    });
  }

  for (const f of cssFiles) {
    const rp = relPath(f);
    const text = readText(f);
    if (!headerOk(text, true)) errors.push(`${rp}:1: missing one-line header comment`);
  }

  infos.forEach((i) => console.log(i));
  if (errors.length) {
    errors.forEach((e) => console.error(e));
    console.error(`check FAILED: ${errors.length} issue(s)`);
    process.exit(1);
  }
  console.log(`check OK: ${jsFiles.length} js + ${cssFiles.length} css files scanned, ${infos.length} stub(s)`);
}

main();
