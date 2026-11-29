/**
 * Restore chats page markup from bak-before-split (no BOM), keep semantic frags,
 * apply desktop-safe inbox-return hidden attrs, rebuild chats.php.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));

function stripBom(s) {
  return String(s || '').replace(/^\uFEFF/, '').replace(/\uFEFF/g, '');
}

function writeUtf8(file, body) {
  fs.writeFileSync(file, stripBom(body).replace(/\r\n/g, '\n'), { encoding: 'utf8' });
}

// 1) Fresh split from bak
spawnSync(process.execPath, ['tools/split-chats-parts.mjs'], { stdio: 'inherit' });

const outDir = 'admin/chats-parts';

// 2) Strip BOM from every frag
for (const f of fs.readdirSync(outDir)) {
  if (!f.endsWith('.frag.php') && f !== 'modules.json') continue;
  const p = path.join(outDir, f);
  const raw = fs.readFileSync(p);
  const text = stripBom(raw.toString('utf8'));
  writeUtf8(p, text);
}

// 3) Hide mobile return control in markup (desktop must never show it)
const inboxPath = path.join(outDir, '02-inbox.frag.php');
let inbox = fs.readFileSync(inboxPath, 'utf8');
inbox = inbox.replace(
  /<div class="lc-inbox-return-bar">\s*<button type="button" class="lc-inbox-return" id="lc-inbox-return" aria-label="Close chat list">/,
  '<div class="lc-inbox-return-bar" id="lc-inbox-return-bar" hidden>\n                <button type="button" class="lc-inbox-return" id="lc-inbox-return" aria-label="Close chat list" hidden>'
);
writeUtf8(inboxPath, inbox);

// 4) Ensure 07 has no footer (split script should already)
let modals = fs.readFileSync(path.join(outDir, '07-modals.frag.php'), 'utf8');
if (modals.includes('force-read-blue') || modals.includes('footer.php')) {
  modals = modals
    .replace(/\s*<\?php require __DIR__ \. '\/includes\/force-read-blue\.php'; \?>\s*/g, '\n')
    .replace(/\s*<\?php require __DIR__ \. '\/includes\/footer\.php'; \?>\s*/g, '\n');
  writeUtf8(path.join(outDir, '07-modals.frag.php'), modals.trimEnd() + '\n');
}

writeUtf8(
  path.join(outDir, '08-footer.frag.php'),
  "<?php require __DIR__ . '/includes/force-read-blue.php'; ?>\n<?php require __DIR__ . '/includes/footer.php'; ?>\n"
);

// 5) Rebuild
spawnSync(process.execPath, ['tools/build-php-from-parts.mjs', 'admin/chats.php'], { stdio: 'inherit' });

// 6) Verify
const cur = fs.readFileSync('admin/chats.php');
const asText = cur.toString('utf8');
const bomCount = (asText.match(/\uFEFF/g) || []).length;
const footerCount = (asText.match(/footer\.php/g) || []).length;
console.log('bomCount', bomCount);
console.log('footerCount', footerCount);
console.log('hasHiddenReturn', asText.includes('id="lc-inbox-return-bar" hidden'));
const join = asText.indexOf('</aside>');
console.log('join', JSON.stringify(asText.slice(join, join + 70)));
if (bomCount > 0) {
  console.error('FAIL: BOM still present');
  process.exit(1);
}
console.log('OK');
