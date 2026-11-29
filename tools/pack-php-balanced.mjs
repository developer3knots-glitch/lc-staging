/**
 * Split a PHP file into ≤max-line parts at brace/depth-0 boundaries, then
 * replace the source with a require loader. Skips tools/_patched.
 *
 * Usage: node tools/pack-php-balanced.mjs <src.php> [outDir] [--max=200]
 */
import fs from 'fs';
import path from 'path';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const srcPath = args[0];
const maxArg = process.argv.find((a) => a.startsWith('--max='));
const MAX = maxArg ? parseInt(maxArg.split('=')[1], 10) : 200;
if (!srcPath) {
  console.error('Usage: node tools/pack-php-balanced.mjs <src.php> [outDir] [--max=200]');
  process.exit(1);
}

const abs = path.resolve(srcPath);
const text = fs.readFileSync(abs, 'utf8');
const lines = text.split('\n');
if (lines.length <= MAX) {
  console.log('skip (<=max)', srcPath, lines.length);
  process.exit(0);
}

const outDir = args[1]
  ? path.resolve(args[1])
  : path.join(path.dirname(abs), path.basename(abs, '.php') + '-parts');
const prefix = path.basename(abs, '.php');

/** Approximate PHP brace depth ignoring strings/comments (good enough for cut points). */
function depthsAtLines(srcLines) {
  const depths = new Array(srcLines.length);
  let depth = 0;
  let inS = null; // ' " or `
  let inLineComment = false;
  let inBlockComment = false;
  for (let li = 0; li < srcLines.length; li++) {
    const line = srcLines[li];
    inLineComment = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      const n = line[i + 1];
      if (inBlockComment) {
        if (c === '*' && n === '/') {
          inBlockComment = false;
          i++;
        }
        continue;
      }
      if (inLineComment) continue;
      if (inS) {
        if (c === '\\') {
          i++;
          continue;
        }
        if (c === inS) inS = null;
        continue;
      }
      if (c === '/' && n === '/') {
        inLineComment = true;
        i++;
        continue;
      }
      if (c === '/' && n === '*') {
        inBlockComment = true;
        i++;
        continue;
      }
      if (c === "'" || c === '"' || c === '`') {
        inS = c;
        continue;
      }
      if (c === '{') depth++;
      else if (c === '}') depth = Math.max(0, depth - 1);
    }
    depths[li] = depth; // depth AFTER this line
  }
  return depths;
}

const depths = depthsAtLines(lines);
const cutAfter = []; // exclusive end indices
let start = 0;
while (start < lines.length) {
  if (lines.length - start <= MAX) {
    cutAfter.push(lines.length);
    break;
  }
  let ideal = Math.min(start + MAX, lines.length);
  let chosen = -1;
  // Prefer blank line at depth 0 in window [start+floor(MAX*0.45), ideal]
  const lo = start + Math.floor(MAX * 0.45);
  for (let j = ideal; j > lo; j--) {
    const prevDepth = j - 1 >= start ? depths[j - 1] : 0;
    if (prevDepth === 0 && String(lines[j - 1]).trim() === '') {
      chosen = j;
      break;
    }
  }
  if (chosen < 0) {
    for (let j = ideal; j > lo; j--) {
      if ((j - 1 >= start ? depths[j - 1] : 0) === 0) {
        chosen = j;
        break;
      }
    }
  }
  if (chosen < 0) {
    // Cannot cut under MAX without breaking a block — emit oversized chunk to end of block
    let j = ideal;
    while (j < lines.length && depths[j - 1] > 0) j++;
    chosen = j;
    console.warn(
      'WARN oversized chunk',
      path.basename(srcPath),
      'lines',
      start + 1,
      '-',
      chosen,
      'span',
      chosen - start
    );
  }
  if (chosen <= start) chosen = Math.min(start + MAX, lines.length);
  cutAfter.push(chosen);
  start = chosen;
}

fs.mkdirSync(outDir, { recursive: true });
const bak = abs + '.bak-before-split';
if (!fs.existsSync(bak)) fs.copyFileSync(abs, bak);

const packs = [];
let from = 0;
let part = 1;
for (const to of cutAfter) {
  const chunkLines = lines.slice(from, to);
  let chunk = chunkLines.join('\n');
  // Ensure each part is a valid PHP file: if it contains PHP code without opening tag, prepend
  const hasOpen = /<\?php/i.test(chunk);
  const hasClose = /\?>/.test(chunk);
  // If previous parts left us "inside" PHP (no closing ?>), subsequent parts need <?php
  // Heuristic: if chunk doesn't start with < or <? and looks like PHP, prepend <?php
  const trimmed = chunk.trimStart();
  if (trimmed && !trimmed.startsWith('<?') && !trimmed.startsWith('<')) {
    chunk = "<?php\n" + chunk;
  } else if (trimmed && trimmed.startsWith('<') && !trimmed.startsWith('<?')) {
    // HTML — fine as raw include
  }
  const file = `${String(part).padStart(2, '0')}-${prefix}.php`;
  fs.writeFileSync(path.join(outDir, file), chunk.replace(/\s+$/, '') + '\n');
  packs.push(file);
  console.log(String(chunk.split('\n').length).padStart(4), file);
  part++;
  from = to;
}

const relDir = path.basename(outDir);
fs.writeFileSync(
  abs,
  `<?php\n/** Split loader — edit parts in ${relDir}/ (backup: ${path.basename(bak)}) */\n` +
    packs.map((f) => `require __DIR__ . '/${relDir}/${f}';`).join('\n') +
    '\n'
);
fs.writeFileSync(path.join(outDir, 'modules.json'), JSON.stringify(packs, null, 2));
console.log('wrote', packs.length, '->', outDir, 'loader', path.relative('.', abs));
