(async () => {
// Screenshots der laufenden Szene für die Grafikkontrolle.
// Aufruf: node scripts/shot.mjs <url-basis> <name>=<query> ...
const { chromium } = require('playwright');
const fs = require('node:fs');
const [base, ...jobs] = process.argv.slice(2);
fs.mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const w = Number(process.env.W || 1280), h = Number(process.env.H || 720);
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: Number(process.env.DPR || 1) });
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log('[console]', m.type(), m.text().slice(0, 300)); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
for (const job of jobs) {
  const i = job.indexOf('='); const name = job.slice(0, i), q = job.slice(i + 1);
  const t0 = Date.now();
  await page.goto(`${base}?shot=1&${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });
  await page.waitForTimeout(Number(process.env.WAIT || 3000));
  await page.screenshot({ path: `shots/${name}.png` });
  console.log(name, 'ok', Date.now() - t0, 'ms', await page.evaluate(() => document.getElementById('fps')?.textContent));
}
await browser.close();
})();
