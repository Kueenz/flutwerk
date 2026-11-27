const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 800, height: 500 } });
  p.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await p.goto('http://localhost:5173/?shot=1&hour=9.5&paused=1&tx=60&tz=-10&ui=0');
  await p.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });
  for (let i = 0; i < 4; i++) {
    console.log(await p.evaluate(() => { const s = window.__fw.ship; return JSON.stringify({ x: s.x.toFixed(1), z: s.z.toFixed(1), h: s.heading.toFixed(2), v: s.speed.toFixed(2), t: s.target }); }));
    await p.waitForTimeout(1500);
  }
  await b.close();
})();
