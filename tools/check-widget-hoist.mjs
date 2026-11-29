import { execSync } from 'child_process';
import fs from 'fs';

const o = execSync('php widget/src-bundle.php', { encoding: 'utf8', maxBuffer: 40e6 });
const lines = o.split(/\n/);
let depth = 0;
let inS = null;

for (let li = 0; li < lines.length; li++) {
  const L = lines[li];
  let inLine = false;
  let inBlock = false;
  // reset line comment each line; block can span — simplified per-line for // 
  for (let i = 0; i < L.length; i++) {
    const c = L[i];
    const n = L[i + 1];
    if (inBlock) {
      if (c === '*' && n === '/') {
        inBlock = false;
        i++;
      }
      continue;
    }
    if (inLine) continue;
    if (inS) {
      if (c === '\\') {
        i++;
        continue;
      }
      if (c === inS) inS = null;
      continue;
    }
    if (c === '/' && n === '/') {
      inLine = true;
      i++;
      continue;
    }
    if (c === '/' && n === '*') {
      inBlock = true;
      i++;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      inS = c;
      continue;
    }
    if (c === '{') depth++;
    if (c === '}') depth = Math.max(0, depth - 1);
  }
  if (/setupReloadDetection\s*\(/.test(L) && !/function\s+setupReloadDetection/.test(L)) {
    console.log('CALL', li + 1, 'depth', depth, L.trim().slice(0, 100));
  }
  if (/function\s+setupReloadDetection/.test(L)) {
    console.log('DEF ', li + 1, 'depth', depth, L.trim().slice(0, 100));
  }
  if (/function\s+setupSiteNavigationDetection/.test(L)) {
    console.log('DEF siteNav', li + 1, 'depth', depth);
  }
}
console.log('end depth', depth);

// Per-module cumulative depth after each module
const man = JSON.parse(fs.readFileSync('widget/src/modules.json', 'utf8'));
depth = 0;
inS = null;
let body = "(function () {\n'use strict';\n";
function feed(text) {
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const n = text[i + 1];
    if (inS) {
      if (c === '\\') {
        i++;
        continue;
      }
      if (c === inS) inS = null;
      continue;
    }
    if (c === '/' && n === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && n === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++;
      i++;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      inS = c;
      continue;
    }
    if (c === '{') depth++;
    if (c === '}') depth = Math.max(0, depth - 1);
  }
}
feed(body);
for (const row of man) {
  const t = fs.readFileSync('widget/src/' + row.file, 'utf8');
  feed(t);
  if (depth !== 1) {
    // IIFE adds 1
    console.log('after', row.file, 'depth', depth);
  }
}
console.log('final depth (expect 1 for open IIFE)', depth);
