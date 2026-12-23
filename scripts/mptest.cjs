// Mehrspieler-Test: drei Spieler gegen den lokalen Server (npm run server muss laufen).
// Prüft: sehen sich alle, Chat, PvP-Treffer vom Server, Neulingsschutz, Versenken mit Kopfgeld, Verlassen.
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:2567/';

async function main() {
  // jeder Spieler bekommt einen eigenen Browser: sonst teilen sich alle Fenster einen Grafikprozess und das dritte lädt minutenlang
  const browsers = [];
  const errors = [];
  const open = async (name, q) => {
    const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); browsers.push(browser);
    const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
    page.on('pageerror', (e) => errors.push(name + ': ' + e.message));
    await page.goto(BASE + '?shot=1&quality=1&paused=1&hour=14&mp=1&name=' + name + '&' + q);
    await page.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });
    return page;
  };
  // A und B: Stufe 4 (Demo), nebeneinander auf offener See; C: Neuling
  const A = await open('Anna', 'demo=1&ship=fregatte&x=60&z=0&heading=0');
  const B = await open('Bruno', 'demo=1&ship=kutter&x=80&z=0&heading=0');
  const C = await open('Cleo', 'fresh=1&x=60&z=-30&heading=0');
  const count = (p) => p.evaluate(() => window.__fw.net.remotes.size);
  for (let i = 0; i < 30; i++) {
    const n = await Promise.all([A, B, C].map(count));
    if (n.every((k) => k === 2)) break;
    await A.waitForTimeout(1000);
  }
  console.log('sehen andere:', (await Promise.all([A, B, C].map(count))).join(', '), '(erwartet 2, 2, 2)');

  // ruhigen Platz fern aller Gegner suchen (seit Meilenstein 3b greifen die gemeinsamen Gegner wirklich an)
  await A.waitForTimeout(1500);
  const spot = await A.evaluate(() => {
    const f = window.__fw, foes = f.combat.enemies;
    let best = null, bd = 0;
    for (let x = -260; x <= 260; x += 10) for (let z = -260; z <= 260; z += 10) {
      if (f.combat.safe(x, z) || f.combat.hm.heightAt(x, z) > -6 || f.combat.hm.heightAt(x + 20, z) > -6 || f.combat.hm.heightAt(x, z - 30) > -6) continue;
      const d = Math.min(...foes.map((e) => Math.min(Math.hypot(e.x - x, e.z - z), Math.hypot(e.spawnX - x, e.spawnZ - z))));
      if (d > bd) { bd = d; best = [x, z]; }
    }
    return { at: best, abstand: Math.round(bd) };
  });
  console.log('ruhiger Platz:', JSON.stringify(spot));
  const go = (p, dx, dz) => p.evaluate(([x, z]) => { const f = window.__fw; f.ship.x = x; f.ship.z = z; f.ship.heading = 0; f.ship.speed = 0; f.ship.target = null; f.ship.hp = f.ship.maxHp; f.step(0.1); }, [spot.at[0] + dx, spot.at[1] + dz]);
  await go(A, 0, 0); await go(B, 20, 0); await go(C, 0, -30);
  // Teleport im Test: der Server fährt der neuen Position mit begrenztem Tempo nach – ein paar Meldungen abwarten
  for (let k = 0; k < 6; k++) {
    await Promise.all([A, B, C].map((p) => p.evaluate(() => { const f = window.__fw; f.net.flush({ x: f.ship.x, z: f.ship.z, h: f.ship.heading, s: 0, hp: f.ship.hp, mhp: f.ship.maxHp, alive: f.ship.alive }); })));
    await A.waitForTimeout(1000);
  }

  // Chat
  await A.evaluate(() => window.__fw.net.send({ t: 'chat', text: 'Ahoi <b>zusammen</b>!' }));
  await B.waitForTimeout(1500);
  console.log('Chat bei Bruno:', await B.evaluate(() => document.querySelector('.chat-log').textContent.includes('Ahoi <b>zusammen</b>!')));

  // Warten, bis die Positionen der anderen interpoliert ankommen
  await A.waitForTimeout(2000);
  const hpB0 = await B.evaluate(() => Math.round(window.__fw.ship.hp));
  // Anna visiert Bruno an; Bruno liegt seitlich (Backbord) – die Kanonen feuern automatisch
  const fired = await A.evaluate(() => {
    const f = window.__fw, u = f.combat.extraTargets().find((x) => x.name === 'Bruno');
    if (!u) return 'Bruno nicht gefunden';
    f.combat.lock(u);
    f.step(0.2);
    const aim = f.combat.player.broadside.aim(f.ship, u.x, u.z);
    return 'Ziel ' + u.name + ' auf ' + Math.round(Math.hypot(u.x - f.ship.x, u.z - f.ship.z)) + ' m, im Winkel ' + aim.inArc + ', in Reichweite ' + aim.inRange + ', Schüsse ' + f.combat.prog.stats.shotsFired;
  });
  console.log('Anna feuert:', fired);
  await B.waitForTimeout(3500);
  await B.evaluate(() => window.__fw.step(0.1));
  const hpB1 = await B.evaluate(() => Math.round(window.__fw.ship.hp));
  console.log('Brunos Rumpf:', hpB0, '->', hpB1, hpB1 < hpB0 ? '(getroffen)' : '(kein Treffer)');

  // Neulingsschutz: Anna visiert Cleo an -> kein Schuss
  const deny = await A.evaluate(() => { const f = window.__fw, u = f.combat.extraTargets().find((x) => x.name === 'Cleo'); return u ? f.combat.netBlock(u) : 'Cleo fehlt'; });
  console.log('Cleo geschützt:', deny);

  // Versenken mit Kopfgeld: Bruno fast versenkt, Anna lädt nach und feuert erneut
  const gold0 = await A.evaluate(() => window.__fw.combat.prog.gold);
  await B.evaluate(() => { window.__fw.ship.hp = 5; window.__fw.step(0.2); });
  await A.evaluate(() => { const f = window.__fw; f.step(3.5); });
  for (let i = 0; i < 12; i++) {
    await B.waitForTimeout(800);
    await B.evaluate(() => window.__fw.step(0.1));
    if (!(await B.evaluate(() => window.__fw.ship.alive))) break;
    await A.evaluate(() => window.__fw.step(0.1));
  }
  await A.waitForTimeout(2500);
  await A.evaluate(() => window.__fw.step(0.1));
  const r = await A.evaluate(() => ({ gold: window.__fw.combat.prog.gold, log: document.querySelector('.chat-log').textContent }));
  console.log('Bruno gesunken:', !(await B.evaluate(() => window.__fw.ship.alive)), '· Annas Gold:', gold0, '->', r.gold, '· Meldung:', /versenkt/.test(r.log));
  await A.screenshot({ path: 'shots/mp_a.png' });

  // Verlassen
  await C.close();
  await A.waitForTimeout(2000);
  console.log('nach Cleos Abschied sieht Anna:', await count(A), '(erwartet 1)');
  console.log('Fehler:', errors.length ? errors.slice(0, 6) : 'keine');
  await Promise.all(browsers.map((b) => b.close()));
}
main();
