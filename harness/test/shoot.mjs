/* simple.containers - screenshot one harness page (development aid).
 *   node shoot.mjs <path-or-url> <out.png> [width] [height] [fullPage]
 * Needs a Chrome listening on CDP_URL (default http://localhost:9223). */
import puppeteer from 'puppeteer-core';
const [, , target, out, w = '1280', h = '900', full = '1'] = process.argv;
const BASE = process.env.HARNESS_URL || 'http://localhost:8090';
const browser = await puppeteer.connect({ browserURL: process.env.CDP_URL || 'http://localhost:9223' });
const page = await browser.newPage();
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await page.setViewport({ width: +w, height: +h, deviceScaleFactor: 1 });
await page.goto(target.startsWith('http') ? target : BASE + target, { waitUntil: 'networkidle0' });
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: out, fullPage: full === '1' });
console.log(logs.join('\n'));
await page.close();
await browser.disconnect();
