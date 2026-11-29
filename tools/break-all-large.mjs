/**
 * Break all project files >200 lines into feature folders (max 200 lines).
 * Skips: node_modules, vendor, patches, backups, already-split admin-chat modules ≤200.
 */
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);

function run(cmd) {
  console.log('\n>', cmd);
  execSync(cmd, { stdio: 'inherit' });
}

function backup(file) {
  const bak = file + '.bak-before-split';
  if (!fs.existsSync(bak)) {
    fs.copyFileSync(file, bak);
    console.log('backup', bak);
  }
}

function writeThinJsLoader(entryFile, bundlePhpRel) {
  const name = path.basename(entryFile);
  fs.writeFileSync(
    entryFile,
    `/**\n * Thin loader — sources split under sibling folder; assembled by ${bundlePhpRel}\n */\n(function () {\n    'use strict';\n    var flag = '__LC_LOAD_' + ${JSON.stringify(name.replace(/\\W/g, '_'))};\n    if (window[flag]) return;\n    window[flag] = true;\n    var cur = document.currentScript;\n    var src = (cur && cur.src) ? String(cur.src) : '';\n    var base = src.replace(/\\/[^\\/]+(?:\\?.*)?$/i, '/');\n    var v = (src.match(/[?&]v=([^&]+)/) || [])[1] || String(Date.now());\n    var s = document.createElement('script');\n    s.src = base + ${JSON.stringify(bundlePhpRel)} + '?v=' + encodeURIComponent(decodeURIComponent(v));\n    s.async = false;\n    s.charset = 'utf-8';\n    (cur && cur.parentNode ? cur.parentNode : document.head).appendChild(s);\n})();\n`
  );
}

function writeJsBundlePhp(bundlePath, modulesRelFromBundle) {
  const php = `<?php
header('Content-Type: application/javascript; charset=utf-8');
header('Cache-Control: public, max-age=60');
$dir = __DIR__ . '/${modulesRelFromBundle}';
$man = $dir . '/modules.json';
if (!is_file($man)) { http_response_code(500); echo '/* missing modules.json */'; exit; }
$manifest = json_decode((string) file_get_contents($man), true);
$root = realpath($dir);
if (!$root || !is_array($manifest)) { http_response_code(500); echo '/* bad modules */'; exit; }
echo "(function () {\\n    'use strict';\\n\\n";
foreach ($manifest as $row) {
    $rel = str_replace('\\\\', '/', (string) ($row['file'] ?? ''));
    $rel = ltrim($rel, '/');
    if ($rel === '' || strpos($rel, '..') !== false || !preg_match('/^[a-zA-Z0-9_.\\-\\/]+\\.js$/', $rel)) continue;
    $path = $root . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $rel);
    $real = realpath($path);
    if (!$real || strpos($real, $root) !== 0 || !is_file($real)) continue;
    echo rtrim((string) file_get_contents($real)), "\\n\\n";
}
echo "\\n})();\\n";
`;
  fs.writeFileSync(bundlePath, php);
}

function packJsIife(src, outDir) {
  backup(src);
  fs.mkdirSync(outDir, { recursive: true });
  run(`node tools/pack-js-by-functions.mjs "${src}" "${outDir}" --max=200 --strip-iife`);
}

function packJsLines(src, outDir, prefix) {
  backup(src);
  fs.mkdirSync(outDir, { recursive: true });
  run(`node tools/pack-by-lines.mjs "${src}" "${outDir}" --max=200 --prefix=${prefix}`);
}

function packPhp(src, outDir) {
  backup(src);
  run(`node tools/pack-php-functions.mjs "${src}" "${outDir}" --max=200 --loader="${src}"`);
}

function packCss(src, outDir) {
  backup(src);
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
    fs.writeFileSync(path.join(outDir, file), `/* ${file} part ${part} of ${path.basename(src)} */\n` + chunk);
    packs.push(file);
    console.log('css', file, end - i);
    part++;
    i = end;
  }
  const imports = packs.map((f) => `@import url("./${path.basename(outDir)}/${f}");`).join('\n');
  // If src is assets/css/admin-premium.css and out is assets/css/admin-premium/
  const relFolder = path.basename(outDir);
  fs.writeFileSync(
    src,
    `/* Split loader — parts in ${relFolder}/ (max ~200 lines each) */\n` +
      packs.map((f) => `@import url("./${relFolder}/${f}");`).join('\n') +
      '\n'
  );
  fs.writeFileSync(path.join(outDir, 'modules.json'), JSON.stringify(packs.map((f) => ({ file: f })), null, 2));
}

