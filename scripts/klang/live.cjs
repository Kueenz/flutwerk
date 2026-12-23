// Prüft den Ton im laufenden Spiel: lädt die Datei, spielt Musik, kommen die Effekte an, wie viel Rechenzeit braucht er?
// Aufruf: node scripts/klang/live.cjs [URL]
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] }), p = await b.newPage({ viewport: { width: 480, height: 300 } }), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  const url = process.argv[2] ?? 'http://localhost:5173/', mp3 = p.waitForResponse((r) => r.url().includes('klang.mp3'), { timeout: 60000 });
  await p.goto(url + '?fresh=1&quality=1'); const r = await mp3; console.log('Tondatei', r.status(), r.headers()['content-type'], r.headers()['cache-control'], ((await r.body()).length / 1024).toFixed(0) + ' KB');
  await p.waitForFunction(() => window.__fw?.ready, null, { timeout: 90000 }); await p.mouse.click(240, 150);
  await p.waitForFunction(() => window.__fw.sound.klang?.bereit, null, { timeout: 30000 });
  const o = await p.evaluate(async () => {
    const s = window.__fw.sound, c = s.ctx, warte = (ms) => new Promise((f) => setTimeout(f, ms)), an = c.createAnalyser(), d = new Float32Array(2048); an.fftSize = 2048; s.master.connect(an);
    const pegel = async (ms) => { let m = 0; for (const e = performance.now() + ms; performance.now() < e;) { an.getFloatTimeDomainData(d); for (const x of d) m = Math.max(m, Math.abs(x)); await warte(20); } return +(20 * Math.log10(m + 1e-9)).toFixed(1); };
    let quellen = 0; const alt = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { quellen++; return alt.apply(this, a); };
    const ruhe = await pegel(9000), nMusik = quellen; quellen = 0; const kan = {};
    for (const n of ['cannon', 'hit', 'thud', 'splash', 'boom', 'kill', 'loot', 'level', 'thunder', 'harpoon', 'bite', 'spit', 'zap', 'flame', 'shield', 'crit', 'sink', 'repair', 'craft', 'ghost', 'horn', 'tab', 'coin', 'open', 'close', 'deny', 'elite', 'wanted', 'revenge']) { const q = quellen; s.sfx(n, 1); if (quellen === q) kan[n] = 'STUMM'; await warte(120); }
    const voll = await pegel(1500); for (let i = 0; i < 4; i++) s.chime(i);
    return { ruhe, nMusik, voll, stumm: kan, lied: s.music.zuletzt, zustand: c.state, takt: s.music.leiter().join(' ') };
  });
  console.log(JSON.stringify(o)); console.log('Fehler:', errs.length ? errs.slice(0, 5) : 'keine'); await b.close(); process.exit(errs.length || Object.keys(o.stumm).length ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
