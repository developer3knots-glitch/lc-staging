import fs from 'fs';
import { execSync } from 'child_process';

function netBraces(t) {
  let d = 0;
  let s = null;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    const n = t[i + 1];
    if (s) {
      if (c === '\\') {
        i++;
        continue;
      }
      if (c === s) s = null;
      continue;
    }
    if (c === '/' && n === '/') {
      while (i < t.length && t[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && n === '*') {
      i += 2;
      while (i < t.length && !(t[i] === '*' && t[i + 1] === '/')) i++;
      i++;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      s = c;
      continue;
    }
    if (c === '{') d++;
    if (c === '}') d--;
  }
  return d;
}

// Fix visitors: strip leftover outer IIFE open from 01 if present
const v01 = 'assets/js/admin-visitors/01-admin-visitors.js';
let v = fs.readFileSync(v01, 'utf8');
if (/^\s*\(function\s*\(/.test(v) || /\/\*[\s\S]*?\*\/\s*\(function\s*\(/.test(v)) {
  // leave to stripper — instead ensure last file closes OR remove open from 01
  console.log('visitors 01 starts with IIFE-ish', v.slice(0, 120));
}

// Check admin-chat modules for format-cont
const chatMan = JSON.parse(fs.readFileSync('assets/js/admin-chat/modules.json', 'utf8'));
const chatFiles = chatMan.map((r) => r.file || r);
const formatCont = 'details/format-parts/01-format-cont.js';
if (fs.existsSync('assets/js/admin-chat/' + formatCont) && !chatFiles.includes(formatCont)) {
  const idx = chatFiles.findIndex((f) => f.includes('01-format.js'));
  if (idx >= 0) {
    chatMan.splice(idx + 1, 0, { file: formatCont, desc: formatCont });
    fs.writeFileSync('assets/js/admin-chat/modules.json', JSON.stringify(chatMan, null, 2) + '\n');
    console.log('inserted', formatCont);
  }
}

// Also insert any other missing -cont under admin-chat
function walk(dir, base = '') {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? base + '/' + e.name : e.name;
    if (e.isDirectory()) out.push(...walk(dir + '/' + e.name, rel));
    else if (e.name.endsWith('-cont.js')) out.push(rel.replace(/\\/g, '/'));
  }
  return out;
}
const man2 = JSON.parse(fs.readFileSync('assets/js/admin-chat/modules.json', 'utf8'));
const files2 = man2.map((r) => r.file || r);
let changed = false;
for (const cont of walk('assets/js/admin-chat')) {
  if (files2.includes(cont)) continue;
  const parent = cont.replace(/-cont\.js$/, '.js');
  const idx = files2.indexOf(parent);
  if (idx >= 0) {
    man2.splice(idx + 1, 0, { file: cont, desc: cont });
    files2.splice(idx + 1, 0, cont);
    changed = true;
    console.log('chat +', cont);
  } else {
    console.log('chat orphan cont', cont, 'parent', parent);
  }
}
if (changed) fs.writeFileSync('assets/js/admin-chat/modules.json', JSON.stringify(man2, null, 2) + '\n');

for (const name of ['admin-chat', 'admin-visitors', 'lc-chat-attachments', 'admin-brands']) {
  const out = execSync('php assets/js/' + name + '-bundle.php', { encoding: 'utf8', maxBuffer: 30e6 });
  console.log(name, 'net', netBraces(out));
  try {
    new Function(out);
    console.log(name, 'PARSE OK');
  } catch (e) {
    console.log(name, 'FAIL', e.message);
  }
}
