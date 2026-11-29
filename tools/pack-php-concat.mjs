/**
 * Split PHP into ≤max line fragment files + concat-require loader.
 * Fragments may be mid-block; loader concatenates then require()s a temp file.
 *
 * Usage: node tools/pack-php-concat.mjs <src.php> [outDir] [--max=180]
 */
import fs from 'fs';
import path from 'path';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const srcPath = args[0];
const maxArg = process.argv.find((a) => a.startsWith('--max='));
const MAX = maxArg ? parseInt(maxArg.split('=')[1], 10) : 180;
if (!srcPath) {
  console.error('Usage: node tools/pack-php-concat.mjs <src.php> [outDir] [--max=180]');
  process.exit(1);
}

const abs = path.resolve(srcPath);
const lines = fs.readFileSync(abs, 'utf8').split('\n');
if (lines.length <= 200) {
  console.log('skip', srcPath, lines.length);
  process.exit(0);
}

const outDir = args[1]
  ? path.resolve(args[1])
  : path.join(path.dirname(abs), path.basename(abs, '.php') + '-parts');
const prefix = path.basename(abs, '.php');
const bak = abs + '.bak-before-split';
if (!fs.existsSync(bak)) fs.copyFileSync(abs, bak);

fs.mkdirSync(outDir, { recursive: true });
const packs = [];
let i = 0;
let part = 1;
while (i < lines.length) {
  let end = Math.min(i + MAX, lines.length);
  if (end < lines.length) {
    for (let j = end; j > i + Math.floor(MAX * 0.55); j--) {
      if (String(lines[j - 1]).trim() === '') {
        end = j;
        break;
      }
    }
  }
  const file = `${String(part).padStart(2, '0')}-${prefix}.frag.php`;
  const chunk = lines.slice(i, end).join('\n').replace(/\s+$/, '') + '\n';
  fs.writeFileSync(path.join(outDir, file), chunk);
  packs.push(file);
  console.log(String(chunk.split('\n').length).padStart(4), file);
  part++;
  i = end;
}
fs.writeFileSync(path.join(outDir, 'modules.json'), JSON.stringify(packs, null, 2));

// Placeholder until build-php-from-parts runs (keeps __DIR__ correct in generated output)
fs.writeFileSync(
  abs,
  `<?php\n/** Parts ready in ${path.basename(outDir)}/ — run: node tools/build-php-from-parts.mjs ${path.relative('.', abs).replace(/\\/g, '/')} */\nthrow new RuntimeException('Build PHP parts first: node tools/build-php-from-parts.mjs ${path.relative('.', abs).replace(/\\/g, '/')}');\n`
);
console.log('wrote', packs.length, '->', outDir);
