// Screenshots aller Logbuch-Reiter in einem Durchlauf. Aufruf: node scripts/menushots.cjs [prefix] [query]
const { chromium } = require('playwright');
(async () => {
  const pre = process.argv[2] || 'mm', q = process.argv[3] || 'demo=guild';
  const w = Number(process.env.W || 1280), h = Number(process.env.H || 800);
  const tabs = (process.env.TABS || 'kapitaen,laderaum,werft,waffen,labor,crew,gilde,bestiarium,karte').split(',');
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: Number(process.env.DPR || 1) });
  p.on('pageerror', (e) => console.log('[pageerror]', e.message));
  p.on('console', (m) => { if (m.type() === 'error') console.log('[console]', m.text().slice(0, 200)); });
  await p.goto(`http://localhost:5173/?shot=1&paused=1&hour=17&${q}&menu=${tabs[0]}`);
  await p.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });
  await p.waitForTimeout(1200);
  for (const t of tabs) {
    await p.click(`[data-act="tab"][data-k="${t}"]`); await p.waitForTimeout(500);
    await p.screenshot({ path: `shots/${pre}_${t}.png` });
    if (process.env.SCROLL) { await p.evaluate(() => { const m = document.getElementById('mBody'); m.scrollTop = m.scrollHeight; }); await p.waitForTimeout(300); await p.screenshot({ path: `shots/${pre}_${t}_b.png` }); }
    console.log(t, 'ok');
  }
  await b.close();
})();
