/**
 * Rebuild admin/chats-parts semantic frags from chats.php.bak-before-split (UTF-8, no BOM).
 * Usage: node tools/split-chats-parts.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));

const bakPath = 'admin/chats.php.bak-before-split';
const outDir = 'admin/chats-parts';
if (!fs.existsSync(bakPath)) {
  console.error('missing', bakPath);
  process.exit(1);
}

const raw = fs.readFileSync(bakPath, 'utf8').replace(/^\uFEFF/, '');
const lines = raw.split(/\r?\n/);

function slice(start1, end1) {
  return lines.slice(start1 - 1, end1).join('\n').replace(/^\uFEFF/, '') + '\n';
}

function write(name, start1, end1) {
  const body = slice(start1, end1);
  fs.writeFileSync(path.join(outDir, name), body, { encoding: 'utf8' });
  console.log(name, 'L' + start1 + '-' + end1, 'lines', end1 - start1 + 1);
}

// Line map from bak-before-split (1-based, inclusive)
write('01-boot.frag.php', 1, 13);
write('02-inbox.frag.php', 14, 65);
write('03-thread-header.frag.php', 67, 174);
write('04-thread-body.frag.php', 176, 246);
write('05-compose.frag.php', 248, 298);
write('06-details-rail.frag.php', 300, 483);
write('07-modals.frag.php', 485, 526);
fs.writeFileSync(
  path.join(outDir, '08-footer.frag.php'),
  "<?php require __DIR__ . '/includes/force-read-blue.php'; ?>\n<?php require __DIR__ . '/includes/footer.php'; ?>\n",
  { encoding: 'utf8' }
);
console.log('08-footer.frag.php written');

// Deduplicate identical admin/agent tabs in inbox
const inboxPath = path.join(outDir, '02-inbox.frag.php');
let inbox = fs.readFileSync(inboxPath, 'utf8');
inbox = inbox.replace(
  /            <div class="lc-chat-tabs lc-chat-tabs-pro" role="tablist">\s*<?php if \(\(\$agent\['role'\] \?\? ''\) === 'admin'\): \?>\s*<button type="button" class="lc-chat-tab <?= \$defaultTab === 'all' \? 'active' : '' ?>" data-tab="all" role="tab">All<\/button>\s*<button type="button" class="lc-chat-tab <?= \$defaultTab === 'waiting' \? 'active' : '' ?>" data-tab="waiting" role="tab">Unassigned<\/button>\s*<button type="button" class="lc-chat-tab <?= \$defaultTab === 'active' \? 'active' : '' ?>" data-tab="active" role="tab">My chats<\/button>\s*<?php else: \?>\s*<button type="button" class="lc-chat-tab <?= \$defaultTab === 'all' \? 'active' : '' ?>" data-tab="all" role="tab">All<\/button>\s*<button type="button" class="lc-chat-tab <?= \$defaultTab === 'waiting' \? 'active' : '' ?>" data-tab="waiting" role="tab">Unassigned<\/button>\s*<button type="button" class="lc-chat-tab <?= \$defaultTab === 'active' \? 'active' : '' ?>" data-tab="active" role="tab">My chats<\/button>\s*<?php endif; \?>\s*<\/div>/m,
  `            <div class="lc-chat-tabs lc-chat-tabs-pro" role="tablist">
                <button type="button" class="lc-chat-tab <?= $defaultTab === 'all' ? 'active' : '' ?>" data-tab="all" role="tab">All</button>
                <button type="button" class="lc-chat-tab <?= $defaultTab === 'waiting' ? 'active' : '' ?>" data-tab="waiting" role="tab">Unassigned</button>
                <button type="button" class="lc-chat-tab <?= $defaultTab === 'active' ? 'active' : '' ?>" data-tab="active" role="tab">My chats</button>
            </div>`
);
fs.writeFileSync(inboxPath, inbox, { encoding: 'utf8' });

fs.writeFileSync(
  path.join(outDir, 'modules.json'),
  JSON.stringify(
    [
      '01-boot.frag.php',
      '02-inbox.frag.php',
      '03-thread-header.frag.php',
      '04-thread-body.frag.php',
      '05-compose.frag.php',
      '06-details-rail.frag.php',
      '07-modals.frag.php',
      '08-footer.frag.php',
    ],
    null,
    2
  ) + '\n',
  { encoding: 'utf8' }
);

console.log('done');
