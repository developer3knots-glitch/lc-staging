import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));

execSync('node tools/fix-php-split-mess.mjs', { stdio: 'inherit' });

function collect(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name.endsWith('-parts')) continue;
      collect(p, acc);
    } else if (e.name.endsWith('.php') && !e.name.includes('.bak')) {
      const n = fs.readFileSync(p, 'utf8').split(/\n/).length;
      if (n > 200) acc.push(p);
    }
  }
  return acc;
}

const adminPages = [...collect('admin'), ...collect('superadmin')];
const apiPages = collect('api');

for (const src of adminPages) {
  const out = path.join(path.dirname(src), path.basename(src, '.php') + '-parts');
  console.log('\n=== balanced', src, '===');
  execSync(
    `node tools/pack-php-balanced.mjs "${src.replace(/\\/g, '/')}" "${out.replace(/\\/g, '/')}" --max=200`,
    { stdio: 'inherit' }
  );
}

for (const src of apiPages) {
  const out = path.join(path.dirname(src), path.basename(src, '.php') + '-parts');
  console.log('\n=== concat', src, '===');
  execSync(
    `node tools/pack-php-concat.mjs "${src.replace(/\\/g, '/')}" "${out.replace(/\\/g, '/')}" --max=180`,
    { stdio: 'inherit' }
  );
}

console.log('\nphp -l ...');
for (const src of [...adminPages, ...apiPages]) {
  try {
    execSync(`php -l "${src}"`, { stdio: 'inherit' });
  } catch {
    console.error('lint fail', src);
  }
  // also lint first part when balanced
  const part1 = path.join(path.dirname(src), path.basename(src, '.php') + '-parts', `01-${path.basename(src, '.php')}.php`);
  if (fs.existsSync(part1)) {
    try {
      execSync(`php -l "${part1}"`, { stdio: 'pipe' });
    } catch (e) {
      console.error('part1 lint fail', part1, String(e.stderr || '').slice(0, 200));
    }
  }
}

console.log('\nremaining:');
execSync('node tools/list-large-files.mjs', { stdio: 'inherit' });
