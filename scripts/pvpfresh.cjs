// PvP mit zwei frischen Spielern – so wie zwei Freunde, die das Spiel zum ersten Mal auf dem Server öffnen.
// Prüft: im Hafen, ausserhalb des Hafens, gegen einen gemeinsamen Gegner. Vorher: npm run server
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:2567/';

async function main() {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const open = async (name) => {
    const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
    page.on('pageerror', (e) => errors.push(name + ': ' + e.message));
    // kein Spielstand: Stufe 1, Start an der Hafenausfahrt
    await page.goto(BASE + '?shot=1&mp=1&name=' + name);
    await page.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });
    return page;
  };
  const A = await open('Du'), B = await open('Freund');
  for (let i = 0; i < 30; i++) {
    const n = await Promise.all([A, B].map((p) => p.evaluate(() => window.__fw.net.remotes.size)));
    if (n[0] === 1 && n[1] === 1) break;
    await A.waitForTimeout(1000);
  }
  const info = (p) => p.evaluate(() => ({ stufe: window.__fw.combat.prog.level, x: Math.round(window.__fw.ship.x), z: Math.round(window.__fw.ship.z), hafen: window.__fw.combat.safe(window.__fw.ship.x, window.__fw.ship.z) }));
  console.log('Du:', JSON.stringify(await info(A)), '· Freund:', JSON.stringify(await info(B)));

  // Ein Versuch: Freund liegt 20 m an Backbord, Anvisieren, Kanonen feuern lassen
  const attempt = async (label, x, z) => {
    await A.evaluate(([x, z]) => { const f = window.__fw; f.ship.x = x; f.ship.z = z; f.ship.heading = 0; f.ship.speed = 0; f.ship.target = null; f.step(0.1); }, [x, z]);
    await B.evaluate(([x, z]) => { const f = window.__fw; f.ship.x = x + 20; f.ship.z = z; f.ship.heading = 0; f.ship.speed = 0; f.ship.target = null; f.ship.hp = f.ship.maxHp; f.step(0.1); }, [x, z]);
    await A.waitForTimeout(2500);
    const hp0 = await B.evaluate(() => Math.round(window.__fw.ship.hp));
    const shots0 = await A.evaluate(() => window.__fw.combat.prog.stats.shotsFired);
    const r = await A.evaluate(() => {
      const f = window.__fw, u = f.combat.extraTargets().find((x) => x.name === 'Freund');
      if (!u) return { grund: 'Freund nicht gefunden' };
      f.combat.lock(u);
      f.step(0.3);
      return { grund: f.combat.netBlock(u) };
    });
    await B.waitForTimeout(3500);
    await B.evaluate(() => window.__fw.step(0.1));
    const hp1 = await B.evaluate(() => Math.round(window.__fw.ship.hp));
    const shots1 = await A.evaluate(() => window.__fw.combat.prog.stats.shotsFired);
    const toast = await A.evaluate(() => document.getElementById('toast').textContent);
    console.log(label + ':', 'Schüsse', shots1 - shots0, '· Rumpf Freund', hp0, '->', hp1, '· Sperre:', r.grund || 'keine', '· Meldung:', toast);
  };
  await attempt('An der Startposition', -22, 26);
  // ruhiger Platz auf offener See, fern der Gegner
  const spot = await A.evaluate(() => {
    const f = window.__fw, foes = f.combat.enemies;
    let best = null, bd = 0;
    for (let x = -260; x <= 260; x += 10) for (let z = -260; z <= 260; z += 10) {
      if (f.combat.safe(x, z) || f.combat.hm.heightAt(x, z) > -6 || f.combat.hm.heightAt(x + 20, z) > -6) continue;
      const d = Math.min(...foes.map((e) => Math.min(Math.hypot(e.x - x, e.z - z), Math.hypot(e.spawnX - x, e.spawnZ - z))));
      if (d > bd) { bd = d; best = [x, z]; }
    }
    return best;
  });
  await attempt('Auf offener See', spot[0], spot[1]);

  // gemeinsamer Gegner: frischer Spieler gegen eine Qualle (Netzverkehr mitschreiben)
  await A.evaluate(() => { const f = window.__fw; f.__log = []; const prev = f.net.onMsg; f.net.onMsg = (m) => { if (['shot', 'ehit', 'deny'].includes(m.t)) f.__log.push(m.t + (m.t === 'deny' ? ':' + m.reason : '')); prev(m); }; const send = f.net.send.bind(f.net); f.net.send = (m) => { if (m.t === 'fire' || m.t === 'harpoon') f.__log.push('gesendet:' + m.t + ' foe=' + m.foe + ' side=' + m.side); send(m); }; });
  const foe = await A.evaluate(() => {
    const f = window.__fw, j = f.combat.enemies.find((e) => e.puppet && e.kind === 'jelly' && e.alive);
    f.ship.x = j.x - 22; f.ship.z = j.z; f.ship.heading = 0; f.ship.speed = 0; f.ship.target = null; f.ship.hp = f.ship.maxHp;
    f.combat.lock(j); f.step(0.1);
    return { id: j.foeId, hp: Math.round(j.hp) };
  });
  // der Test teleportiert das Schiff – dem Server ein paar Positionsmeldungen Zeit geben, nachzuziehen
  for (let k = 0; k < 6; k++) {
    await A.evaluate((id) => { const f = window.__fw, e = f.combat.enemies.find((x) => x.foeId === id); f.ship.x = e.x - 22; f.ship.z = e.z; f.ship.heading = 0; f.ship.speed = 0; f.net.flush({ x: f.ship.x, z: f.ship.z, h: 0, s: 0, hp: f.ship.hp, mhp: f.ship.maxHp, alive: true }); }, foe.id);
    await A.waitForTimeout(1000);
  }
  await A.evaluate(() => window.__fw.step(0.3));
  await A.waitForTimeout(3500);
  const foeHp = await A.evaluate((id) => { const e = window.__fw.combat.enemies.find((x) => x.foeId === id); return Math.round(e.hp); }, foe.id);
  console.log('Gegen eine Qualle: Rumpf', foe.hp, '->', foeHp, '· Verkehr:', JSON.stringify(await A.evaluate(() => window.__fw.__log)), '· Schüsse', await A.evaluate(() => window.__fw.combat.prog.stats.shotsFired));
  const dbg = await A.evaluate((id) => { const f = window.__fw, e = f.combat.enemies.find((x) => x.foeId === id); const aim = f.combat.player.broadside.aim(f.ship, e.x, e.z); return { abstand: Math.round(Math.hypot(e.x - f.ship.x, e.z - f.ship.z)), aim, ziel: f.combat.target && f.combat.target.name, bereit: f.combat.player.broadside.ready(1) }; }, foe.id);
  console.log('Lage:', JSON.stringify(dbg));
  console.log('Fehler:', errors.length ? errors.slice(0, 6) : 'keine');
  await browser.close();
}
main();
