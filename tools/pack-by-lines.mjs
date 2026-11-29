/**
 * Split any text file into sequential ≤max line chunks (for mid-function fragments).
 * Usage: node tools/pack-by-lines.mjs <src> <outDir> [--max=200] [--prefix=part]
 */
import fs from 'fs';
import path from 'path';

const srcPath = process.argv[2];
const outDir = process.argv[3];
const maxArg = process.argv.find((a) => a.startsWith('--max='));
const prefixArg = process.argv.find((a) => a.startsWith('--prefix='));
const MAX = maxArg ? parseInt(maxArg.split('=')[1], 10) : 200;
const prefix = prefixArg ? prefixArg.split('=')[1] : 'part';

if (!srcPath || !outDir) {
  console.error('Usage: node tools/pack-by-lines.mjs <src> <outDir> [--max=200]');
  process.exit(1);
}

const lines = fs.readFileSync(srcPath, 'utf8').split('\n');
fs.mkdirSync(outDir, { recursive: true });
const packs = [];
let i = 0;
let part = 1;
while (i < lines.length) {
  // Prefer cutting at blank line near MAX
  let end = Math.min(i + MAX, lines.length);
  if (end < lines.length) {
    for (let j = end; j > i + Math.floor(MAX * 0.6); j--) {
      if (String(lines[j - 1]).trim() === '') {
        end = j;
        break;
      }
    }
  }
  const chunk = lines.slice(i, end).join('\n').replace(/\s+$/, '') + '\n';
  const file = `${String(part).padStart(2, '0')}-${prefix}.js`;
  const header = `/* ${path.relative('.', path.join(outDir, file)).replace(/\\/g, '/')} — part ${part} of ${path.basename(srcPath)} */\n`;
  fs.writeFileSync(path.join(outDir, file), header + chunk);
  packs.push({ file, lines: (header + chunk).split('\n').length });
  console.log(String(packs[packs.length - 1].lines).padStart(4), file);
  part++;
  i = end;
}
fs.writeFileSync(path.join(outDir, 'modules.json'), JSON.stringify(packs, null, 2));
console.log('wrote', packs.length, '->', outDir);
