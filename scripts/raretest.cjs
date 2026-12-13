// Test für Sammeln & Events: Mörser, Tiefenkalmar, schillernde Wesen, Legenden. Aufruf: node scripts/raretest.cjs (Vite auf :5173)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await p.goto('http://localhost:5173/?shot=1&hour=12&paused=1&ui=0&demo=collector&zone=bucht&quality=1');
  await p.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });
  const r = await p.evaluate(async () => {
    const fw = window.__fw, c = fw.combat, out = {};
    c.krakenTick = () => {};
    const step = (sec, drive) => {
      for (let i = 0; i < sec * 30; i++) {
        const dt = 1 / 30; fw.__t = (fw.__t || 0) + dt;
        fw.ship.manual = drive || { throttle: 0, turn: 0 };
        fw.ship.update(dt, fw.__t, c.hm, 0, { emit() {} }, { emit() {} });
        c.update(dt, fw.__t, 0, 0);
      }
    };
    const tp = (x, z) => { fw.ship.x = x; fw.ship.z = z; fw.ship.group.position.set(x, 0, z); c.player.x = x; c.player.z = z; };
    // weit draussen, tiefes Wasser
    const spot = c.krakenSpot || { x: 520, z: 480 };
    tp(spot.x - 40, spot.z);
    step(0.2);
    // --- Tiefenkalmar
    const k = c.spawnKraken(spot.x, spot.z);
    out.kraken = k && { name: k.name, hp: k.hp, lvl: k.level, dist: Math.round(Math.hypot(k.x - c.player.x, k.z - c.player.z)) };
    c.lock(k);
    // --- Mörser auf den Kalmar
    c.prog.quests.push({ id: 9999, kind: 'bomb', need: 3, have: 0, title: 't', short: 't', text: 't', reward: { gold: 1, xp: 1 }, seal: '#000' });
    const b0 = c.prog.bombs.splitter, hp0 = k.hp;
    c.throwBomb();
    step(3.5);
    out.bomb = { bombsBefore: b0, bombsAfter: c.prog.bombs.splitter, hpBefore: hp0, hpAfter: Math.round(k.hp), cd: +c.bombCdT.toFixed(1) };
    // Thermit
    c.selectBomb('thermit'); step(6);
    const hp1 = k.hp; c.throwBomb(); step(5);
    out.bombQuest = c.prog.quests.find((q) => q.id === 9999).have;
    out.thermit = { hpBefore: Math.round(hp1), hpAfter: Math.round(k.hp), burning: +k.burning.toFixed(1) };
    // Kalmar-Angriff: 20 s daneben stehen
    const php = c.player.hp; step(20);
    out.krakenAttack = { playerHp: `${Math.round(php)} -> ${Math.round(c.player.hp)}`, alive: c.player.alive };
    c.player.hp = c.player.maxHp;
    // Kalmar besiegen und Beute einsammeln
    const ink0 = c.prog.collected.kalmartinte || 0, kills0 = c.prog.kills.kraken;
    c.damage(k, 1e7, 'ball', c.player, k.x, 2, k.z);
    step(0.5); tp(k.x, k.z); step(2);
    out.krakenKill = { alive: k.alive, kills: `${kills0} -> ${c.prog.kills.kraken}`, ink: `${ink0} -> ${c.prog.collected.kalmartinte}` };
    // --- schillernde Qualle
    const near = (kind) => c.enemies.filter((e) => e.alive && !e.boss && !e.ghost && e.kind === kind).sort((a, b2) => Math.hypot(a.x - c.player.x, a.z - c.player.z) - Math.hypot(b2.x - c.player.x, b2.z - c.player.z))[0];
    const j = near('jelly');
    j.setRank('shiny');
    out.shiny = { name: j.name, hp: j.maxHp, rank: j.rank };
    const sk0 = c.prog.collected.schillerkern || 0;
    c.damage(j, 1e7, 'ball', c.player, j.x, 1, j.z); step(0.5); tp(j.x, j.z); step(2);
    out.shinyKill = `${sk0} -> ${c.prog.collected.schillerkern}`;
    // --- Legende
    const j2 = near('jelly');
    j2.setRank('legend');
    out.legend = { name: j2.name, hp: j2.maxHp, lvl: j2.level, rank: j2.rank };
    const lh0 = c.prog.collected.perlmuttherz || 0;
    c.damage(j2, 1e7, 'ball', c.player, j2.x, 1, j2.z); step(0.5); tp(j2.x, j2.z); step(2);
    out.legendKill = `${lh0} -> ${c.prog.collected.perlmuttherz}`;
    // --- Events
    out.mods = c.mods;
    return out;
  });
  for (const [k, v] of Object.entries(r)) console.log(k, JSON.stringify(v));
  console.log('Fehler:', errs.length ? errs.join(' | ') : 'keine');
  await b.close();
})();
