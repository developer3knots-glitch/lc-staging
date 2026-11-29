/**
 * Split a PHP file of functions into ≤max line files + loader.
 * Usage: node tools/pack-php-functions.mjs <src.php> <outDir> [--max=200] [--loader=../X.php]
 */
import fs from 'fs';
import path from 'path';

const srcPath = process.argv[2];
const outDir = process.argv[3];
const maxArg = process.argv.find((a) => a.startsWith('--max='));
const loaderArg = process.argv.find((a) => a.startsWith('--loader='));
const MAX = maxArg ? parseInt(maxArg.split('=')[1], 10) : 200;
const loaderPath = loaderArg ? loaderArg.split('=')[1] : srcPath;

if (!srcPath || !outDir) {
  console.error('Usage: node tools/pack-php-functions.mjs <src.php> <outDir> [--max=200]');
  process.exit(1);
}

const text = fs.readFileSync(srcPath, 'utf8');
const lines = text.split('\n');

// Keep header until first function/class
let headerEnd = 0;
for (let i = 0; i < lines.length; i++) {
  if (/^\s*(?:function |class |trait |interface )/.test(lines[i])) {
    headerEnd = i;
    break;
  }
  headerEnd = i + 1;
}
const header = lines.slice(0, headerEnd).join('\n').replace(/\s+$/, '');

function extractAt(idx) {
  const line = lines[idx];
  if (!/^\s*(?:function |class |trait |interface )/.test(line)) return null;
  // find opening brace
  let braceLine = idx;
  let openPos = lines[idx].indexOf('{');
  while (openPos < 0 && braceLine + 1 < lines.length) {
    braceLine++;
    openPos = lines[braceLine].indexOf('{');
  }
  if (openPos < 0) return null;
  let depth = 0;
  const buf = [];
  for (let j = idx; j < lines.length; j++) {
    buf.push(lines[j]);
    const L = lines[j];
    for (let k = j === idx ? 0 : 0; k < L.length; k++) {
      if (L[k] === '{') depth++;
      else if (L[k] === '}') {
        depth--;
        if (depth === 0) {
          const nameMatch = line.match(/(?:function|class|trait|interface)\s+([A-Za-z0-9_]+)/);
          return { from: idx, to: j, text: buf.join('\n'), name: (nameMatch && nameMatch[1]) || 'block', lines: j - idx + 1 };
        }
      }
    }
  }
  return null;
}

const segments = [];
let i = headerEnd;
while (i < lines.length) {
  const fn = extractAt(i);
  if (fn) {
    segments.push(fn);
    i = fn.to + 1;
    // skip blank lines
    while (i < lines.length && !String(lines[i]).trim()) i++;
    continue;
  }
  // skip orphan non-function (closing php etc)
  i++;
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, '_header.php'), (header.includes('<?php') ? header : '<?php\n' + header) + '\n');

const packs = [];
let bucket = [];
let bucketLines = 0;
let part = 1;
function flush() {
  if (!bucket.length) return;
  const body = bucket.join('\n\n');
  const file = `${String(part).padStart(2, '0')}-part.php`;
  const out = `<?php\n/** Split from ${path.basename(srcPath)} part ${part} */\n${body}\n`;
  fs.writeFileSync(path.join(outDir, file), out);
  packs.push(file);
  console.log(String(out.split('\n').length).padStart(4), file);
  part++;
  bucket = [];
  bucketLines = 0;
}

for (const seg of segments) {
  if (seg.lines > MAX) {
    flush();
    bucket.push(seg.text);
    flush();
    continue;
  }
  if (bucketLines && bucketLines + seg.lines + 2 > MAX) flush();
  bucket.push(seg.text);
  bucketLines += seg.lines + 2;
}
flush();

// Backup original then write loader
const bak = srcPath + '.bak-before-split';
if (!fs.existsSync(bak)) fs.copyFileSync(srcPath, bak);

const reqs = [
  `<?php`,
  `/** Loader — was ${path.basename(srcPath)}; parts in ${path.relative(path.dirname(loaderPath), outDir).replace(/\\/g, '/')} */`,
  `require_once __DIR__ . '/${path.relative(path.dirname(loaderPath), path.join(outDir, '_header.php')).replace(/\\/g, '/')}';`
];
// fix relative requires from loader location
const loaderDir = path.dirname(path.resolve(loaderPath));
const outAbs = path.resolve(outDir);
const headerRel = './' + path.relative(loaderDir, path.join(outAbs, '_header.php')).replace(/\\/g, '/');
const linesOut = [
  '<?php',
  `/** Auto-split loader for ${path.basename(srcPath)} — edit parts under ${path.relative(loaderDir, outAbs).replace(/\\/g, '/')} */`,
  `require_once __DIR__ . '/${path.relative(loaderDir, path.join(outAbs, '_header.php')).replace(/\\/g, '/')}';`
];
for (const f of packs) {
  linesOut.push(`require_once __DIR__ . '/${path.relative(loaderDir, path.join(outAbs, f)).replace(/\\/g, '/')}';`);
}
linesOut.push('');
fs.writeFileSync(loaderPath, linesOut.join('\n'));
fs.writeFileSync(path.join(outDir, 'modules.json'), JSON.stringify(packs.map((f) => ({ file: f })), null, 2));
console.log('loader ->', loaderPath, 'parts', packs.length);
