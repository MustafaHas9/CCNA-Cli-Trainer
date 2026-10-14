// tools/lib/sources.js — file discovery and reading helpers for the build and test tools. [P1-01]
'use strict';

const fs = require('fs');
const path = require('path');

function listFiles(dir, ext) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFiles(full, ext));
    } else if (entry.isFile() && full.endsWith(ext)) {
      results.push(full.split(path.sep).join('/'));
    }
  }
  return results.sort();
}

function readText(filePath) {
  let text = fs.readFileSync(filePath, 'utf8');
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  return text;
}

function toModuleId(srcRelPath) {
  return srcRelPath.replace(/^src\//, '').replace(/\.js$/, '');
}

module.exports = { listFiles, readText, toModuleId };
