// Mehrspieler-Test: Tiefenkalmar (Server-Event) und Mörser. Vorher: FW_EVENT=kalmar npm run server
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:2567/';
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const open = async (name, q) => {
    const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
    page.on('pageerror', (e) => errors.push(name + ': ' + e.message));
    await page.goto(BASE + '?shot=1&mp=1&zone=bucht&name=' + name + '&' + q);
    await page.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });
    return page;
  };
  const kr = (pg) => pg.evaluate(() => { const k = window.__fw.combat.enemies.find((e) => e.puppet && e.kind === 'kraken'); return k ? { id: k.foeId, x: Math.round(k.x), z: Math.round(k.z), hp: Math.round(k.hp), name: k.name, alive: k.alive } : null; });
  let A = await open('Anna', 'demo=1&ship=fregatte&x=0&z=0');
  let k = null;
  for (let i = 0; i < 30 && !k; i++) { k = await kr(A); if (!k) await A.waitForTimeout(1000); }
  console.log('Kalmar (Server):', JSON.stringify(k));
  if (!k) { console.log('Fehler: kein Kalmar'); await browser.close(); return; }
  await A.close();
  A = await open('Anna', `demo=1&ship=fregatte&x=${k.x - 45}&z=${k.z}`);
  const B = await open('Bruno', `demo=1&ship=schoner&x=${k.x - 45}&z=${k.z + 12}`);
  for (let i = 0; i < 20; i++) { const a = await kr(A), b = await kr(B); if (a && b) break; await A.waitForTimeout(500); }
  const before = await kr(B);
  const thrown = await A.evaluate(() => {
    const c = window.__fw.combat, k = c.enemies.find((e) => e.puppet && e.kind === 'kraken');
    c.lock(k); const n0 = c.prog.bombs.splitter; c.throwBomb();
    return { bombs: `${n0} -> ${c.prog.bombs.splitter}`, dist: Math.round(Math.hypot(k.x - c.player.x, k.z - c.player.z)), level: c.prog.level };
  });
  console.log('Wurf:', JSON.stringify(thrown));
  await A.waitForTimeout(4500);
  const after = await kr(B), afterA = await kr(A);
  console.log('Kalmar-Rumpf bei Bruno:', before.hp, '->', after.hp, '· bei Anna:', afterA.hp);
  // greift der Kalmar an?
  const hpA0 = await A.evaluate(() => Math.round(window.__fw.combat.player.hp));
  await A.waitForTimeout(8000);
  const hpA1 = await A.evaluate(() => Math.round(window.__fw.combat.player.hp));
  console.log('Anna-Rumpf neben dem Kalmar:', hpA0, '->', hpA1);
  console.log('Fehler:', errors.length ? errors.join(' | ') : 'keine');
  await browser.close();
})();