// ---------- WIDGET: line-split oversized modules, update modules.json ----------
console.log('\\n=== WIDGET ===');
const widgetSplits = [
  ['widget/src/01-boot-core.js', 'widget/src/boot', 'boot'],
  ['widget/src/03-widget-dom.js', 'widget/src/dom', 'dom'],
  ['widget/src/04-screens.js', 'widget/src/screens', 'screens'],
  ['widget/src/presence/core.js', 'widget/src/presence/core', 'core'],
  ['widget/src/presence/boot-ui.js', 'widget/src/presence/boot-ui', 'boot-ui'],
  ['widget/src/realtime/connection.js', 'widget/src/realtime/connection', 'connection'],
  ['widget/src/chat/routing.js', 'widget/src/chat/routing', 'routing'],
  ['widget/src/chat/handlers.js', 'widget/src/chat/handlers', 'handlers'],
  ['widget/src/chat/panel.js', 'widget/src/chat/panel', 'panel'],
  ['widget/src/chat/ui.js', 'widget/src/chat/ui', 'ui'],
  ['widget/src/chat/transcript-email.js', 'widget/src/chat/transcript-email', 'transcript-email'],
  ['widget/src/chat/fetch.js', 'widget/src/chat/fetch', 'fetch'],
  ['widget/src/chat/paint.js', 'widget/src/chat/paint', 'paint'],
  ['widget/src/chat/send.js', 'widget/src/chat/send', 'send'],
  ['widget/src/chat/ended.js', 'widget/src/chat/ended', 'ended'],
  ['widget/src/chat/reactions.js', 'widget/src/chat/reactions', 'reactions'],
  ['widget/src/chat/attachments.js', 'widget/src/chat/attachments', 'attachments']
];

for (const [src, dir, prefix] of widgetSplits) {
  if (!fs.existsSync(src)) continue;
  const n = fs.readFileSync(src, 'utf8').split('\n').length;
  if (n <= 200) continue;
  packJsLines(src, dir, prefix);
  fs.unlinkSync(src); // replaced by folder parts
}

// Rebuild widget modules.json from tree order
function listJs(dir, base = '') {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const ents = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  for (const e of ents) {
    const rel = base ? base + '/' + e.name : e.name;
    if (e.isDirectory()) out.push(...listJs(path.join(dir, e.name), rel));
    else if (e.name.endsWith('.js') && e.name !== 'modules.json') out.push(rel.replace(/\\/g, '/'));
  }
  return out;
}

// Preferred widget load order (folders expand in place)
const widgetOrderHints = [
  'boot',
  'presence',
  'dom',
  'screens',
  'realtime',
  'chat'
];

