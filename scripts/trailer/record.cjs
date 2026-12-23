// Nimmt die Einstellungen der Clips Bild für Bild auf (ohne Grafikkarte möglich, dafür langsam).
// Aufruf: npm run build && node scripts/trailer/record.cjs <Ordner> [--preview] [--jobs 3] [--only clip/shot,clip]
// Danach: node scripts/trailer/cut.cjs <Ordner>
const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path');
const { CLIPS, BEAT } = require('./clips.cjs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const OUT = process.argv[2], PREVIEW = process.argv.includes('--preview'), JOBS = Number(arg('jobs', 3)), ONLY = arg('only', '').split(',').filter(Boolean);
const FPS = 30, EVERY = PREVIEW ? 3 : 1, [W, H] = PREVIEW ? [360, 640] : [1080, 1920];
const PAGE = 'file://' + path.resolve('dist/index.html');
const js = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');

const jobs = [];
for (const c of CLIPS) {
  let beat = 0;
  for (const s of c.shots) {
    const f0 = Math.round(beat * BEAT * FPS), f1 = Math.round((beat + s.beats) * BEAT * FPS); beat += s.beats;
    if (!ONLY.length || ONLY.includes(c.id) || ONLY.includes(`${c.id}/${s.id}`)) jobs.push({ c, s, n: f1 - f0 });
  }
}
async function shot({ c, s, n }) {
  const dir = path.join(OUT, c.id, s.id); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const p = await b.newPage({ viewport: { width: W, height: H } }), errs = [];
    p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 120)); });
    await p.addInitScript(js('clock.js')); await p.addInitScript(js('stage.js'));
    await p.goto(`${PAGE}?shot=1&quality=2&ui=0&seed=${s.seed ?? 7}&${s.q}`);
    await p.waitForFunction(() => window.__fw?.ready, null, { timeout: 90000 });
    await p.evaluate(() => Promise.all(['700 40px "Barlow Condensed"', '800 40px "Barlow Condensed"'].map((f) => document.fonts.load(f))));
    await p.evaluate(async ({ run, pre }) => {
      await window.__clock.start();
      const S = window.__stage; S.init(); S.t = -pre; window.__each = new Function('return ' + run)()(window.__fw, S) ?? (() => {});
      const n = Math.round(pre * 30); for (let i = 0; i < n; i++) { S.t = (i - n) / 30; window.__each(S.t); window.__clock.skip(1000 / 30); if (window.__fw.dayNight) window.__fw.dayNight.flash = 0; }
    }, { run: s.run.toString(), pre: s.pre ?? 1.5 });
    const t0 = Date.now(); let k = 0;
    for (let i = 0; i < n; i++) {
      const draw = i % EVERY === 0;
      const d = await p.evaluate(({ i, draw, q }) => { const S = window.__stage; S.t = i / 30; window.__each(S.t); if (!draw) { window.__clock.skip(1000 / 30); return null; } window.__clock.tick(1000 / 30); return S.shoot(q); }, { i, draw, q: PREVIEW ? 0.85 : 0.96 });
      if (d) fs.writeFileSync(path.join(dir, String(k++).padStart(4, '0') + '.jpg'), Buffer.from(d.split(',')[1], 'base64'));
    }
    fs.writeFileSync(path.join(dir, 'sfx.json'), JSON.stringify(await p.evaluate(() => window.__stage.sfx.filter((x) => x[0] >= 0))));
    console.log(`${c.id}/${s.id}: ${k} Bilder, ${((Date.now() - t0) / 1000).toFixed(0)} s`, errs.length ? 'FEHLER ' + errs.slice(0, 2).join(' | ') : '');
  } catch (e) { console.log(`${c.id}/${s.id}: ABBRUCH ${e.message.slice(0, 300)}`); process.exitCode = 1; } finally { await b.close(); }
}
(async () => {
  jobs.sort((a, b) => b.n - a.n);
  console.log(`${jobs.length} Einstellungen, ${jobs.reduce((a, j) => a + Math.ceil(j.n / EVERY), 0)} Bilder in ${W}x${H}`);
  await Promise.all(Array.from({ length: Math.min(JOBS, jobs.length) }, async () => { while (jobs.length) await shot(jobs.shift()); }));
})();
