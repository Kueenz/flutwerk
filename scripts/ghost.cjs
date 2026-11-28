// Testet Nebelfahrer und Elite-Gegner: Kampf nebeneinander, Screenshot, Werte.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1100, height: 700 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('http://localhost:5173/?shot=1&fresh=1&hour=22&paused=1&zoom=62&ship=fregatte');
  await p.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });
  const info = await p.evaluate(() => {
    const f = window.__fw, c = f.combat;
    const g = c.spawnGhost(true);
    f.ship.x = g.x - 24; f.ship.z = g.z; f.ship.heading = 0; g.ship.x = g.x; g.ship.heading = Math.PI;
    c.lock(g);
    return { name: g.name, hp: g.hp, lvl: g.level, n: c.enemies.length };
  });
  console.log('Geist', JSON.stringify(info));
  await p.waitForTimeout(9000);
  await p.screenshot({ path: 'shots/g2.png' });
  const st = await p.evaluate(() => { const c = window.__fw.combat; const g = c.enemies.find((e) => e.ghost); return { ghostHp: g && Math.round(g.hp), warn: g && g.warn, playerHp: Math.round(c.player.hp), target: c.target && c.target.name }; });
  console.log('nach 9s', JSON.stringify(st));
  // Elite-Qualle daneben
  await p.evaluate(() => { const f = window.__fw, c = f.combat; const j = c.enemies.find((e) => e.kind === 'jelly'); j.setElite(true); f.ship.x = j.x - 22; f.ship.z = j.z; c.lock(j); });
  await p.waitForTimeout(6000);
  await p.screenshot({ path: 'shots/g3.png' });
  console.log('Fehler:', errs.length ? errs : 'keine');
  await b.close();
})();
