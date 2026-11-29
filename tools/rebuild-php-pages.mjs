import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));

/** Restore entry from bak if present, then concat-split + build (fixes __DIR__). */
function redo(entry) {
  const bak = entry + '.bak-before-split';
  if (fs.existsSync(bak)) {
    fs.copyFileSync(bak, entry);
  }
  const partsDir = entry.replace(/\.php$/, '-parts');
  if (fs.existsSync(partsDir)) {
    fs.rmSync(partsDir, { recursive: true, force: true });
  }
  const n = fs.readFileSync(entry, 'utf8').split(/\n/).length;
  if (n <= 200) {
    console.log('skip small', entry, n);
    return;
  }
  execSync(
    `node tools/pack-php-concat.mjs "${entry.replace(/\\/g, '/')}" "${partsDir.replace(/\\/g, '/')}" --max=180`,
    { stdio: 'inherit' }
  );
  // pack writes temp loader — replace with generated concat
  execSync(`node tools/build-php-from-parts.mjs "${entry.replace(/\\/g, '/')}"`, { stdio: 'inherit' });
}

const entries = [];
for (const root of ['admin', 'api', 'superadmin']) {
  for (const e of fs.readdirSync(root)) {
    if (!e.endsWith('.php')) continue;
    if (e.includes('.bak')) continue;
    const p = path.join(root, e);
    const parts = p.replace(/\.php$/, '-parts');
    const bak = p + '.bak-before-split';
    if (fs.existsSync(parts) || fs.existsSync(bak) || fs.readFileSync(p, 'utf8').split(/\n/).length > 200) {
      entries.push(p);
    }
  }
}

for (const e of entries) {
  console.log('\n====', e);
  redo(e);
}

console.log('\nlint...');
for (const e of entries) {
  try {
    execSync(`php -l "${e}"`, { stdio: 'inherit' });
  } catch {
    console.error('lint fail', e);
  }
}

// Spot-check __DIR__ resolution: brands should mention ../includes from admin/
const brands = fs.readFileSync('admin/brands.php', 'utf8');
console.log('brands has GENERATED', brands.includes('GENERATED'));
console.log('brands __DIR__ includes', /__DIR__\s*\.\s*['\"]\/\.\.\/includes/.test(brands));

execSync('node tools/list-large-files.mjs', { stdio: 'inherit' });
