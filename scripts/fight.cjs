// Kampf-Logiktest: simuliert Gefechte (ohne echte Zeit abzuwarten) und prüft die Ergebnisse.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  for (const kind of ['jelly', 'serpent', 'raider']) {
    await p.goto(`http://localhost:5173/?shot=1&hour=12&paused=1&ui=0&fight=${kind}&quality=1`);
    await p.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });
    const r = await p.evaluate(async (kind) => {
      const fw = window.__fw, c = fw.combat;
      const en = c.target;
      const log = [];
      const start = { ehp: en.hp, php: c.player.hp };
      // 40 s simulieren in kleinen Schritten über die interne simulate-Schleife: wir rufen update direkt auf
      let fired = 0, impacts = 0;
      const origFire = c.projectiles.fire.bind(c.projectiles);
      c.projectiles.fire = (s) => { if (s.faction === 'player') fired++; return origFire(s); };
      for (let i = 0; i < 40 * 30; i++) {
        const dt = 1 / 30;
        fw.__t = (fw.__t || 0) + dt;
        // Spieler fährt Kreise, damit die Breitseite immer wieder trifft
        fw.ship.manual = { throttle: 1, turn: 0.35 };
        fw.ship.update(dt, fw.__t, c.hm, 0, { emit() {} }, { emit() {} });
        c.update(dt, fw.__t, 0, 0);
        if (!en.alive && !log.length) log.push('besiegt nach ' + Math.round(i * dt) + ' s');
      }
      return { kind, enemyHp: `${start.ehp} -> ${Math.round(en.hp)}`, alive: en.alive, playerHp: `${start.php} -> ${Math.round(c.player.hp)}`, fired, gold: c.gold, xp: c.xp, level: c.player.level, loot: c.loot.count, log };
    }, kind);
    console.log(JSON.stringify(r));
  }
  console.log('Fehler:', errs.length ? errs.slice(0, 5) : 'keine');
  await b.close();
})();
