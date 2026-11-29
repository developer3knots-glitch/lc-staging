import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));

function run(cmd) {
  console.log('>', cmd);
  execSync(cmd, { stdio: 'inherit' });
}

function walkLarge(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkLarge(p, acc);
    else if (e.name.endsWith('.js') && !e.name.includes('.bak') && !e.name.endsWith('.splitting')) {
      const n = fs.readFileSync(p, 'utf8').split('\n').length;
      if (n > 200) acc.push(p);
    }
  }
  return acc;
}

function listJs(dir, base = '') {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const ents = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true })
  );
  for (const e of ents) {
    const rel = base ? base + '/' + e.name : e.name;
    if (e.isDirectory()) out.push(...listJs(path.join(dir, e.name), rel));
    else if (e.name.endsWith('.js')) out.push(rel.replace(/\\/g, '/'));
  }
  return out;
}

function packJsLines(src, outDir, prefix) {
  fs.mkdirSync(outDir, { recursive: true });
  run(`node tools/pack-by-lines.mjs "${src.replace(/\\/g, '/')}" "${outDir.replace(/\\/g, '/')}" --max=200 --prefix=${prefix}`);
}

function packPhp(src, outDir) {
  const bak = src + '.bak-before-split';
  if (!fs.existsSync(bak)) fs.copyFileSync(src, bak);
  run(`node tools/pack-php-functions.mjs "${src}" "${outDir}" --max=200 --loader="${src}"`);
}

function packCss(src, outDir) {
  const bak = src + '.bak-before-split';
  if (!fs.existsSync(bak)) fs.copyFileSync(src, bak);
  fs.mkdirSync(outDir, { recursive: true });
  const lines = fs.readFileSync(src, 'utf8').split('\n');
  const MAX = 200;
  const packs = [];
  let i = 0;
  let part = 1;
  const base = path.basename(src, '.css');
  while (i < lines.length) {
    let end = Math.min(i + MAX, lines.length);
    if (end < lines.length) {
      for (let j = end; j > i + 120; j--) {
        if (!String(lines[j - 1]).trim()) {
          end = j;
          break;
        }
      }
    }
    const file = `${String(part).padStart(2, '0')}-${base}.css`;
    const chunk = lines.slice(i, end).join('\n').replace(/\s+$/, '') + '\n';
    fs.writeFileSync(path.join(outDir, file), `/* ${file} part ${part} */\n` + chunk);
    packs.push(file);
    console.log('css', file, end - i);
    part++;
    i = end;
  }
  const relFolder = path.basename(outDir);
  fs.writeFileSync(src, `/* Split loader — parts in ${relFolder}/ */\n` + packs.map((f) => `@import url("./${relFolder}/${f}");`).join('\n') + '\n');
  fs.writeFileSync(path.join(outDir, 'modules.json'), JSON.stringify(packs.map((f) => ({ file: f })), null, 2));
}

console.log('=== ADMIN-CHAT leftovers ===');
for (const p of walkLarge('assets/js/admin-chat')) {
  const prefix = path.basename(p, '.js');
  const dir = path.join(path.dirname(p), prefix + '-parts');
  const tmp = p + '.splitting';
  fs.renameSync(p, tmp);
  packJsLines(tmp, dir, prefix);
  fs.unlinkSync(tmp);
}

const brandsBig = 'assets/js/admin-brands/02-mountPrechatBuilder.js';
if (fs.existsSync(brandsBig) && fs.readFileSync(brandsBig, 'utf8').split('\n').length > 200) {
  const dir = 'assets/js/admin-brands/mountPrechatBuilder-parts';
  const tmp = brandsBig + '.splitting';
  fs.renameSync(brandsBig, tmp);
  packJsLines(tmp, dir, 'mountPrechatBuilder');
  fs.unlinkSync(tmp);
  const man = JSON.parse(fs.readFileSync('assets/js/admin-brands/modules.json', 'utf8')).filter(
    (m) => m.file !== '02-mountPrechatBuilder.js'
  );
  const parts = JSON.parse(fs.readFileSync(path.join(dir, 'modules.json'), 'utf8'));
  for (const p of parts) man.push({ file: 'mountPrechatBuilder-parts/' + p.file, lines: p.lines });
  fs.writeFileSync('assets/js/admin-brands/modules.json', JSON.stringify(man, null, 2));
}

