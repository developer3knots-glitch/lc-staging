/**
 * Re-wire thin loaders from existing *-parts / feature folders after accidental bak restore.
 */
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));

function writePhpIncludeLoader(loaderPath, partsDir) {
  const files = fs
    .readdirSync(partsDir)
    .filter((f) => f.endsWith('.php') && f !== 'modules.json')
    .sort((a, b) => {
      // _header first, then numeric parts, then 07-load style helpers before 07-part
      if (a.startsWith('_header')) return -1;
      if (b.startsWith('_header')) return 1;
      return a.localeCompare(b, undefined, { numeric: true });
    });
  // For pageviews: ensure 07-load/build/pack before 07-part
  const ordered = files.filter((f) => !f.includes('07-part-parts'));
  const rel = path.basename(partsDir);
  const body =
    `<?php\n/** Auto-split loader — edit parts under ${rel} */\n` +
    ordered.map((f) => `require_once __DIR__ . '/${rel}/${f}';`).join('\n') +
    '\n';
  fs.writeFileSync(loaderPath, body);
  console.log('php loader', loaderPath, ordered.length);
}

// includes/*
for (const e of fs.readdirSync('includes', { withFileTypes: true })) {
  if (!e.isDirectory()) continue;
  const dir = path.join('includes', e.name);
  const loader = path.join('includes', e.name + '.php');
  if (!fs.existsSync(loader)) continue;
  // skip if already thin loader pointing at folder
  const cur = fs.readFileSync(loader, 'utf8');
  const n = cur.split(/\n/).length;
  if (n < 40 && cur.includes(`/${e.name}/`)) {
    console.log('php ok', loader);
    continue;
  }
  writePhpIncludeLoader(loader, dir);
}

// Fix pageviews: don't require 07-part.php AND also duplicate helpers if 07-part requires them
// 07-part.php already require_onces helpers — list should include 01-08 and helpers only once.
{
  const dir = 'includes/pageviews';
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.php'));
  // Prefer: _header, 01-06, 07-part (which loads helpers), 08 — skip standalone 07-load/build/pack if 07-part pulls them
  const skip = new Set(['07-load.php', '07-build.php', '07-pack.php']);
  const ordered = files
    .filter((f) => !skip.has(f) && !f.includes('07-part-parts') && f !== 'modules.json')
    .sort((a, b) => {
      if (a.startsWith('_header')) return -1;
      if (b.startsWith('_header')) return 1;
      return a.localeCompare(b, undefined, { numeric: true });
    });
  fs.writeFileSync(
    'includes/pageviews.php',
    `<?php\n/** Auto-split loader for pageviews.php — edit parts under pageviews */\n` +
      ordered.map((f) => `require_once __DIR__ . '/pageviews/${f}';`).join('\n') +
      '\n'
  );
  console.log('pageviews loader', ordered);
}

function writeCssLoader(loaderPath, partsDir) {
  const files = fs
    .readdirSync(partsDir)
    .filter((f) => f.endsWith('.css') && !f.includes('-xtra'))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  // Only top-level numbered parts (skip nested xtra already imported by parents)
  const top = files.filter((f) => /^\d{2}-/.test(f) && !f.includes('/'));
  const rel = path.basename(partsDir);
  fs.writeFileSync(
    loaderPath,
    `/* Auto-split CSS loader — edit parts under ${rel}/ */\n` +
      top.map((f) => `@import url("./${rel}/${f}");`).join('\n') +
      '\n'
  );
  console.log('css loader', loaderPath, top.length);
}

writeCssLoader('assets/css/admin-premium.css', 'assets/css/admin-premium');
writeCssLoader('assets/css/widget-premium.css', 'assets/css/widget-premium');
writeCssLoader('assets/css/superadmin.css', 'assets/css/superadmin');

