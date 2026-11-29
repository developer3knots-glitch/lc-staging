/**
 * Build a PHP entry file by concatenating its *-parts fragments (preserves __DIR__).
 * Usage: node tools/build-php-from-parts.mjs <entry.php>
 *        node tools/build-php-from-parts.mjs --all
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));

function buildOne(entry) {
  const abs = path.resolve(entry);
  const base = path.basename(abs, '.php');
  const dir = path.join(path.dirname(abs), base + '-parts');
  if (!fs.existsSync(dir)) {
    console.warn('no parts', dir);
    return false;
  }
  const manPath = path.join(dir, 'modules.json');
  let files;
  if (fs.existsSync(manPath)) {
    const man = JSON.parse(fs.readFileSync(manPath, 'utf8'));
    files = man.map((r) => (typeof r === 'string' ? r : r.file || r));
  } else {
    files = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.php') || f.endsWith('.frag.php'))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }
  // Prefer .frag.php if present
  const frags = files.filter((f) => f.endsWith('.frag.php'));
  const use = frags.length ? frags : files.filter((f) => f.endsWith('.php'));
  const banner = `/** GENERATED from ${base}-parts — edit parts then: node tools/build-php-from-parts.mjs ${entry.replace(/\\/g, '/')} */\n`;
  let body = '';
  let first = true;
  for (const f of use) {
    // Strip UTF-8 BOM — mid-document BOM breaks HTML layout grids.
    let chunk = fs.readFileSync(path.join(dir, f), 'utf8').replace(/^\uFEFF/, '').replace(/\uFEFF/g, '');
    if (first) {
      first = false;
      if (/^\s*<\?php/i.test(chunk)) {
        // Keep opening tag, inject banner inside PHP so APIs don't leak pre-tag output
        body = chunk.replace(/^\s*<\?php\s*/i, `<?php\n${banner}`);
      } else {
        body = `<?php\n${banner}` + chunk;
      }
    } else {
      body += chunk;
    }
    if (!body.endsWith('\n')) body += '\n';
  }
  fs.writeFileSync(abs, body.replace(/^\uFEFF/, '').replace(/\uFEFF/g, ''));
  console.log('built', entry, 'lines', body.split(/\n/).length, 'from', use.length);
  return true;
}

const arg = process.argv[2];
if (arg === '--all') {
  const roots = ['admin', 'api', 'superadmin'];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    for (const e of fs.readdirSync(root, { withFileTypes: true })) {
      if (!e.isDirectory() || !e.name.endsWith('-parts')) continue;
      const name = e.name.replace(/-parts$/, '');
      buildOne(path.join(root, name + '.php'));
    }
  }
} else if (arg) {
  buildOne(arg);
} else {
  console.error('Usage: node tools/build-php-from-parts.mjs <entry.php>|--all');
  process.exit(1);
}