const acFiles = listJs('assets/js/admin-chat');
fs.writeFileSync(
  'assets/js/admin-chat/modules.json',
  JSON.stringify(acFiles.map((f) => ({ file: f, desc: f })), null, 2)
);
console.log('admin-chat modules', acFiles.length);

console.log('\\n=== PHP INCLUDES ===');
const phpFiles = [
  ['includes/functions.php', 'includes/functions'],
  ['includes/pageviews.php', 'includes/pageviews'],
  ['includes/ip-resume.php', 'includes/ip-resume'],
  ['includes/realtime.php', 'includes/realtime'],
  ['includes/mail.php', 'includes/mail'],
  ['includes/security.php', 'includes/security'],
  ['includes/blocking.php', 'includes/blocking'],
  ['includes/web-push.php', 'includes/web-push'],
  ['includes/superadmin.php', 'includes/superadmin'],
  ['includes/accounts.php', 'includes/accounts'],
  ['includes/attachments.php', 'includes/attachments'],
  ['includes/prechat-form.php', 'includes/prechat-form'],
  ['includes/tickets.php', 'includes/tickets'],
  ['includes/avatars.php', 'includes/avatars'],
  ['includes/inactivity.php', 'includes/inactivity'],
  ['includes/datetime.php', 'includes/datetime'],
  ['includes/brand.php', 'includes/brand'],
  ['includes/auth.php', 'includes/auth'],
  ['includes/typing.php', 'includes/typing']
];
for (const [src, dir] of phpFiles) {
  if (!fs.existsSync(src)) continue;
  const n = fs.readFileSync(src, 'utf8').split('\n').length;
  if (n <= 200) continue;
  packPhp(src, dir);
}

console.log('\\n=== REALTIME SERVER ===');
if (fs.existsSync('realtime/server/server.js')) {
  const n = fs.readFileSync('realtime/server/server.js', 'utf8').split('\n').length;
  if (n > 200) {
    const bak = 'realtime/server/server.js.bak-before-split';
    if (!fs.existsSync(bak)) fs.copyFileSync('realtime/server/server.js', bak);
    packJsLines('realtime/server/server.js', 'realtime/server/modules', 'server');
    const parts = JSON.parse(fs.readFileSync('realtime/server/modules/modules.json', 'utf8'));
    let body = '/** GENERATED from realtime/server/modules — edit modules/ then: node tools/build-realtime-server.mjs */\n';
    for (const row of parts) body += fs.readFileSync(path.join('realtime/server/modules', row.file), 'utf8') + '\n';
    fs.writeFileSync('realtime/server/server.js', body);
    fs.writeFileSync(
      'tools/build-realtime-server.mjs',
      `import fs from 'fs';\nimport path from 'path';\nconst dir='realtime/server/modules';\nconst man=JSON.parse(fs.readFileSync(path.join(dir,'modules.json'),'utf8'));\nlet body='/** GENERATED from realtime/server/modules */\\n';\nfor (const row of man) body += fs.readFileSync(path.join(dir,row.file),'utf8')+'\\n';\nfs.writeFileSync('realtime/server/server.js', body);\nconsole.log('built', body.split('\\n').length);\n`
    );
  }
}

console.log('\\n=== CSS ===');
for (const [src, dir] of [
  ['assets/css/admin-premium.css', 'assets/css/admin-premium'],
  ['assets/css/widget-premium.css', 'assets/css/widget-premium'],
  ['assets/css/superadmin.css', 'assets/css/superadmin']
]) {
  if (!fs.existsSync(src)) continue;
  const n = fs.readFileSync(src, 'utf8').split('\n').length;
  if (n <= 200) continue;
  packCss(src, dir);
}

console.log('\\n=== remaining >200 ===');
runList();

function runList() {
  execSync('node tools/list-large-files.mjs', { stdio: 'inherit' });
}
