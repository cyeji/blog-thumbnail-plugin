/**
 * Render every .thumb in a blog-thumbnail HTML file to a 1:1 PNG.
 *
 * Usage:
 *   node shoot.mjs [htmlFile] [outDir] [photoPath]
 *   node shoot.mjs thumbnail.html img ./my-photo.jpg
 *
 * Defaults: htmlFile=./thumbnail.html, outDir=./img (relative to CWD).
 *
 * The photo is NOT hardcoded by filename:
 *   - if photoPath is given, that image is used;
 *   - else the first image file sitting next to the HTML is auto-detected.
 * It's injected at render time as the background of every .photo element, so
 * the same template works for any photo without editing the HTML.
 *
 * Each PNG is named from the thumb's `data-name` attribute (falling back to
 * thumb-<index>). Output is 2× scale (2000×2000) for upload sharpness.
 *
 * Playwright is often NOT installed in the project. This script searches local
 * node_modules, the npx cache, and the global npm root, so `node shoot.mjs`
 * just works. If it can't find a browser, it prints the one fix command.
 */
import { readdirSync, existsSync, mkdirSync, statSync } from 'fs';
import { join, resolve, isAbsolute, dirname, extname } from 'path';
import { homedir } from 'os';
import { pathToFileURL } from 'url';
import { execSync } from 'child_process';

const IMG_EXT = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'];

function findPlaywright() {
  const hits = [];
  const add = (p) => { if (p && existsSync(p)) hits.push(p); };
  // 1) local node_modules, walking up from CWD
  let dir = process.cwd();
  for (let i = 0; i < 6; i++) {
    add(join(dir, 'node_modules', 'playwright', 'index.js'));
    const up = resolve(dir, '..');
    if (up === dir) break;
    dir = up;
  }
  // 2) npx cache (~/.npm/_npx/<hash>/node_modules/playwright)
  const npx = join(homedir(), '.npm', '_npx');
  if (existsSync(npx)) {
    for (const h of readdirSync(npx)) add(join(npx, h, 'node_modules', 'playwright', 'index.js'));
  }
  // 3) global npm root
  try {
    const groot = execSync('npm root -g', { encoding: 'utf8' }).trim();
    add(join(groot, 'playwright', 'index.js'));
  } catch { /* npm may be unavailable; ignore */ }
  return hits[0] || null;
}

const htmlArg = process.argv[2] || 'thumbnail.html';
const outArg = process.argv[3] || 'img';
const photoArg = process.argv[4] || null;
const htmlPath = isAbsolute(htmlArg) ? htmlArg : resolve(process.cwd(), htmlArg);
const outDir = isAbsolute(outArg) ? outArg : resolve(process.cwd(), outArg);

if (!existsSync(htmlPath)) {
  console.error(`✗ HTML not found: ${htmlPath}`);
  process.exit(1);
}

// resolve the photo (explicit arg wins; else first image next to the HTML)
function resolvePhoto() {
  if (photoArg) {
    const p = isAbsolute(photoArg) ? photoArg : resolve(process.cwd(), photoArg);
    if (existsSync(p)) return p;
    console.warn(`! photo not found, ignoring: ${p}`);
  }
  const htmlDir = dirname(htmlPath);
  const found = readdirSync(htmlDir)
    .filter(f => IMG_EXT.includes(extname(f).toLowerCase()))
    .filter(f => statSync(join(htmlDir, f)).isFile())
    .sort();
  return found.length ? join(htmlDir, found[0]) : null;
}
const photoPath = resolvePhoto();

const pwPath = findPlaywright();
if (!pwPath) {
  console.error('✗ Playwright not found. Install it once with:\n    npx playwright install chromium');
  process.exit(1);
}
const pw = (await import(pathToFileURL(pwPath).href)).default;
const { chromium } = pw;

mkdirSync(outDir, { recursive: true });

let browser;
try {
  browser = await chromium.launch();
} catch (e) {
  console.error('✗ Could not launch Chromium. Run:  npx playwright install chromium');
  console.error(String(e.message || e).split('\n')[0]);
  process.exit(1);
}

const page = await browser.newPage({ viewport: { width: 1000, height: 1000 }, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'networkidle' });
await page.addStyleTag({ content: '.label{display:none !important;}' });

if (photoPath) {
  const url = pathToFileURL(photoPath).href;
  await page.evaluate((u) => {
    document.querySelectorAll('.photo').forEach(el => {
      el.style.backgroundImage = `url("${u}")`;
      el.querySelectorAll('.ph-icon, .ph-text').forEach(n => n.style.display = 'none');
    });
  }, url);
  console.log('photo:', photoPath);
} else {
  console.log('photo: none — rendering placeholder. Put an image next to the HTML or pass a path.');
}

await page.evaluate(() => document.fonts.ready);

const thumbs = await page.$$('.thumb');
if (thumbs.length === 0) {
  console.error('✗ No .thumb elements found in the HTML.');
  await browser.close();
  process.exit(1);
}

console.log(`Rendering ${thumbs.length} thumbnail(s) → ${outDir}`);
for (let i = 0; i < thumbs.length; i++) {
  const name = (await thumbs[i].getAttribute('data-name')) || `thumb-${String(i + 1).padStart(2, '0')}`;
  const file = join(outDir, `${name}.png`);
  await thumbs[i].screenshot({ path: file });
  console.log('  saved', name + '.png');
}

await browser.close();
console.log('Done.');
