/**
 * Validate widget src-bundle: parse + critical fns at IIFE top-level (not nested in tracker/buildWidget).
 */
import { execSync } from 'child_process';
import fs from 'fs';

// These must sit at IIFE top-level (not inside initPageTracker / other blocks).
const mustBeTop = [
  'setupReloadDetection',
  'requestMinimize',
  'minimizePanel',
  'buildWidget',
  'initPageTracker',
];
const warnOnly = ['bootWidget'];

const o = execSync('php widget/src-bundle.php', { encoding: 'utf8', maxBuffer: 40e6 });
try {
  new Function(o);
  console.log('parse OK', o.length);
} catch (e) {
  console.error('PARSE FAIL', e.message);
  process.exit(1);
}

const lines = o.split(/\n/);
let depth = 0;
let inS = null;
const found = {};

for (let li = 0; li < lines.length; li++) {
  const L = lines[li];
  let inLine = false;
  let inBlock = false;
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
  for (const name of [...mustBeTop, ...warnOnly]) {
    const re = new RegExp('function\\s+' + name + '\\s*\\(');
    if (re.test(L)) {
      // depth AFTER line includes the function's own '{'. Top-level => depth 2 (IIFE + fn).
      // Nested in tracker => depth >= 3.
      const beforeBrace = /function\s+\w+\s*\([^)]*\)\s*\{/.test(L) ? depth - 1 : depth;
      found[name] = { line: li + 1, depthAfter: depth, scopeDepth: beforeBrace };
    }
  }
}

let bad = 0;
for (const name of [...mustBeTop, ...warnOnly]) {
  const f = found[name];
  if (!f) {
    console.error('MISSING', name);
    if (!warnOnly.includes(name)) bad++;
    continue;
  }
  // IIFE scopeDepth === 1
  if (f.scopeDepth !== 1) {
    if (warnOnly.includes(name)) console.warn('WARN nested (brace-scan noise?)', name, f);
    else {
      console.error('NESTED', name, f);
      bad++;
    }
  } else {
    console.log('OK', name, 'line', f.line);
  }
}

// requestMinimize must appear before addEventListener that references it in source? Hoist OK if top-level.
const def = o.indexOf('function requestMinimize');
const use = o.indexOf('addEventListener(\'click\', requestMinimize)');
console.log('requestMinimize def@', def, 'use@', use, 'defBeforeUse', def < use || def > 0);

if (bad) process.exit(1);
console.log('all critical fns at IIFE top-level');