function expandWidgetModules() {
  const srcRoot = 'widget/src';
  const files = [];
  // boot/
  for (const f of listJs(path.join(srcRoot, 'boot'), 'boot')) files.push(f);
  // presence (files then subfolders)
  const pres = path.join(srcRoot, 'presence');
  if (fs.existsSync(pres)) {
    for (const e of fs.readdirSync(pres, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (e.isFile() && e.name.endsWith('.js')) files.push('presence/' + e.name);
      else if (e.isDirectory()) {
        for (const f of listJs(path.join(pres, e.name), 'presence/' + e.name)) files.push(f);
      }
    }
  }
  for (const f of listJs(path.join(srcRoot, 'dom'), 'dom')) files.push(f);
  for (const f of listJs(path.join(srcRoot, 'screens'), 'screens')) files.push(f);
  // realtime
  const rt = path.join(srcRoot, 'realtime');
  if (fs.existsSync(rt)) {
    for (const e of fs.readdirSync(rt, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (e.isFile() && e.name.endsWith('.js')) files.push('realtime/' + e.name);
      else if (e.isDirectory()) for (const f of listJs(path.join(rt, e.name), 'realtime/' + e.name)) files.push(f);
    }
  }
  // chat — preserve previous logical order of top-level files, expand dirs
  const chatOrder = [
    'state.js',
    'agent-state.js',
    'compose.js',
    'ui',
    'typing.js',
    'reactions',
    'paint',
    'fetch',
    'attachments',
    'send',
    'handlers',
    'notify.js',
    'transcript-email',
    'ended',
    'panel',
    'settings.js',
    'routing',
    'boot.js'
  ];
  const chatRoot = path.join(srcRoot, 'chat');
  const used = new Set();
  for (const name of chatOrder) {
    const p = path.join(chatRoot, name);
    if (name.endsWith('.js') && fs.existsSync(p)) {
      files.push('chat/' + name);
      used.add(name);
    } else if (fs.existsSync(p) && fs.statSync(p).isDirectory()) {
      for (const f of listJs(p, 'chat/' + name)) {
        files.push(f);
        used.add(f);
      }
    }
  }
  // any leftover chat js
  for (const f of listJs(chatRoot, 'chat')) {
    if (![...used].some((u) => f === u || f.startsWith(String(u) + '/') || f === 'chat/' + u)) {
      if (!files.includes(f)) files.push(f);
    }
  }

  const man = files.map((f) => ({ file: f, desc: f }));
  fs.writeFileSync(path.join(srcRoot, 'modules.json'), JSON.stringify(man, null, 2));
  console.log('widget modules', man.length);
}

expandWidgetModules();

// ---------- ADMIN JS standalones ----------
console.log('\\n=== ADMIN JS ===');
const adminJs = [
  ['assets/js/admin-core.js', 'assets/js/admin-core', 'admin-core-bundle.php'],
  ['assets/js/admin-traffic.js', 'assets/js/admin-traffic', 'admin-traffic-bundle.php'],
  ['assets/js/admin-history.js', 'assets/js/admin-history', 'admin-history-bundle.php'],
  ['assets/js/admin-dashboard.js', 'assets/js/admin-dashboard', 'admin-dashboard-bundle.php'],
  ['assets/js/admin-visitors.js', 'assets/js/admin-visitors', 'admin-visitors-bundle.php'],
  ['assets/js/admin-brands.js', 'assets/js/admin-brands', 'admin-brands-bundle.php'],
  ['assets/js/admin-agents.js', 'assets/js/admin-agents', 'admin-agents-bundle.php'],
  ['assets/js/admin-cmdk.js', 'assets/js/admin-cmdk', 'admin-cmdk-bundle.php'],
  ['assets/js/admin-settings.js', 'assets/js/admin-settings', 'admin-settings-bundle.php'],
  ['assets/js/admin-home-avatar.js', 'assets/js/admin-home-avatar', 'admin-home-avatar-bundle.php'],
  ['assets/js/lc-realtime.js', 'assets/js/lc-realtime', 'lc-realtime-bundle.php'],
  ['assets/js/lc-notify-sound.js', 'assets/js/lc-notify-sound', 'lc-notify-sound-bundle.php'],
  ['assets/js/lc-chat-attachments.js', 'assets/js/lc-chat-attachments', 'lc-chat-attachments-bundle.php'],
  ['assets/js/lc-tab-notify.js', 'assets/js/lc-tab-notify', 'lc-tab-notify-bundle.php'],
  ['assets/js/lc-time.js', 'assets/js/lc-time', 'lc-time-bundle.php']
];

for (const [src, dir, bundleName] of adminJs) {
  if (!fs.existsSync(src)) continue;
  const n = fs.readFileSync(src, 'utf8').split('\n').length;
  if (n <= 200) continue;
  const looksIife = fs.readFileSync(src, 'utf8').trimStart().startsWith('(function');
  if (looksIife) packJsIife(src, dir);
  else packJsLines(src, dir, path.basename(src, '.js'));
  // rewrite modules.json paths as plain filenames
  const manPath = path.join(dir, 'modules.json');
  if (fs.existsSync(manPath)) {
    const man = JSON.parse(fs.readFileSync(manPath, 'utf8'));
    fs.writeFileSync(manPath, JSON.stringify(man.map((m) => ({ file: m.file || m, lines: m.lines })), null, 2));
  }
  writeJsBundlePhp(path.join('assets/js', bundleName), path.basename(dir));
  writeThinJsLoader(src, bundleName);
}

// Re-split admin-chat leftovers still >200
console.log('\\n=== ADMIN-CHAT leftovers ===');
function walkLarge(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkLarge(p, acc);
    else if (e.name.endsWith('.js')) {
      const n = fs.readFileSync(p, 'utf8').split('\n').length;
      if (n > 200) acc.push(p);
    }
  }
  return acc;
}
for (const p of walkLarge('assets/js/admin-chat')) {
  const rel = p.replace(/\\/g, '/');
  const prefix = path.basename(rel, '.js');
  const dir = path.join(path.dirname(p), prefix + '-parts');
  const tmp = p + '.splitting';
  fs.renameSync(p, tmp);
  packJsLines(tmp, dir, prefix);
  fs.unlinkSync(tmp);
}
const acFiles = listJs('assets/js/admin-chat');
fs.writeFileSync(
  'assets/js/admin-chat/modules.json',
  JSON.stringify(
    acFiles.map((f) => ({ file: f, desc: f })),
    null,
    2
  )
);
console.log('admin-chat modules', acFiles.length);

// ---------- PHP includes ----------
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

// ---------- REALTIME SERVER ----------
console.log('\\n=== REALTIME SERVER ===');
if (fs.existsSync('realtime/server/server.js')) {
  const n = fs.readFileSync('realtime/server/server.js', 'utf8').split('\n').length;
  if (n > 200) {
    packJsLines('realtime/server/server.js', 'realtime/server/modules', 'server');
    const parts = JSON.parse(fs.readFileSync('realtime/server/modules/modules.json', 'utf8'));
    // Static assemble for Node runtime (edit modules/ then re-run tools/build-realtime-server.mjs)
    let body = '/** GENERATED from realtime/server/modules — do not edit by hand; edit modules/ */\n';
    for (const row of parts) {
      body += fs.readFileSync(path.join('realtime/server/modules', row.file), 'utf8') + '\n';
    }
    fs.writeFileSync('realtime/server/server.js', body);
    fs.writeFileSync(
      'tools/build-realtime-server.mjs',
      `import fs from 'fs';\nimport path from 'path';\nconst dir = 'realtime/server/modules';\nconst man = JSON.parse(fs.readFileSync(path.join(dir, 'modules.json'), 'utf8'));\nlet body = '/** GENERATED from realtime/server/modules */\\n';\nfor (const row of man) body += fs.readFileSync(path.join(dir, row.file), 'utf8') + '\\n';\nfs.writeFileSync('realtime/server/server.js', body);\nconsole.log('built server.js', body.split(/\\n/).length, 'lines');\n`
    );
  }
}

// ---------- CSS ----------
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

console.log('\\nDONE');
