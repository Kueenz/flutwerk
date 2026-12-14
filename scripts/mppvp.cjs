// Mehrspieler-Test PvP: Versenken, Kopfgeld, Ruhm, Wrackgut bergen, Serie → gesucht, Rache.
// Vorher: npm run build && FW_EVENT=goldflotte npx tsx server/index.ts
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:2567/';
const OUT = process.env.OUT || '.';
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const open = async (name, q) => {
    const page = await browser.newPage({ viewport: { width: 560, height: 360 } });
    page.on('pageerror', (e) => errors.push(name + ': ' + e.message));
    await page.goto(BASE + '?mp=1&zone=bucht&name=' + name + '&' + q);
    await page.waitForFunction(() => window.__fw && window.__fw.ready && window.__fw.net.online, null, { timeout: 120000 });
    return page;
  };
  // freies, tiefes Wasser suchen (ein Probe-Client rechnet mit derselben Karte)
  let A = await open('Anna', 'demo=1&x=0&z=0');
  const spot = await A.evaluate(() => {
    const hm = window.__fw.combat.hm;
    for (let r = 260; r < 600; r += 20) for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2, x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r);
      let ok = true;
      for (let dx = -40; dx <= 60 && ok; dx += 10) for (let dz = -40; dz <= 40 && ok; dz += 10) if (hm.heightAt(x + dx, z + dz) > -6) ok = false;
      if (ok) return { x, z };
    }
    return null;
  });
  console.log('Gefechtsort:', JSON.stringify(spot));
  await A.close();
  A = await open('Anna', `demo=1&x=${spot.x}&z=${spot.z}&heading=0`);
  const B = await open('Bruno', `demo=1&x=${spot.x + 22}&z=${spot.z}&heading=0`);
  const ids = { a: await A.evaluate(() => window.__fw.net.myId), b: await B.evaluate(() => window.__fw.net.myId) };
  const state = (pg) => pg.evaluate(() => {
    const f = window.__fw, p = f.prog;
    return { alive: f.ship.alive, gold: p.gold, pvp: { ...p.pvp }, res: { schwefel: p.res.schwefel, schrott: p.res.schrott, salz: p.res.salz }, glimmer: f.glimmer.count, crates: f.combat.loot.netCrates().length };
  });
  const respawnAt = async (pg, x, z) => {
    await pg.waitForFunction(() => !window.__fw.ship.alive, null, { timeout: 15000 });
    await pg.evaluate(([x, z]) => { const s = window.__fw.ship, o = s.onSunk; s.onSunk = () => { o(); s.respawn(x, z, 0); }; }, [x, z]);
    await pg.waitForFunction(() => window.__fw.ship.alive, null, { timeout: 180000 });
  };
  /** killer versenkt victim (victim mit wenig Rumpf, killer zielt) */
  const sink = async (K, V, label) => {
    const kills0 = await K.evaluate(() => window.__fw.prog.pvp.kills);
    await V.evaluate(() => { window.__fw.combat.player.hp = 30; });
    await K.waitForFunction(() => window.__fw.combat.extraTargets().length > 0, null, { timeout: 10000 });
    await K.evaluate(() => { const c = window.__fw.combat; c.lock(c.extraTargets()[0]); });
    await V.waitForFunction(() => !window.__fw.ship.alive, null, { timeout: 60000 });
    await K.waitForFunction((n) => window.__fw.prog.pvp.kills > n, kills0, { timeout: 15000 }).catch(() => {});
    await K.waitForTimeout(800);
    console.log(label, 'Sieger:', JSON.stringify(await state(K)));
    console.log(label, 'Opfer :', JSON.stringify(await state(V)));
  };
  const b0 = await state(B), a0 = await state(A);
  console.log('Start Anna:', JSON.stringify(a0));
  console.log('Start Bruno:', JSON.stringify(b0));
  await sink(A, B, '#1');
  // Wrackgut bergen: Anna fährt hin
  const crate = await A.evaluate(() => window.__fw.combat.loot.netCrates()[0] || null);
  console.log('Wrackgut bei:', JSON.stringify(crate));
  if (crate) {
    await A.evaluate(([x, z]) => { const s = window.__fw.ship; s.x = x - 3; s.z = z; s.speed = 0; window.__fw.combat.lock(null); }, [crate.x, crate.z]);
    await A.waitForFunction(() => window.__fw.prog.pvp.wrecks > 0, null, { timeout: 30000 }).catch(() => {});
    await A.waitForTimeout(500);
    console.log('nach Bergen Anna:', JSON.stringify(await state(A)), '· Kisten bei Bruno:', (await state(B)).crates);
    await A.evaluate(([x, z]) => { const s = window.__fw.ship; s.x = x; s.z = z; s.heading = 0; }, [spot.x, spot.z]);
  }
  await respawnAt(B, spot.x + 22, spot.z);
  await A.waitForTimeout(1500);
  await sink(A, B, '#2');
  await respawnAt(B, spot.x + 22, spot.z);
  await A.waitForTimeout(1500);
  await sink(A, B, '#3');
  const wanted = await B.evaluate((id) => ({ head: window.__fw.pvp?.wanted(id), plate: [...document.querySelectorAll('.plate.wanted')].length, banner: document.querySelector('.pvp-banner')?.textContent }), ids.a);
  console.log('Bruno sieht Anna gesucht:', JSON.stringify(wanted));
  await A.screenshot({ path: OUT + '/pvp-anna.png' });
  await respawnAt(B, spot.x + 22, spot.z);
  await A.waitForTimeout(2500);
  await B.screenshot({ path: OUT + '/pvp-bruno-wanted.png' });
  // Rache: Bruno versenkt die gesuchte Anna
  await A.evaluate(() => window.__fw.combat.lock(null));
  await sink(B, A, '#4 Rache');
  await B.waitForTimeout(400);
  await B.screenshot({ path: OUT + '/pvp-revenge.png' });
  await B.keyboard.press('p');
  await B.waitForTimeout(300);
  await B.screenshot({ path: OUT + '/pvp-board.png' });
  const g = await B.evaluate(() => { const e = window.__fw.combat.enemies.find((x) => x.galleon); return e ? { name: e.name, x: Math.round(e.x), z: Math.round(e.z), hp: Math.round(e.hp), alive: e.alive } : null; });
  console.log('Goldgaleone beim Client:', JSON.stringify(g));
  console.log('Fehler:', errors.length ? errors.join(' | ') : 'keine');
  await browser.close();
})();
