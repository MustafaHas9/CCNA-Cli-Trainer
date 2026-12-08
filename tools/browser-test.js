// tools/browser-test.js — builds the tests page and runs it headless in Edge. [P1-02]
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { build } = require('./build');

const ROOT = path.join(__dirname, '..');

function findEdge() {
  if (process.env.EDGE_PATH && fs.existsSync(process.env.EDGE_PATH)) return process.env.EDGE_PATH;
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return null;
}

function main() {
  const edge = findEdge();
  if (!edge) {
    console.error('Could not find msedge.exe. Set EDGE_PATH to its full path.');
    process.exit(1);
  }

  const result = build({ tests: true });
  if (!result.ok) {
    console.error('Build failed; cannot run browser tests.');
    process.exit(1);
  }

  const fileUrl = 'file:///' + result.outPath.split(path.sep).join('/');
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccna-trainer-tests-'));
  const outFile = path.join(profileDir, 'dump.html');

  try {
    const args = [
      '--headless=new', '--disable-gpu', '--no-first-run', '--edge-skip-compat-layer-relaunch',
      `--user-data-dir=${profileDir}`,
      '--virtual-time-budget=20000',
      '--dump-dom',
      fileUrl
    ];
    const proc = spawnSync(edge, args, { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 });
    if (proc.error) throw proc.error;
    const dom = proc.stdout || '';
    fs.writeFileSync(outFile, dom, 'utf8');

    const summaryMatch = dom.match(/<pre id="ct-test-summary">([^<]*)<\/pre>/);
    const summary = summaryMatch ? summaryMatch[1].trim() : null;
    const failuresMatch = dom.match(/<pre id="ct-test-failures">([\s\S]*?)<\/pre>/);
    const failures = failuresMatch ? failuresMatch[1].trim() : '';

    if (!summary) {
      console.error('Could not find #ct-test-summary in the rendered page. See ' + outFile);
      process.exit(1);
    }

    if (failures) console.log(failures);
    console.log(summary);
    process.exit(summary.indexOf('FAIL') === 0 ? 1 : 0);
  } finally {
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch (e) { /* best effort cleanup */ }
  }
}

main();
