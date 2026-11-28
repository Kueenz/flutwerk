// Automatischer Durchspieltest: Autopilot kämpft, sammelt, erledigt Aufträge; dazu Nacht, Sturm, Geist, Schwarm, Boss und Logbuch.
// Aufruf: node scripts/playthrough.cjs  (Entwicklungsserver muss auf Port 5173 laufen)
const { chromium } = require('playwright');

async function main() {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  await page.goto('http://localhost:5173/?shot=1&fresh=1&hour=12');
  await page.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });

  // Spielt eine Zeitspanne mit Autopilot und gibt den Spielstand zurück
  const play = (sec, skipBoss) => page.evaluate(([sec, skipBoss]) => {
    const fw = window.__fw, combat = fw.combat, ship = fw.ship;
    for (let t = 0; t < sec; t += 0.5) {
      const alive = combat.enemies.filter((e) => e.alive && !(skipBoss && e.boss));
      alive.sort((a, c) => Math.hypot(a.x - ship.x, a.z - ship.z) - Math.hypot(c.x - ship.x, c.z - ship.z));
      const foe = alive[0];
      if (foe) {
        combat.lock(foe);
        const d = Math.hypot(foe.x - ship.x, foe.z - ship.z);
        const ang = Math.atan2(foe.x - ship.x, foe.z - ship.z) + (d < 30 ? 1.2 : 0.3);
        ship.setTarget(ship.x + Math.sin(ang) * 30, ship.z + Math.cos(ang) * 30);
        ship.holding = true;
        if (d < 30 && combat.harpoonCd <= 0) combat.harpoon();
        if (ship.hp < ship.maxHp * 0.4) combat.repair();
      }
      fw.step(0.5);
    }
    const pr = combat.prog;
    return {
      stufe: pr.level, gold: pr.gold, siege: pr.kills, gesunken: pr.stats.sunk, erledigt: pr.questsDone,
      auftraege: pr.quests.map((q) => q.title + ' ' + Math.floor(q.have) + '/' + q.need),
      erfolge: pr.achievements, glimmer: fw.glimmer.count, gegner: combat.enemies.length, rumpf: Math.round(ship.hp),
    };
  }, [sec, skipBoss]);

  console.log('Tag, 90 s:', JSON.stringify(await play(90, true)));

  // Logbuch: alle Reiter öffnen, erfüllte Aufträge abholen
  await page.keyboard.press('b');
  await page.waitForTimeout(400);
  for (const tab of ['kapitaen', 'auftraege', 'laderaum', 'werft', 'waffen', 'labor', 'crew', 'gilde', 'bestiarium', 'karte']) {
    await page.click('[data-act="tab"][data-k="' + tab + '"]');
    await page.waitForTimeout(150);
    if (tab === 'auftraege') {
      let claimed = 0;
      for (;;) {
        const btn = await page.$('[data-act="claim"]');
        if (!btn) break;
        await btn.click();
        await page.waitForTimeout(200);
        claimed++;
      }
      console.log('Aufträge abgeholt:', claimed);
    }
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  // Nacht mit Geisterschiff und Glimmerschwarm
  await page.evaluate(() => {
    const fw = window.__fw;
    fw.dayNight.hour = 22.5;
    fw.combat.spawnGhost(true);
    fw.glimmer.startSwarm(fw.ship.x + 20, fw.ship.z);
  });
  console.log('Nacht, 60 s:', JSON.stringify(await play(60, true)));

  // Bosskampf (Boss auf 30 % gesetzt, damit die Verstärkung kommt)
  await page.evaluate(() => {
    const fw = window.__fw, boss = fw.combat.enemies.find((e) => e.boss);
    fw.ship.x = boss.x - 30; fw.ship.z = boss.z;
    boss.aggro = true; boss.hp = boss.maxHp * 0.3;
  });
  console.log('Boss, 60 s:', JSON.stringify(await play(60, false)));

  console.log('Fehler:', errors.length ? [...new Set(errors)].slice(0, 8) : 'keine');
  await browser.close();
}

main();
