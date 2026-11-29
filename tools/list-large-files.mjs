import fs from 'fs';
import path from 'path';

const skipDir = new Set(['node_modules', '.git', 'vendor', 'backup', 'backups', 'patches', 'tools']);
const exts = new Set(['.js', '.php', '.css', '.mjs']);
const out = [];
const generated = [];

function isGenerated(text, rel) {
  if (/GENERATED from/i.test(text.slice(0, 400))) return true;
  if (rel === 'realtime/server/server.js') return true;
  if (/\.restored-mono\.bak$/i.test(rel)) return true;
  if (rel.startsWith('tools/_patched/')) return true;
  return false;
}

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipDir.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.isFile() && exts.has(path.extname(e.name).toLowerCase())) {
      if (/\.bak/i.test(e.name)) continue;
      try {
        const text = fs.readFileSync(p, 'utf8');
        const n = text.split('\n').length;
        if (n <= 200) continue;
        const rel = p.replace(/\\/g, '/');
        if (isGenerated(text, rel)) generated.push({ p: rel, n });
        else out.push({ p: rel, n });
      } catch {}
    }
  }
}

walk('.');
out.sort((a, b) => b.n - a.n);
generated.sort((a, b) => b.n - a.n);
console.log('editable >200:', out.length);
out.forEach((r) => console.log(String(r.n).padStart(5), r.p));
console.log('generated >200 (ok):', generated.length);
generated.slice(0, 15).forEach((r) => console.log(String(r.n).padStart(5), r.p));
if (generated.length > 15) console.log(' ... +' + (generated.length - 15) + ' more');
