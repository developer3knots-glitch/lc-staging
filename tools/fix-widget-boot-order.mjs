/**
 * 1) Move early boot calls that need later-defined fns to after those defs.
 * 2) Report which boot files have net brace imbalance.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));

function netBraces(text) {
  let depth = 0;
  let inS = null;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const n = text[i + 1];
    if (inS) {
      if (c === '\\') {
        i++;
        continue;
      }
      if (c === inS) inS = null;
      continue;
    }
    if (c === '/' && n === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && n === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++;
      i++;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      inS = c;
      continue;
    }
    if (c === '{') depth++;
    if (c === '}') depth--;
  }
  return depth;
}

for (const f of [
  'widget/src/boot/01-boot.js',
  'widget/src/boot/02-boot.js',
  'widget/src/boot/03-boot.js',
  'widget/src/presence/boot-ui/01-boot-ui.js',
  'widget/src/presence/boot-ui/02-boot-ui.js',
]) {
  console.log(netBraces(fs.readFileSync(f, 'utf8')), f);
}

const boot2Path = 'widget/src/boot/02-boot.js';
let boot2 = fs.readFileSync(boot2Path, 'utf8');
if (boot2.includes('setupReloadDetection();')) {
  boot2 = boot2.replace(
    /\n\s*setupReloadDetection\(\);\s*\n\s*setupSiteNavigationDetection\(\);\s*\n/,
    '\n    // setupReloadDetection + setupSiteNavigationDetection run after defs (presence/boot-ui)\n'
  );
  fs.writeFileSync(boot2Path, boot2);
  console.log('removed early calls from boot/02');
}

const bootUi2Path = 'widget/src/presence/boot-ui/02-boot-ui.js';
let bootUi2 = fs.readFileSync(bootUi2Path, 'utf8');
if (!bootUi2.includes('/* lc-boot-hooks */')) {
  bootUi2 =
    bootUi2.replace(/\s+$/, '') +
    `

    /* lc-boot-hooks — must run after function defs exist in this scope */
    setupReloadDetection();
    setupSiteNavigationDetection();
`;
  fs.writeFileSync(bootUi2Path, bootUi2);
  console.log('appended calls to boot-ui/02');
}

// Verify: if defs are still nested deeper than calls, also duplicate thin wrappers at IIFE top via boot/03 end
const bootUi1 = fs.readFileSync('widget/src/presence/boot-ui/01-boot-ui.js', 'utf8');
console.log('boot-ui/01 net', netBraces(bootUi1));
console.log('boot-ui/02 net', netBraces(fs.readFileSync(bootUi2Path, 'utf8')));