/** Admin JS thin loaders that hit *-bundle.php */
function writeJsBundleLoader(jsPath, bundlePhp, label) {
  const code = `/**
 * ${label} — thin loader (CSP-safe classic script via PHP concat bundle).
 */
(function () {
  var s = document.currentScript;
  var src = s && s.src ? s.src : '';
  var base = src.replace(/\\/[^\\/]*$/, '/');
  var el = document.createElement('script');
  el.src = base + '${bundlePhp}' + (src.indexOf('?') >= 0 ? src.slice(src.indexOf('?')) : '');
  el.async = false;
  (document.head || document.documentElement).appendChild(el);
})();
`;
  // Prefer same pattern as existing admin-chat.js if present
  fs.writeFileSync(jsPath, code);
  console.log('js loader', jsPath);
}

// Prefer reading existing admin-chat.js pattern
const adminChatLoader = fs.readFileSync('assets/js/admin-chat.js', 'utf8');
console.log('admin-chat.js sample lines', adminChatLoader.split(/\n/).length);

// Recreate bundle PHP for each admin js folder that has modules.json
function ensureBundlePhp(name) {
  const dir = path.join('assets/js', name);
  if (!fs.existsSync(path.join(dir, 'modules.json'))) return;
  const bundlePath = path.join('assets/js', name + '-bundle.php');
  const php = `<?php
header('Content-Type: application/javascript; charset=utf-8');
\$dir = __DIR__ . '/${name}';
\$man = json_decode((string) file_get_contents(\$dir . '/modules.json'), true) ?: [];
\$strip = static function (string \$code): string {
    \$code = preg_replace('/^\\xEF\\xBB\\xBF/', '', \$code) ?? \$code;
    if (preg_match('/^\\s*\\(function\\s*\\([^)]*\\)\\s*\\{\\s*/', \$code)) {
        \$code = preg_replace('/^\\s*\\(function\\s*\\([^)]*\\)\\s*\\{\\s*/', '', \$code, 1) ?? \$code;
        \$code = preg_replace('/\\}\\s*\\)\\s*\\(\\s*\\)\\s*;\\s*\$/', '', \$code) ?? \$code;
    }
    return \$code;
};
echo "(function () {\\n'use strict';\\n";
foreach (\$man as \$row) {
    \$file = is_string(\$row) ? \$row : (\$row['file'] ?? '');
    if (\$file === '' || !is_file(\$dir . '/' . \$file)) continue;
    echo \"\\n/* ---- {\$file} ---- */\\n\";
    echo \$strip((string) file_get_contents(\$dir . '/' . \$file));
    echo \"\\n\";
}
echo \"\\n})();\\n\";
`;
  fs.writeFileSync(bundlePath, php);
  // thin loader
  const jsPath = path.join('assets/js', name + '.js');
  fs.writeFileSync(
    jsPath,
    `/** Thin loader → ${name}-bundle.php */\n` +
      `(function(){var s=document.currentScript,u=(s&&s.src)||'',q=u.indexOf('?')>=0?u.slice(u.indexOf('?')):'',b=u.replace(/\\/[^\\/]*$/,'/');` +
      `var e=document.createElement('script');e.src=b+'${name}-bundle.php'+q;e.async=false;(document.head||document.documentElement).appendChild(e);})();\n`
  );
  console.log('bundle+loader', name);
}

for (const e of fs.readdirSync('assets/js', { withFileTypes: true })) {
  if (!e.isDirectory()) continue;
  if (e.name === 'admin-chat' || e.name === 'backup') continue;
  if (fs.existsSync(path.join('assets/js', e.name, 'modules.json'))) {
    ensureBundlePhp(e.name);
  }
}

