// Szenarien für Screenshots: Harpune, Beute nach einem Sieg, Untergang.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', (e) => console.log('[pageerror]', e.message));
  const sim = (secs, fn) => p.evaluate(([secs, fnSrc]) => {
    const fw = window.__fw, c = fw.combat;
    const f = new Function('fw', 'c', 'i', fnSrc);
    for (let i = 0; i < secs * 30; i++) {
      fw.__t = (fw.__t || 0) + 1 / 30;
      f(fw, c, i);
      fw.ship.update(1 / 30, fw.__t, c.hm, 0, { emit() {} }, { emit() {} });
      c.update(1 / 30, fw.__t, 0, 0);
    }
  }, [secs, fn || '']);
  const go = async (q) => { await p.goto(`http://localhost:5173/?shot=1&paused=1&${q}`); await p.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 }); };

  // 1) Harpune auf den Schlammaal
  await go('hour=11&fight=serpent&fd=20&heading=1.57&zoom=50');
  await p.evaluate(() => window.__fw.combat.harpoon());
  await p.waitForTimeout(2500);
  await p.screenshot({ path: 'shots/s_harpoon.png' });

  // 2) Qualle besiegen, dann Beute zeigen
  await go('hour=16.5&fight=jelly&fd=22&zoom=55');
  await sim(25, "fw.ship.manual = { throttle: 1, turn: 0.35 };");
  await p.evaluate(() => { const fw = window.__fw; fw.ship.manual = null; fw.ship.speed = 0; });
  const st = await p.evaluate(() => { const c = window.__fw.combat; return { loot: c.loot.count, jelly: c.enemies.filter(e => e.kind === 'jelly').map(e => e.alive) }; });
  console.log('nach Kampf', JSON.stringify(st));
  await p.waitForTimeout(2500);
  await p.screenshot({ path: 'shots/s_loot.png' });

  // 3) Untergang
  await go('hour=18&zoom=55');
  await p.evaluate(() => { const c = window.__fw.combat; c.player.ship.damage(5000); c['playerDied'](); });
  await sim(2.2, '');
  await p.waitForTimeout(2500);
  await p.screenshot({ path: 'shots/s_sink.png' });
  await b.close();
})();
