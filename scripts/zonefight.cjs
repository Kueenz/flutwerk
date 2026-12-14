// Gebiets-Test: lädt jedes Seegebiet offline, stellt das Schiff neben einen Gegner und simuliert 40 s Gefecht.
// Aufruf: node scripts/zonefight.cjs  (Vite muss auf :5173 laufen; BASE=http://localhost:2567/ für den Server,
//   DEMO='end&lvl=32' für einen Endspiel-Spielstand, CASES=mahlstrom:raider,eis:crab, STILL=1 lässt das Schiff stillstehen)
const { chromium } = require('playwright');
const CASES = process.env.CASES ? process.env.CASES.split(',').map((c) => c.split(':')) : [['bucht', 'serpent'], ['leucht', 'jelly'], ['rost', 'crab'], ['schwefel', 'worm'], ['schwefel', 'raider']];
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  for (const [zone, kind] of CASES) {
    await p.goto(`${process.env.BASE || 'http://localhost:5173/'}?shot=1&hour=12&paused=1&ui=0&demo=${process.env.DEMO || '1'}&zone=${zone}&fight=${kind}&quality=1${process.env.SHIP ? `&ship=${process.env.SHIP}` : ""}`);
    await p.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });
    const r = await p.evaluate(async ([zone, kind, still]) => {
      const fw = window.__fw, c = fw.combat;
      const en = c.target;
      const counts = {};
      for (const e of c.enemies) counts[e.kind] = (counts[e.kind] || 0) + 1;
      const boss = c.enemies.find((e) => e.boss);
      const start = { ehp: en.hp, php: c.player.hp, lvl: en.level, name: en.name };
      let died = false;
      for (let i = 0; i < 40 * 30; i++) {
        const dt = 1 / 30;
        fw.__t = (fw.__t || 0) + dt;
        fw.ship.manual = still ? { throttle: 0, turn: 0 } : { throttle: 1, turn: 0.35 };
        fw.ship.update(dt, fw.__t, c.hm, 0, { emit() {} }, { emit() {} });
        c.update(dt, fw.__t, 0, 0);
        if (c.player.hp <= 0) died = true;
      }
      return { zone, target: `${start.name} L${start.lvl}`, kinds: counts, boss: boss && `${boss.name} L${boss.level} ${boss.maxHp}hp`,
        enemyHp: `${Math.round(start.ehp)} -> ${Math.round(en.hp)}`, alive: en.alive, playerHp: `${Math.round(start.php)} -> ${Math.round(c.player.hp)}`, died };
    }, [zone, kind, !!process.env.STILL]);
    console.log(JSON.stringify(r));
  }
  console.log('Fehler:', errs.length ? errs.slice(0, 5) : 'keine');
  await b.close();
})();
