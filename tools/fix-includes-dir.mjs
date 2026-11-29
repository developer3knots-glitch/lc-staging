/**
 * After splitting includes/*.php into includes/<name>/ parts, __DIR__ inside
 * those parts points at the subfolder. Rewrite sibling include paths to /../
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));

const topLevel = new Set(
  fs
    .readdirSync('includes')
    .filter((f) => f.endsWith('.php'))
    .map((f) => f)
);

// Also common local config files that live in includes/
for (const extra of [
  'cors.php',
  'db.php',
  'countries.php',
  'details-rail.php',
  'reactions.php',
  'transcript.php',
  'config.realtime.local.php',
  'vapid-keys.local.php',
  'web-push.php',
  'functions.php',
  'ip-resume.php',
]) {
  topLevel.add(extra);
}

function fixFile(filePath) {
  let t = fs.readFileSync(filePath, 'utf8');
  const before = t;
  // __DIR__ . '/something.php'  -> __DIR__ . '/../something.php' when something is a top-level include
  t = t.replace(/__DIR__\s*\.\s*(['"])\/(?!\.\.)([^'"]+)\1/g, (m, q, rel) => {
    const base = rel.split('/').pop();
    // keep same-folder part requires like 07-load.php, 01-part.php, _header.php
    if (/^\d{2}-/.test(base) || base.startsWith('_') || base.includes('07-')) {
      return m;
    }
    if (topLevel.has(base) || topLevel.has(rel) || rel.endsWith('.local.php')) {
      return `__DIR__ . ${q}/../${rel}${q}`;
    }
    // Heuristic: single-segment .php that isn't a known part file name
    if (!rel.includes('/') && rel.endsWith('.php') && !/^\d{2}-part\.php$/.test(rel)) {
      return `__DIR__ . ${q}/../${rel}${q}`;
    }
    return m;
  });
  if (t !== before) {
    fs.writeFileSync(filePath, t);
    return true;
  }
  return false;
}

let n = 0;
for (const e of fs.readdirSync('includes', { withFileTypes: true })) {
  if (!e.isDirectory()) continue;
  const dir = path.join('includes', e.name);
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.php')) continue;
    const p = path.join(dir, f);
    if (fixFile(p)) {
      console.log('fixed', p);
      n++;
    }
  }
}
console.log('files fixed', n);

// Smoke: load functions
import { execSync } from 'child_process';
try {
  execSync('php tools/smoke-php-boot.php', { stdio: 'inherit' });
} catch {
  console.error('smoke failed');
  process.exit(1);
}
