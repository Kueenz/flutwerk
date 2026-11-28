const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 800, height: 500 } });
  p.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await p.goto('http://localhost:5173/?shot=1&hour=10&paused=1&quality=mittel');
  await p.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });
  const st = () => p.evaluate(() => { const s = window.__fw.ship; return `x=${s.x.toFixed(1)} z=${s.z.toFixed(1)} h=${s.heading.toFixed(2)} v=${s.speed.toFixed(1)} hold=${s.holding} t=${s.target ? s.target.x.toFixed(0) + ',' + s.target.y.toFixed(0) : '-'}`; });
  console.log('start', await st());
  await p.mouse.move(700, 150);
  await p.mouse.down();
  for (let i = 0; i < 5; i++) { await p.waitForTimeout(2500); console.log('hold', await st()); }
  await p.mouse.up();
  await p.waitForTimeout(2000); console.log('released', await st());
  await p.keyboard.down('a'); await p.waitForTimeout(2500); console.log('key a', await st()); await p.keyboard.up('a');
  await b.close();
})();
