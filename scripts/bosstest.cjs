// Test: Boss-Balken und Crew-Sprüche nennen in jedem Seegebiet den richtigen Namen, der Kalmar holt aus, schlägt und versinkt.
// Aufruf: node scripts/bosstest.cjs [zone …]  (Vite auf :5173)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 480, height: 320 } }), err = []; let bad = 0;
  p.on('pageerror', (e) => err.push(e.message));
  const ok = (c, t) => { if (!c) bad++; console.log(c ? '✓' : '✗', t); };
  for (const z of process.argv.slice(2).length ? process.argv.slice(2) : ['bucht', 'rost', 'eis']) {
    await p.goto(`http://localhost:5173/?shot=1&paused=1&hour=12&demo=guild&lvl=20&zone=${z}&quality=niedrig`);
    await p.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 60000 });
    const r = await p.evaluate(async (z) => {
      const fw = window.__fw, c = fw.combat, s = fw.ship, out = {}; c.krakenTick = () => {}; Math.random = ((x) => () => (x = (x * 16807) % 2147483647) / 2147483647)(5);
      const txt = (id) => document.getElementById(id).textContent, near = (e) => { s.x = e.x - 18; s.z = e.z; s.group.position.set(s.x, 0, s.z); c.player.x = s.x; c.player.z = s.z; e.aggro = true; c.lock(e); };
      const until = async (f) => { for (let i = 0; i < 80 && !f(); i++) await new Promise((q) => setTimeout(q, 100)); return f(); };
      const said = (n) => { const seen = new Set(); fw.barks.last.clear(); for (let i = 0; i < 60; i++) { fw.barks.last.clear(); fw.barks.busyUntil = 0; fw.barks.say('boss', 1, n); seen.add(fw.barks.el.querySelector('.bark-t span').textContent); } return [...seen]; };
      const B = c.enemies.find((e) => e.boss);
      if (B) { near(B); await until(() => !document.getElementById('bossBar').hidden && txt('bossName') === B.name); out.boss = [B.name, B.level, txt('bossName'), txt('bossLv')]; out.spruch = said(B.name); B.aggro = false; }
      if (z !== 'bucht') return out;
      const K = c.spawnKraken(B.x + 160, B.z + 60); B.x += 900; near(K);
      await until(() => txt('bossName') === K.name); out.kalmar = [K.name, K.level, txt('bossName'), txt('bossLv')]; out.kspruch = said(K.name);
      out.schild = [...document.querySelectorAll('.plate-kraken')].every((x) => x.hidden);
      // Ausholen und Schlag, erst eigene Steuerung, dann wie vom Server gesteuert (nur die Warnung kommt von aussen)
      const ctx = { player: c.player, hm: c.hm, t: 0, night: 0, lamps: 0, safe: () => false, spray: { n: 0, emit() { this.n++; } }, bite: () => { out.biss = (out.biss || 0) + 1; }, spit() {} };
      const run = (sec, f) => { for (let i = 0; i < sec * 60; i++) { ctx.t += 1 / 60; f && f(i / 60); K.x = c.player.x + 15; K.z = c.player.z; K.update(1 / 60, ctx); if (!K.alive) continue; const P = K.m.arms[0][8]; P.updateWorldMatrix(true, false); const y = P.matrixWorld.elements[13]; out.hoch = Math.max(out.hoch ?? 0, y); if (K.slamT > 0.2 && K.slamT < 0.5) out.tief = Math.min(out.tief ?? 99, y); if (![...P.matrixWorld.elements].every(Number.isFinite)) out.nan = true; } };
      K.steer = () => {}; run(12); out.eigen = { biss: out.biss, gischt: ctx.spray.n };
      K.puppet = true; ctx.spray.n = 0; out.biss = 0; run(4, (t) => { K.warn = t > 1 && t < 2 ? 1 : 0; }); out.netz = { biss: out.biss, gischt: ctx.spray.n };
      K.kill(); run(5.6); const box = K.m.root; box.updateWorldMatrix(true, true); out.tot = { sichtbar: K.object3d.visible, spitze: +(K.object3d.position.y + 21.5).toFixed(1) };
      return out;
    }, z);
    if (r.boss) ok(r.boss[0] === r.boss[2] && r.boss[3] === `Stufe ${r.boss[1]}`, `${z}: Balken zeigt ${r.boss[2]} ${r.boss[3]}`);
    if (r.boss) ok(z === 'bucht' ? r.spruch.length > 0 : r.spruch.every((t) => t.includes(r.boss[0])), `${z}: Sprüche ${JSON.stringify(r.spruch)}`);
    if (r.kalmar) {
      ok(r.kalmar[2] === 'Tiefenkalmar' && r.kalmar[3] === `Stufe ${r.kalmar[1]}`, `Kalmar: Balken zeigt ${r.kalmar[2]} ${r.kalmar[3]}`);
      ok(r.kspruch.every((t) => !/Rostzahn/.test(t)), `Kalmar: Sprüche ${JSON.stringify(r.kspruch)}`);
      ok(r.schild, 'Kalmar: kein doppeltes Namensschild im Gesicht');
      ok(r.hoch > 8 && r.tief < 3 && !r.nan, `Kalmar: Armspitze hebt sich auf ${r.hoch.toFixed(1)} m und schlägt auf ${r.tief.toFixed(1)} m`);
      ok(r.eigen.biss >= 1 && r.eigen.gischt >= 56, `Schlag allein: ${r.eigen.biss} Treffer, Gischt ${r.eigen.gischt}`);
      ok(r.netz.biss === 0 && r.netz.gischt === 56, `Schlag online: kein doppelter Schaden, Gischt ${r.netz.gischt}`);
      ok(!r.tot.sichtbar && r.tot.spitze < 0.5, `Untergang: ganz unter Wasser (Spitze ${r.tot.spitze} m), dann weg`);
    }
  }
  console.log('Fehler:', err.length ? err : 'keine', '| nicht bestanden:', bad); await b.close(); process.exit(bad || err.length ? 1 : 0);
})();
