/**
 * Pack a JS file into ≤maxLines modules by function boundaries.
 *
 * Usage:
 *   node tools/pack-js-by-functions.mjs <src.js> <outDir> [--max=200] [--strip-iife]
 *
 * Writes modules + modules.json inside outDir (relative paths).
 * Does NOT delete src (caller decides).
 */
import fs from 'fs';
import path from 'path';

const args = process.argv.slice(2);
const srcPath = args[0];
const outDir = args[1];
if (!srcPath || !outDir) {
  console.error('Usage: node tools/pack-js-by-functions.mjs <src.js> <outDir> [--max=200]');
  process.exit(1);
}
const maxArg = args.find((a) => a.startsWith('--max='));
const MAX = maxArg ? parseInt(maxArg.split('=')[1], 10) : 200;
const stripIife = args.includes('--strip-iife');

let text = fs.readFileSync(srcPath, 'utf8');
let lines = text.split('\n');

if (stripIife) {
  let start = 0;
  for (let i = 0; i < Math.min(15, lines.length); i++) {
    if (lines[i].includes("'use strict'") || lines[i].includes('"use strict"')) {
      start = i + 1;
      break;
    }
  }
  let end = lines.length - 1;
  while (end > start && !/^\}\)\(\)\s*;?\s*$/.test(lines[end].trim()) && !/^}\)\(\);?\s*$/.test(lines[end].trim())) {
    end--;
  }
  if (/^\}\)\(\)/.test(lines[end].trim())) {
    lines = lines.slice(start, end);
  } else {
    lines = lines.slice(start);
  }
}

function extractFnAt(bodyLines, lineIdx) {
  if (!/^\s*function [A-Za-z0-9_$]+\s*\(/.test(bodyLines[lineIdx]) &&
      !/^\s*(?:export\s+)?(?:async\s+)?function [A-Za-z0-9_$]+\s*\(/.test(bodyLines[lineIdx])) {
    return null;
  }
  const openIdx = bodyLines[lineIdx].indexOf('{');
  if (openIdx < 0) return null;
  let depth = 0;
  const buf = [];
  for (let j = lineIdx; j < bodyLines.length; j++) {
    const L = bodyLines[j];
    buf.push(L);
    for (let k = 0; k < L.length; k++) {
      if (L[k] === '{') depth++;
      else if (L[k] === '}') {
        depth--;
        if (depth === 0) {
          const name = (bodyLines[lineIdx].match(/function ([A-Za-z0-9_$]+)/) || [])[1] || 'fn';
          return { from: lineIdx, to: j, text: buf.join('\n'), name, lines: j - lineIdx + 1 };
        }
      }
    }
  }
  return null;
}

const segments = [];
let i = 0;
while (i < lines.length) {
  const fn = extractFnAt(lines, i);
  if (fn) {
    segments.push({ type: 'fn', ...fn });
    i = fn.to + 1;
    continue;
  }
  const chunk = [];
  while (i < lines.length && !extractFnAt(lines, i)) {
    chunk.push(lines[i]);
    i++;
  }
  const t = chunk.join('\n').replace(/\s+$/, '');
  if (t.trim()) segments.push({ type: 'code', text: t, lines: chunk.length });
}

fs.mkdirSync(outDir, { recursive: true });

const packs = [];
let bucket = [];
let bucketLines = 0;
let part = 1;

function flush(forceName) {
  if (!bucket.length) return;
  const body = bucket.join('\n\n').replace(/\n{3,}/g, '\n\n');
  const base = path.basename(srcPath).replace(/\.js$/i, '');
  const file = forceName || `${String(part).padStart(2, '0')}-${base}.js`;
  const out = `/**\n * ${path.relative('.', path.join(outDir, file)).replace(/\\/g, '/')} — split from ${path.basename(srcPath)}\n */\n${body}\n`;
  fs.writeFileSync(path.join(outDir, file), out);
  const n = out.split('\n').length;
  packs.push({ file, lines: n });
  console.log(String(n).padStart(4), file);
  part++;
  bucket = [];
  bucketLines = 0;
}

for (const seg of segments) {
  const block = seg.text;
  const bl = block.split('\n').length;

  // Single oversized function → own file (may still exceed MAX)
  if (seg.type === 'fn' && bl > MAX) {
    flush();
    bucket.push(block);
    flush(`${String(part).padStart(2, '0')}-${seg.name}.js`);
    continue;
  }

  if (bucketLines && bucketLines + bl + 1 > MAX) flush();
  bucket.push(block);
  bucketLines += bl + 1;
}
flush();

const manifest = packs.map((p) => ({
  file: path.relative('.', path.join(outDir, p.file)).replace(/\\/g, '/').replace(/^.*?admin-chat\//, '').replace(/^.*?widget\/src\//, ''),
  lines: p.lines
}));
// Store relative to outDir
const man = packs.map((p) => ({ file: p.file, lines: p.lines }));
fs.writeFileSync(path.join(outDir, 'modules.json'), JSON.stringify(man, null, 2));
console.log('wrote', packs.length, 'modules ->', outDir);
