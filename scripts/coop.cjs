// Koop-Test (Meilenstein 3b): zwei Spieler jagen gemeinsam einen Gegner der Server-Welt.
// Prüft: gleicher Gegner an gleicher Stelle, Treffer beider Spieler, Beute für beide, Uhr synchron. Vorher: npm run server
// Hochstufen-Meere: ZONE=mahlstrom KIND=raider DEMO='end&lvl=32'
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:2567/';
const ZONE = process.env.ZONE || 'bucht', KIND = process.env.KIND || 'jelly';

async function main() {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const open = async (name, q) => {
    const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
    page.on('pageerror', (e) => errors.push(name + ': ' + e.message));
    await page.goto(BASE + '?shot=1&mp=1&zone=' + ZONE + '&name=' + name + '&' + q);
    await page.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });
    return page;
  };
  const A = await open('Anna', 'demo=' + (process.env.DEMO || '1') + (process.env.DEMO ? '' : '&ship=' + (process.env.SHIP_A || 'fregatte')) + '&x=0&z=0');
  const B = await open('Bruno', 'demo=' + (process.env.DEMO || '1') + (process.env.DEMO ? '' : '&ship=schoner') + '&x=10&z=0');
  // warten, bis beide die Server-Gegner haben
  for (let i = 0; i < 40; i++) {
    const n = await Promise.all([A, B].map((p) => p.evaluate(() => window.__fw.combat.enemies.filter((e) => e.puppet).length)));
    if (n[0] > 5 && n[1] > 5) break;
    await A.waitForTimeout(1000);
  }
  // eine Qualle auswählen; Anna links, Bruno rechts davon (beide mit der Breitseite zur Qualle)
  const foeId = await A.evaluate((kind) => {
    const f = window.__fw, j = f.combat.enemies.find((e) => e.puppet && e.kind === kind && e.alive && !e.elite);
    return j ? j.foeId : 0;
  }, KIND);
  console.log(ZONE, KIND, '#' + foeId);
  const place = (page, dx) => page.evaluate(([id, dx]) => {
    const f = window.__fw, e = f.combat.enemies.find((x) => x.foeId === id);
    f.ship.x = e.x + dx; f.ship.z = e.z; f.ship.heading = 0; f.ship.speed = 0; f.ship.target = null;
    f.combat.lock(e);
    return { x: Math.round(e.x), z: Math.round(e.z) };
  }, [foeId, dx]);
  await place(A, -22); await place(B, 22);
  // gleichzeitig nachsehen, wo die Qualle bei beiden ist
  const where = (page) => page.evaluate((id) => { const e = window.__fw.combat.enemies.find((x) => x.foeId === id); return [Math.round(e.x), Math.round(e.z)]; }, foeId);
  const [wa, wb] = await Promise.all([where(A), where(B)]);
  console.log('Qualle bei Anna', JSON.stringify(wa), '· bei Bruno', JSON.stringify(wb), '· Abstand', Math.round(Math.hypot(wa[0] - wb[0], wa[1] - wb[1])), 'm');
  const hp = (page) => page.evaluate((id) => { const e = window.__fw.combat.enemies.find((x) => x.foeId === id); return e ? Math.round(e.hp) + (e.alive ? '' : ' (versenkt)') : 'weg'; }, foeId);
  const hp0 = await hp(A);
  for (let round = 0; round < 10; round++) {
    // beide nachjustieren (die Qualle treibt) und feuern
    await place(A, -22); await place(B, 22);
    await Promise.all([A, B].map((p) => p.evaluate(() => window.__fw.step(0.2))));
    await A.waitForTimeout(3200);
    const [ha, hb] = [await hp(A), await hp(B)];
    console.log('Runde', round + 1, '– Qualle bei Anna:', ha, '· bei Bruno:', hb);
    if (String(ha).includes('versenkt') || ha === 'weg') break;
  }
  await A.waitForTimeout(1500);
  const res = await Promise.all([A, B].map((p) => p.evaluate(() => {
    const f = window.__fw, c = f.combat;
    return { zone: f.zone, kills: c.prog.kills, beute: c.loot.count, rumpf: Math.round(f.ship.hp) + '/' + Math.round(f.ship.maxHp), uhr: +f.dayNight.hour.toFixed(2) };
  })));
  console.log('Start-Rumpf der Qualle:', hp0);
  console.log('Anna:', JSON.stringify(res[0]));
  console.log('Bruno:', JSON.stringify(res[1]));
  await A.screenshot({ path: 'shots/coop_a.png' });
  console.log('Fehler:', errors.length ? errors.slice(0, 6) : 'keine');
  await browser.close();
}
main();
