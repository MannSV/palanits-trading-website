// Regenerates raster brand images from the SVG mark and self-hosted fonts.
// Run only when the logo or brand colours change: node scripts/generate-images.mjs
// Requires Playwright with Chromium (dev tooling only; not a runtime dependency).
//
// Outputs:
//   src/static/favicon.ico            32x32 (PNG-in-ICO)
//   src/static/apple-touch-icon.png   180x180
//   src/assets/img/icon-192.png, icon-512.png
//   src/assets/img/og-image.jpg       1200x630 social preview

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

// Uses a locally or globally installed Playwright (set NODE_PATH="$(npm root -g)" for a global install).
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');

const mark = await readFile(path.join(SRC, 'assets/img/favicon.svg'), 'utf8');
const fonts = {
  sans: (await readFile(path.join(SRC, 'assets/fonts/public-sans-latin-wght.woff2'))).toString('base64'),
  serif: (await readFile(path.join(SRC, 'assets/fonts/fraunces-latin-opsz.woff2'))).toString('base64'),
};
const fontUrl = (name) => `data:font/woff2;base64,${fonts[name]}`;
const routes = (await readFile(path.join(SRC, 'assets/img/trade-routes.svg'))).toString('base64');

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });

async function shot(html, width, height, type = 'png') {
  await page.setViewportSize({ width, height });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  return page.screenshot({ type, quality: type === 'jpeg' ? 86 : undefined, omitBackground: type === 'png' });
}

const iconHtml = (size, bg) =>
  `<html><body style="margin:0;background:${bg};display:grid;place-items:center;width:${size}px;height:${size}px">` +
  mark.replace('<svg ', `<svg width="${size}" height="${size}" `) +
  '</body></html>';

const png32 = await shot(iconHtml(32, 'transparent'), 32, 32);
await writeFile(path.join(SRC, 'assets/img/icon-192.png'), await shot(iconHtml(192, 'transparent'), 192, 192));
await writeFile(path.join(SRC, 'assets/img/icon-512.png'), await shot(iconHtml(512, 'transparent'), 512, 512));
// Apple icons are masked by the OS; use a full-bleed square.
const appleSvg = mark.replace('rx="9"', 'rx="0"').replace('<svg ', '<svg width="180" height="180" ');
await writeFile(
  path.join(SRC, 'static/apple-touch-icon.png'),
  await shot(`<html><body style="margin:0">${appleSvg}</body></html>`, 180, 180),
);

// favicon.ico containing one 32x32 PNG image.
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);
const entry = Buffer.alloc(16);
entry.writeUInt8(32, 0);
entry.writeUInt8(32, 1);
entry.writeUInt8(0, 2);
entry.writeUInt8(0, 3);
entry.writeUInt16LE(1, 4);
entry.writeUInt16LE(32, 6);
entry.writeUInt32LE(png32.length, 8);
entry.writeUInt32LE(22, 12);
await writeFile(path.join(SRC, 'static/favicon.ico'), Buffer.concat([header, entry, png32]));

const og = `<!doctype html><html><head><style>
@font-face{font-family:S;src:url(${fontUrl('sans')}) format("woff2");font-weight:100 900}
@font-face{font-family:F;src:url(${fontUrl('serif')}) format("woff2");font-weight:100 900}
body{margin:0;width:1200px;height:630px;background:#f8f5ef;font-family:S;color:#10231f;position:relative;overflow:hidden}
.bg{position:absolute;right:-120px;top:-40px;width:760px;opacity:.95}
.glow{position:absolute;inset:0;background:radial-gradient(700px 360px at 95% 0%,rgba(215,154,67,.2),transparent 60%)}
.wrap{position:absolute;left:80px;top:78px;right:80px;bottom:70px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:18px}
.brand svg{width:64px;height:64px}
.name{font-family:F;font-weight:620;font-size:42px;line-height:1;color:#0b2c26}
.sub{margin-top:6px;font-size:15px;font-weight:650;letter-spacing:.32em;text-transform:uppercase;color:#8a5717}
h1{font-family:F;font-weight:560;font-size:62px;line-height:1.08;letter-spacing:-.02em;color:#0b2c26;max-width:760px;margin:auto 0 22px}
p{margin:0;font-size:24px;color:#3d4f4a;font-weight:500}
.bar{position:absolute;left:0;right:0;bottom:0;height:14px;background:#12443b}
.bar:after{content:"";position:absolute;right:0;top:0;bottom:0;width:240px;background:#d79a43}
</style></head><body><div class="glow"></div><img class="bg" src="data:image/svg+xml;base64,${routes}" alt="">
<div class="wrap"><div class="brand">${mark}<div><div class="name">Palanits</div><div class="sub">Trading</div></div></div>
<h1>Healthcare, personal care and consumer goods, traded with care.</h1>
<p>B2B wholesale trading &middot; Import &amp; export &middot; Gujarat, India</p></div><div class="bar"></div></body></html>`;
await writeFile(path.join(SRC, 'assets/img/og-image.jpg'), await shot(og, 1200, 630, 'jpeg'));

await browser.close();
console.log('Images generated.');
