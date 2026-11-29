import { execSync } from 'child_process';
import fs from 'fs';

const man = JSON.parse(fs.readFileSync('widget/src/modules.json', 'utf8'));
let depth = 0;
let inS = null;

function feed(text, label) {
  const start = depth;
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
    if (c === '}') {
      depth--;
      if (depth < 1) {
        // find line
        const line = text.slice(0, i).split(/\n/).length;
        console.log('UNDERFLOW', label, 'lineInFile', line, 'depth', depth, 'snippet', JSON.stringify(text.slice(Math.max(0, i - 40), i + 20)));
      }
    }
  }
  console.log(String(depth).padStart(2), String(depth - start).padStart(3), label);
}

feed("(function () {\n'use strict';\n", 'IIFE-open');
for (const row of man) {
  const f = row.file || row;
  feed(fs.readFileSync('widget/src/' + f, 'utf8') + '\n', f);
}
feed('\n})();\n', 'IIFE-close');
console.log('final', depth);
