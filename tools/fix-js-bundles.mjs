import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));

const umdLibs = new Set([
  'lc-chat-attachments',
  'lc-notify-sound',
  'lc-realtime',
  'lc-tab-notify',
  'lc-time',
]);

const bundles = fs
  .readdirSync('assets/js')
  .filter((f) => f.endsWith('-bundle.php') && f !== '_bundle-lib.php');

for (const bundle of bundles) {
  const name = bundle.replace(/-bundle\.php$/, '');
  const mode = umdLibs.has(name) ? 'umd' : 'iife';
  const php = `<?php
require_once __DIR__ . '/_bundle-lib.php';
lc_js_bundle_emit(__DIR__ . '/${name}', '${mode}');
`;
  fs.writeFileSync(path.join('assets/js', bundle), php);
  console.log('rewrote', bundle, mode);
}

console.log('\nvalidate...');
let failed = 0;
for (const bundle of bundles) {
  try {
    const out = execSync(`php assets/js/${bundle}`, {
      encoding: 'utf8',
      maxBuffer: 20e6,
      env: { ...process.env, PHP_CLI_MODE: '1' },
    });
    // strip possible BOM/utf16 from windows redirects — php direct should be utf8
    try {
      new Function(out);
      console.log('OK', bundle, out.split(/\n/).length, 'lines');
    } catch (e) {
      console.error('PARSE FAIL', bundle, e.message);
      failed++;
    }
  } catch (e) {
    console.error('PHP FAIL', bundle, String(e.stderr || e.message).slice(0, 200));
    failed++;
  }
}
if (failed) process.exit(1);
console.log('all bundles parse OK');
