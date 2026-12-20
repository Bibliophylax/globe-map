// Smoke test for the Paleo Earth data and compositor: renders the whole world at zoom 1 for a few ages in a headless browser and prints a
// character map per age (~ sea, . land, # ice) with the land and ice shares, so a broken coast, sea level or ice field shows at a glance.
//   cd app && npx vite --port 5199 &   then   node ../scripts/check_paleo.mjs
import { chromium } from 'playwright';

const URL = process.env.APP_URL || 'http://localhost:5199/';
const AGES = (process.env.AGES || '0,8,12,21,26,60,120').split(',').map(Number);
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(URL);
const out = await page.evaluate(async (ages) => {
  const m = await import('/src/paleo/render.ts');
  const res = [];
  for (const ka of ages) {
    const W = 512, img = new Uint8ClampedArray(W * W * 4);
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const t = await m.renderTile(ka, 1, x, y);
      for (let r = 0; r < 256; r++) img.set(t.data.subarray(r * 1024, (r + 1) * 1024), ((y * 256 + r) * W + x * 256) * 4);
    }
    let land = 0, ice = 0, n = 0, rows = [];
    for (let j = 0; j < 32; j++) {
      let row = '';
      for (let i = 0; i < 96; i++) {
        const px = Math.floor((i + 0.5) * W / 96), py = Math.floor((j + 0.5) * W / 32), o = (py * W + px) * 4;
        const [r, g, b] = [img[o], img[o + 1], img[o + 2]];
        const isIce = r > 190 && g > 195 && b > 200, isSea = !isIce && b > r + 20 && b > g - 5 && r < 70;
        row += isIce ? '#' : isSea ? '~' : '.'; n++; if (!isSea) land++; if (isIce) ice++;
      }
      rows.push(row);
    }
    res.push({ ka, land: Math.round((100 * land) / n), ice: Math.round((100 * ice) / n), sea: await m.seaLevel(ka), rows });
  }
  return res;
}, AGES);
for (const r of out) console.log(`\n${r.ka} ka  sea level ${r.sea.toFixed(0)} m  land ${r.land}%  ice ${r.ice}% (of the Mercator map)\n${r.rows.join('\n')}`);
await browser.close();
