// Navigations-Test: Seekarte öffnen (Screenshot), Kurs zu einem fernen Ort planen und abfahren.
// Aufruf: node scripts/navtest.cjs  (Vite muss auf :5173 laufen)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: Number(process.env.W || 1280), height: Number(process.env.H || 760) } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  const zone = process.env.ZONE || 'bucht';
  await p.goto(`http://localhost:5173/?shot=1&hour=12&paused=1&zone=${zone}`);
  await p.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });
  const target = process.env.TARGET || 'Wrack der Seeschwalbe';
  const r = await p.evaluate(async (target) => {
    const fw = window.__fw;
    const poi = fw.pois.find((q) => q.name === target);
    const t0 = performance.now();
    fw.navigate(poi.x, poi.z);
    const ms = performance.now() - t0;
    const pts = fw.route().map((q) => [Math.round(q.x), Math.round(q.z)]);
    return { poi: [poi.x, poi.z], ms: Math.round(ms), pts, start: [Math.round(fw.ship.x), Math.round(fw.ship.z)] };
  }, target);
  console.log('route', JSON.stringify(r));
  await p.keyboard.press('m');
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `shots/seachart${process.env.W || ''}.png` });
  await p.mouse.move(820, 300);
  await p.waitForTimeout(800);
  await p.screenshot({ path: 'shots/seachart_hover.png' });
  await p.keyboard.press('Escape');
  // abfahren: Simulation in grossen Schritten
  const res = await p.evaluate(async () => {
    const fw = window.__fw, c = fw.combat;
    let stuck = 0, last = [fw.ship.x, fw.ship.z], t = 0;
    for (let i = 0; i < 30 * 240 && fw.route().length; i++) {
      const dt = 1 / 30; t += dt;
      fw.ship.update(dt, t, c.hm, 0, { emit() {} }, { emit() {} });
      fw.step ? 0 : 0;
      // Route-Logik läuft im Spiel-Loop; hier nachbilden
      fw.__routeTick?.();
      if (i % 30 === 0) { const d = Math.hypot(fw.ship.x - last[0], fw.ship.z - last[1]); if (d < 1) stuck++; last = [fw.ship.x, fw.ship.z]; }
    }
    return { end: [Math.round(fw.ship.x), Math.round(fw.ship.z)], left: fw.route().length, stuck };
  });
  console.log('drive', JSON.stringify(res));
  console.log('Fehler:', errs.length ? errs.join('\n') : 'keine');
  await b.close();
})();
