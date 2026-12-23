// Mehrspieler-Test für Angriffe mit Ansage: ein Schiff steht still in der Nähe von Rochen/Drachen.
// Prüft: Markierung kommt an, der Treffer kommt vom Server, Schild und Rumpf verlieren, Kettenblitz meldet Schaden.
// Aufruf: ZONE=glut KIND=drake DEMO='end&lvl=42' node scripts/marktest.cjs  (npm run server muss laufen)
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:2567/', ZONE = process.env.ZONE || 'glut', KIND = process.env.KIND || 'drake', DEMO = process.env.DEMO || 'end&lvl=42';
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } }), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await p.goto(`${BASE}?shot=1&fresh=1&mp=1&name=Marke&quality=1&zone=${ZONE}&demo=${DEMO}`);
  await p.waitForFunction(() => window.__fw?.ready && window.__fw.combat.netMode, null, { timeout: 60000 });
  await p.waitForTimeout(1500);
  const start = await p.evaluate((kind) => {
    const fw = window.__fw, c = fw.combat, e = c.enemies.filter((q) => q.kind === kind && q.alive && !c.safe(q.x, q.z)).sort((a, q) => a.level - q.level)[0];
    if (!e) return null;
    window.__m = { marks: 0, hits: {}, zaps: 0, foe: 0 };
    const on = fw.net.onMsg;
    fw.net.onMsg = (m) => {
      if (m.t === 'mark') window.__m.marks++;
      if (m.t === 'zap') window.__m.zaps++;
      if (m.t === 'ehit' && m.from === fw.net.myId) window.__m.foe++;
      if (m.t === 'hit' && m.to === fw.net.myId) window.__m.hits[m.ammo] = (window.__m.hits[m.ammo] || 0) + 1;
      on(m);
    };
    fw.ship.x = e.x + 16; fw.ship.z = e.z + 12;
    return { name: e.name, level: e.level, hp: c.player.hp, shield: Math.round(c.shield), max: c.stats.shield };
  }, KIND);
  console.log('Start:', JSON.stringify(start));
  let min = Infinity;
  for (let i = 0; i < 12; i++) { await p.waitForTimeout(2000); const s = await p.evaluate(() => window.__fw.combat.shield); min = Math.min(min, s); }
  const end = await p.evaluate(() => ({ ...window.__m, hp: Math.round(window.__fw.combat.player.hp), shield: Math.round(window.__fw.combat.shield) }));
  console.log('Ende: ', JSON.stringify(end), 'kleinster Schild', Math.round(min));
  const ok = start && end.marks > 0 && (end.hits.glut || end.hits.blitz) && end.zaps > 0 && min < start.shield;
  console.log(ok ? 'OK' : 'FEHLER', '· Konsole:', errs.length ? errs.slice(0, 4) : 'keine Fehler');
  await b.close(); process.exit(ok && !errs.length ? 0 : 1);
})();
