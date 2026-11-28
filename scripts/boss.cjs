// Testet den Zwischenboss: Kampf, Verstärkung bei halbem Rumpf, Beute mit Lichtsäule.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1100, height: 700 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('http://localhost:5173/?shot=1&fresh=1&hour=15&paused=1&zoom=80&ship=panzerbarke');
  await p.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });
  const info = await p.evaluate(() => {
    const f = window.__fw, c = f.combat, boss = c.enemies.find((e) => e.boss);
    f.ship.x = boss.x - 30; f.ship.z = boss.z; f.ship.heading = 0;
    boss.aggro = true; c.lock(boss);
    boss.hp = boss.maxHp * 0.52;
    return { name: boss.name, hp: Math.round(boss.hp), n: c.enemies.length };
  });
  console.log('Boss', JSON.stringify(info));
  await p.waitForTimeout(8000);
  const mid = await p.evaluate(() => { const c = window.__fw.combat; const boss = c.enemies.find((e) => e.boss); return { hp: Math.round(boss.hp), help: boss.calledHelp, n: c.enemies.length, maate: c.enemies.filter((e) => e.name === 'Rostzahns Maat').length, bar: !document.getElementById('bossBar').hidden }; });
  console.log('nach 8 s', JSON.stringify(mid));
  await p.screenshot({ path: 'shots/b1.png' });
  // Boss versenken -> Beute mit Lichtsäule
  await p.evaluate(() => { const c = window.__fw.combat; const boss = c.enemies.find((e) => e.boss); boss.hp = 5; });
  await p.waitForTimeout(6000);
  const end = await p.evaluate(() => { const c = window.__fw.combat; const boss = c.enemies.find((e) => e.boss); return { alive: boss.alive, loot: c.loot.count, bosses: c.prog.stats.bosses }; });
  console.log('Ende', JSON.stringify(end));
  await p.screenshot({ path: 'shots/b2.png' });
  console.log('Fehler:', errs.length ? errs : 'keine');
  await b.close();
})();
