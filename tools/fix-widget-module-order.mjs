import fs from 'fs';
import { execSync } from 'child_process';

/** Reorder: finish initPageTracker (presence events + wire) BEFORE boot-ui / buildWidget. */
const man = JSON.parse(fs.readFileSync('widget/src/modules.json', 'utf8'));
const files = man.map((r) => (typeof r === 'string' ? r : r.file));

const bootUi = files.filter((f) => f.startsWith('presence/boot-ui/'));
const withoutBootUi = files.filter((f) => !f.startsWith('presence/boot-ui/'));

const wireIdx = withoutBootUi.indexOf('presence/wire.js');
if (wireIdx < 0) {
  console.error('wire.js missing');
  process.exit(1);
}

const next = [
  ...withoutBootUi.slice(0, wireIdx + 1),
  ...bootUi,
  ...withoutBootUi.slice(wireIdx + 1),
];

const out = next.map((file) => ({ file, desc: file }));
fs.writeFileSync('widget/src/modules.json', JSON.stringify(out, null, 2) + '\n');
console.log('modules order fixed; boot-ui after wire');
console.log(next.slice(0, 20).join('\n'));

// Restore early calls in boot/02
const boot2Path = 'widget/src/boot/02-boot.js';
let boot2 = fs.readFileSync(boot2Path, 'utf8');
if (!boot2.includes('setupReloadDetection();')) {
  boot2 = boot2.replace(
    /\/\/ setupReloadDetection \+ setupSiteNavigationDetection run after defs \(presence\/boot-ui\)\n/,
    'setupReloadDetection();\n    setupSiteNavigationDetection();\n'
  );
  if (!boot2.includes('setupReloadDetection();')) {
    boot2 = boot2.replace(
      /(localStorage\.removeItem\(TOKEN_STORAGE_KEY\);\s*\n\s*\} catch \(ignore\) \{\}\s*\n)/,
      '$1\n    setupReloadDetection();\n    setupSiteNavigationDetection();\n'
    );
  }
  fs.writeFileSync(boot2Path, boot2);
  console.log('restored calls in boot/02');
}

// Fix boot-ui/02: remove hooks stuck inside buildWidget open
const bui2 = 'widget/src/presence/boot-ui/02-boot-ui.js';
let t = fs.readFileSync(bui2, 'utf8');
t = t.replace(
  /\n\s*\/\* lc-boot-hooks[\s\S]*setupSiteNavigationDetection\(\);\s*$/,
  '\n'
);
// Ensure file ends with buildWidget opener only
if (!/function buildWidget\(\)\s*\{\s*$/.test(t.trim()) && !t.includes('function buildWidget()')) {
  console.warn('buildWidget opener missing — check file');
}
// Trim trailing hooks leftover
t = t.replace(/\n\s*\/\* lc-boot-hooks[\s\S]*$/, '\n');
if (!t.includes('function buildWidget()')) {
  t = t.replace(/\s*$/, '\n\n    function buildWidget() {\n');
} else {
  // If buildWidget exists but body was polluted, cut after opener
  t = t.replace(
    /function buildWidget\(\)\s*\{[\s\S]*$/,
    'function buildWidget() {\n'
  );
}
fs.writeFileSync(bui2, t);
console.log('boot-ui/02 cleaned, ends with buildWidget opener');

// Verify hoist depths
execSync('node tools/check-widget-hoist.mjs', { stdio: 'inherit' });
