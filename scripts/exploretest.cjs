// Erkundungs-Test: Ort entdecken, durchsuchen, Flaschenpost, Rätsel (falsch, dann richtig), Schatz heben, Raster-Aufträge.
// Aufruf: node scripts/exploretest.cjs  (Vite muss auf :5173 laufen)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await p.goto(`http://localhost:5173/?shot=1&hour=12&paused=1&zone=${process.env.ZONE || 'bucht'}&level=${process.env.LEVEL || 8}`);
  await p.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });
  const r1 = await p.evaluate(() => {
    const fw = window.__fw, ex = fw.explore, prog = fw.prog;
    const poi = fw.pois.find((q) => q.kind === 'wrack');
    const s = { x: poi.x + 10, z: poi.z, speed: 0, alive: true };
    const gold0 = prog.gold;
    ex.update(0.6, 1, s);
    const found = prog.found.includes(poi.id);
    ex.update(0.1, 1, s);
    const act = ex.action && ex.action.kind;
    ex.interact();
    for (let i = 0; i < 45; i++) ex.update(0.1, 1 + i * 0.1, s);
    return { poi: poi.name, found, act, searched: !!prog.searched[poi.id], gold: prog.gold - gold0, again: document.querySelector('.act-prompt span').textContent };
  });
  console.log('search', JSON.stringify(r1));
  // Flaschenpost
  await p.evaluate(() => {
    const fw = window.__fw, ex = fw.explore;
    const s = { x: fw.ship.x, z: fw.ship.z, speed: 0, alive: true };
    fw.riddleDlg.close();
    ex.dropBottle(s.x, s.z);
    ex.update(0.1, 2, s);
  });
  await p.waitForTimeout(800);
  await p.screenshot({ path: 'shots/riddle.png' });
  const rd = await p.evaluate(() => { const r = window.__fw.prog.riddles.at(-1); return r && { cell: r.cell, col: r.col.text, row: r.row.text, x: r.x, z: r.z }; });
  console.log('riddle', JSON.stringify(rd));
  if (rd) {
    const wrongCol = rd.cell[0] === 'A' ? 'B' : 'A';
    await p.fill('.rd-form input', `${wrongCol}${rd.cell.slice(1)}`);
    await p.click('.rd-form button');
    await p.waitForTimeout(300);
    console.log('wrong:', await p.textContent('.rd-msg'));
    await p.screenshot({ path: 'shots/riddle_wrong.png' });
    await p.fill('.rd-form input', rd.cell);
    await p.click('.rd-form button');
    await p.waitForTimeout(300);
    console.log('right:', await p.textContent('.rd-msg'));
    await p.screenshot({ path: 'shots/riddle_right.png' });
    const t = await p.evaluate((rd) => {
      const fw = window.__fw, ex = fw.explore, prog = fw.prog;
      fw.riddleDlg.close();
      const g0 = prog.gold;
      ex.update(0.1, 3, { x: rd.x + 3, z: rd.z, speed: 0, alive: true });
      return { gold: prog.gold - g0, left: prog.riddles.length, treasures: prog.explore.treasures };
    }, rd);
    console.log('treasure', JSON.stringify(t));
  }
  // Raster-Aufträge würfeln
  const qs = await p.evaluate(async () => {
    const { makeQuest } = await import('/src/game/quests.ts');
    const prog = window.__fw.prog, out = {};
    for (let i = 0; i < 60; i++) { const q = makeQuest({ ...prog, quests: [], questN: 0 }); out[q.kind] = q.short; }
    return out;
  });
  console.log('quests', JSON.stringify(qs));
  await p.keyboard.press('m');
  await p.waitForTimeout(1200);
  await p.screenshot({ path: 'shots/seachart_explore.png' });
  console.log('Fehler:', errs.length ? errs.join('\n') : 'keine');
  await b.close();
})();
