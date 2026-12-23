// Nahaufnahmen der Gegner im Spiel, als Vorlage für Concept Art und zum Vergleichen nach Umbauten.
// Aufruf: node scripts/monster.cjs jelly serpent …  (ohne Angabe alle; Vite muss auf :5173 laufen) → shots/monster_<art>.png
const { chromium } = require('playwright');
const fs = require('fs');
const ALLE = { jelly: ['bucht', 13, 34], serpent: ['bucht', 21, 40], raider: ['bucht', 27, 26], crab: ['rost', 17, 40], worm: ['schwefel', 21, 40], ray: ['mahlstrom', 21, 44], drake: ['schwefel', 27, 34], kraken: ['bucht', 37, 34] };
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 960, height: 720 }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => console.log('[pageerror]', e.message));
  for (const art of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(ALLE)) {
    const [zone, abstand, winkel] = ALLE[art];
    await p.goto(`http://localhost:5173/?shot=1&paused=1&ui=0&hour=11&zone=${zone}&demo=end&lvl=42`);
    await p.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 90000 });
    await p.evaluate(fs.readFileSync(__dirname + '/trailer/stage.js', 'utf8'));
    const da = await p.evaluate(([art, dist, pitch]) => {
      const S = window.__stage, c = window.__fw.combat; S.init();
      const [x, z] = S.sea(40);
      const e = art === 'kraken' ? c.spawnKraken(x, z) : S.find(art);
      if (!e) return null;
      S.place(x + 160, z, 0, 0); S.clear([e]); S.put(e, x, z, 0.75);
      e.steer = () => { e.heading = 0.75; e.vx = 2; e.vz = 2; }; // schwimmt auf der Stelle
      S.cam = { on: e, dist, pitch, yaw: 0, shift: 0, look: 0.8 };
      return e.name;
    }, [art, abstand, winkel]);
    await p.waitForTimeout(6000);
    await p.screenshot({ path: `shots/monster_${art}.png` });
    console.log(art, da);
  }
  await b.close();
})();
