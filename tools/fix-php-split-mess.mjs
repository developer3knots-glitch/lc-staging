import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));

/** Restore any *.bak-before-split next to php files */
function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      walk(p, acc);
    } else acc.push(p);
  }
  return acc;
}

let restored = 0;
for (const p of walk('.')) {
  if (!p.endsWith('.bak-before-split')) continue;
  const orig = p.slice(0, -'.bak-before-split'.length);
  fs.copyFileSync(p, orig);
  console.log('restored', orig);
  restored++;
}
console.log('restored count', restored);

// Remove mistaken out dir
const bad = path.resolve('--max=200');
if (fs.existsSync(bad)) {
  fs.rmSync(bad, { recursive: true, force: true });
  console.log('removed --max=200');
}
