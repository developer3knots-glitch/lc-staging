import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));

function lines(p) {
  return fs.readFileSync(p, 'utf8').split(/\n/).length;
}

for (const p of [
  'includes/pageviews/07-load.php',
  'includes/pageviews/07-build.php',
  'includes/pageviews/07-pack.php',
  'includes/pageviews/07-part.php',
]) {
  console.log(lines(p), p);
}

function walk(dir, pred, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['node_modules', 'backup', 'patches', '.git'].includes(e.name)) continue;
      walk(p, pred, acc);
    } else if (pred(e.name, p)) acc.push(p);
  }
  return acc;
}

let trimmedCss = 0;
for (const p of walk('assets/css', (name) => name.endsWith('.css') && !name.includes('-xtra'))) {
  const L = fs.readFileSync(p, 'utf8').split(/\n/);
  if (L.length <= 200 || L.length > 220) continue;
  const keep = L.slice(0, 185);
  const rest = L.slice(185);
  const xtra = p.replace(/\.css$/, '-xtra.css');
  fs.writeFileSync(xtra, rest.join('\n') + '\n');
  const importLine = `@import url("./${path.basename(xtra)}");`;
  fs.writeFileSync(p, keep.join('\n') + '\n' + importLine + '\n');
  console.log('css trim', p, '->', keep.length + 1, '+', rest.length);
  trimmedCss++;
}

function findModulesJson(start) {
  let d = path.dirname(start);
  for (let i = 0; i < 8; i++) {
    const m = path.join(d, 'modules.json');
    if (fs.existsSync(m)) return m;
    const parent = path.dirname(d);
    if (parent === d) break;
    d = parent;
  }
  return null;
}

for (const root of ['widget/src', 'assets/js']) {
  for (const p of walk(root, (name) => name.endsWith('.js'))) {
    const norm = p.replace(/\\/g, '/');
    if (norm.includes('realtime/server')) continue;
    if (norm.endsWith('-cont.js')) continue;
    const L = fs.readFileSync(p, 'utf8').split(/\n/);
    if (L.length <= 200 || L.length > 250) continue;
    const keep = L.slice(0, 185);
    const rest = L.slice(185);
    const dir = path.dirname(p);
    const base = path.basename(p, '.js');
    const extra = path.join(dir, base + '-cont.js');
    fs.writeFileSync(p, keep.join('\n') + '\n');
    fs.writeFileSync(extra, rest.join('\n') + '\n');
    const manPath = findModulesJson(p);
    if (!manPath) {
      console.log('js trim no modules.json', p);
      continue;
    }
    let man = JSON.parse(fs.readFileSync(manPath, 'utf8'));
    const arr = Array.isArray(man) ? man : man.modules || [];
    const absP = path.resolve(p);
    let found = -1;
    for (let i = 0; i < arr.length; i++) {
      const f = typeof arr[i] === 'string' ? arr[i] : arr[i].file;
      if (path.resolve(path.dirname(manPath), f) === absP) found = i;
    }
    if (found < 0) {
      console.log('js trim NO modules match', p);
      continue;
    }
    const relExtra = path.relative(path.dirname(manPath), extra).replace(/\\/g, '/');
    const proto = arr[found];
    const insert =
      typeof proto === 'string'
        ? relExtra
        : { ...proto, file: relExtra, id: (proto.id || base) + '-cont' };
    arr.splice(found + 1, 0, insert);
    if (Array.isArray(man)) man = arr;
    else man.modules = arr;
    fs.writeFileSync(manPath, JSON.stringify(man, null, 2) + '\n');
    console.log('js trim+modules', p);
  }
}

console.log('trimmed css count', trimmedCss);

for (const cmd of [
  'php -l includes/pageviews.php',
  'php -l includes/pageviews/07-part.php',
  'php -l includes/pageviews/07-load.php',
  'php -l includes/functions.php',
  'php -l includes/realtime.php',
  'php -l includes/ip-resume.php',
  'php -l includes/mail.php',
  'node tools/build-realtime-server.mjs',
]) {
  console.log('>', cmd);
  try {
    execSync(cmd, { stdio: 'inherit' });
  } catch (e) {
    console.error('FAIL', cmd);
  }
}

for (const bundle of ['widget/src-bundle.php', 'assets/js/admin-chat-bundle.php']) {
  try {
    const o = execSync(`php ${bundle}`, { encoding: 'utf8', maxBuffer: 30e6 });
    console.log(bundle, 'chars', o.length, 'lines', o.split(/\n/).length);
  } catch (e) {
    console.error('bundle fail', bundle, String(e.stderr || e.message).slice(0, 400));
  }
}

console.log('\\n=== remaining >200 ===');
execSync('node tools/list-large-files.mjs', { stdio: 'inherit' });
