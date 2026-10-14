// tools/test.js — runs all unit/transcript/challenge tests headless in a Node vm context. [P1-02]
'use strict';

const vm = require('vm');
const path = require('path');
const { listFiles, readText } = require('./lib/sources');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const TESTS = path.join(ROOT, 'tests');

function buildContext() {
  const sandbox = { console: console };
  sandbox.global = sandbox;
  vm.createContext(sandbox);
  return sandbox;
}

function loadFile(sandbox, absPath) {
  const text = readText(absPath);
  const rel = path.relative(ROOT, absPath).split(path.sep).join('/');
  const script = new vm.Script(text, { filename: rel });
  script.runInContext(sandbox);
}

function loadAll(sandbox) {
  const loader = path.join(SRC, 'boot', 'loader.js');
  const start = path.join(SRC, 'boot', 'start.js');
  loadFile(sandbox, loader);

  const srcFiles = listFiles(SRC, '.js').filter((p) => p !== loader.split(path.sep).join('/') && p !== start.split(path.sep).join('/'));
  srcFiles.sort().forEach((p) => loadFile(sandbox, p));

  const testFiles = listFiles(TESTS, '.js').sort();
  testFiles.forEach((p) => loadFile(sandbox, p));
}

function formatFailure(f) {
  const lines = [];
  lines.push('FAIL ' + f.label);
  const msg = f.error && f.error.message ? f.error.message : String(f.error);
  msg.split('\n').forEach((l) => lines.push('  ' + l));
  return lines.join('\n');
}

function main() {
  const args = process.argv.slice(2);
  const verbose = args.includes('--verbose');
  const filter = args.find((a) => a !== '--verbose');

  const sandbox = buildContext();
  loadAll(sandbox);

  const runner = sandbox.CT.require('tests/lib/runner');
  const results = runner.run({ env: 'node', filter: filter });

  if (verbose) {
    results.cases.forEach((c) => console.log((c.ok ? 'PASS ' : 'FAIL ') + c.label));
  }
  results.failures.forEach((f) => console.log(formatFailure(f)));

  console.log((results.failed === 0 ? 'PASS ' : 'FAIL ') + results.passed + '/' + results.total);
  process.exit(results.failed === 0 ? 0 : 1);
}

main();