// Fix widget restored monoliths: if modules.json points at split files, remove/replace restored monoliths that duplicate
// connection.js etc. — if connection/ folder exists, make connection.js a note or first concat tip
const widgetRestores = [
  ['widget/src/realtime/connection.js', 'widget/src/realtime/connection'],
  ['widget/src/presence/core.js', 'widget/src/presence/core'],
  ['widget/src/presence/boot-ui.js', 'widget/src/presence/boot-ui'],
  ['widget/src/chat/handlers.js', 'widget/src/chat/handlers'],
  ['widget/src/chat/ui.js', 'widget/src/chat/ui'],
  ['widget/src/chat/routing.js', 'widget/src/chat/routing'],
  ['widget/src/chat/panel.js', 'widget/src/chat/panel'],
  ['widget/src/chat/fetch.js', 'widget/src/chat/fetch'],
  ['widget/src/chat/send.js', 'widget/src/chat/send'],
  ['widget/src/chat/paint.js', 'widget/src/chat/paint'],
  ['widget/src/chat/ended.js', 'widget/src/chat/ended'],
  ['widget/src/chat/reactions.js', 'widget/src/chat/reactions'],
  ['widget/src/chat/attachments.js', 'widget/src/chat/attachments'],
  ['widget/src/chat/transcript-email.js', 'widget/src/chat/transcript-email'],
  ['widget/src/01-boot-core.js', 'widget/src/boot'],
  ['widget/src/03-widget-dom.js', 'widget/src/dom'],
  ['widget/src/04-screens.js', 'widget/src/screens'],
];

for (const [mono, dir] of widgetRestores) {
  if (!fs.existsSync(dir)) continue;
  if (!fs.existsSync(mono)) continue;
  const n = fs.readFileSync(mono, 'utf8').split(/\n/).length;
  if (n <= 30) continue;
  // modules.json should reference dir parts — delete or stub monolith so it isn't double-loaded
  const man = JSON.parse(fs.readFileSync('widget/src/modules.json', 'utf8'));
  const arr = Array.isArray(man) ? man : man.modules || [];
  const base = path.basename(mono);
  const stillRefsMono = arr.some((r) => {
    const f = typeof r === 'string' ? r : r.file;
    return f === base || f.endsWith('/' + base) || f === path.relative('widget/src', mono).replace(/\\/g, '/');
  });
  if (stillRefsMono) {
    console.log('WARN modules still refs monolith', mono);
  } else {
    fs.renameSync(mono, mono + '.restored-mono.bak');
    console.log('parked monolith', mono);
  }
}

// admin-chat leftover hash.js if restored
const hash = 'assets/js/admin-chat/canned/hash.js';
if (fs.existsSync(hash) && fs.existsSync('assets/js/admin-chat/canned/hash-parts')) {
  const n = fs.readFileSync(hash, 'utf8').split(/\n/).length;
  if (n > 200) {
    fs.renameSync(hash, hash + '.restored-mono.bak');
    console.log('parked', hash);
  }
}

// Rebuild realtime server from modules
if (fs.existsSync('realtime/server/modules/modules.json')) {
  execSync('node tools/build-realtime-server.mjs', { stdio: 'inherit' });
}

// Verify
for (const cmd of [
  'php -l includes/functions.php',
  'php -l includes/pageviews.php',
  'php -l includes/realtime.php',
  'php -l admin/settings.php',
  'php -l api/widget-init.php',
]) {
  try {
    execSync(cmd, { stdio: 'inherit' });
  } catch {
    console.error('fail', cmd);
  }
}

try {
  const o = execSync('php widget/src-bundle.php', { encoding: 'utf8', maxBuffer: 40e6 });
  console.log('widget bundle', o.length);
} catch (e) {
  console.error('widget bundle fail', String(e.stderr || e.message).slice(0, 300));
}
try {
  const o = execSync('php assets/js/admin-chat-bundle.php', { encoding: 'utf8', maxBuffer: 40e6 });
  console.log('admin-chat bundle', o.length);
} catch (e) {
  console.error('admin-chat bundle fail', String(e.stderr || e.message).slice(0, 300));
}

execSync('node tools/list-large-files.mjs', { stdio: 'inherit' });
