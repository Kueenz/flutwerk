// Hörproben: rendert Musik und Effekte genau so, wie sie im Spiel klingen, und misst die Lautheit.
// Aufruf: node scripts/klang/hoeren.cjs <Ordner> [szene,…]   Szenen: tag, nacht, gefecht, boss, sammeln, kanonen, einschlaege, effekte
const { chromium } = require('playwright'), { execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
const { buehne, rendern } = require('./buehne.cjs');
const OUT = process.argv[2] ?? 'shots', ONLY = (process.argv[3] ?? '').split(',').filter(Boolean);
/** Musik laufen lassen wie im Spiel: alle 0,2 s Zustand melden, kurz voraus planen */
const lauf = (s, m, dur, { kampf = [], nacht = 0, stumm = 0, nur }) => { const log = []; let alt = ''; if (stumm) for (const g of [s.sea, s.wind]) g.disconnect(); if (nur) for (const [k, n] of Object.entries(m.kanal)) if (!nur.includes(k)) n.disconnect();
  const schritt = (t) => { for (const e = Math.min(dur, t + 1); t < e - 1e-6; t += 0.2) { const k = kampf.filter((x) => t >= x[0]).pop()?.[1] ?? 0; m.update(k, nacht, t); m.spiele(Math.min(dur, t + 0.35)); if (m.zuletzt !== alt) log.push([Math.round(t), alt = m.zuletzt]); } };
  schritt(0); for (let t = 1; t < dur; t++) s.ctx.suspend(t).then(() => { schritt(t); s.ctx.resume(); }); return log; };
const S = {
  ...Object.fromEntries(['lead', 'zwei', 'bass', 'gitarre,harfe', 'pad', 'leise', 'trommel', 'cello', 'gross'].flatMap((n) => [['spur-' + n, [44, lauf, { seed: 3, stumm: 1, nur: n.split(',') }]], ['gspur-' + n, [44, lauf, { seed: 3, stumm: 1, nur: n.split(','), kampf: [[0, 1]] }]], ['bspur-' + n, [44, lauf, { seed: 4, stumm: 1, nur: n.split(','), kampf: [[0, 2]] }]]])),
  nurmeer: [40, (s, m) => { m.setOn(false); }, {}],
  nurmusik: [60, lauf, { seed: 3, stumm: 1 }],
  tag: [240, lauf, { seed: 3 }], tag2: [240, lauf, { seed: 11 }], nacht: [200, lauf, { seed: 5, nacht: 1 }], gefecht: [80, lauf, { seed: 3, kampf: [[25, 1], [52, 0]] }], boss: [90, lauf, { seed: 4, kampf: [[12, 2], [70, 0]] }],
  sammeln: [26, (s, m, dur) => { for (let t = 0; t < dur; t += 0.2) { m.update(0, 0, t); m.spiele(Math.min(dur, t + 0.35)); for (const [a, n, d] of [[3, 1, 0], [6, 5, 0.42], [11, 14, 0.24], [18, 24, 0.07]]) for (let i = 0; i < n; i++) { const q = a + i * d; if (q >= t && q < t + 0.2) s.chime(0, q); } if (t >= 16 && t < 16.2) s.chime(1, 16); if (t >= 22 && t < 22.2) s.sfx('loot', 1, 22); if (t >= 23.6 && t < 23.8) s.chime(2, 23.6); } }, { seed: 3 }],
  kanonen: [24, (s, m, dur) => { m.setOn(false); s.gewicht = 0.15; const E = [[0.5, 'cannon', 1], [3.2, 'splash', 0.8], [5, 'hit', 0.95], [6.5, 'cannon', 1], [7.05, 'hit', 0.95], [7.12, 'hit', 0.95], [7.2, 'splash', 0.7], [7.26, 'hit', 0.9], [9.5, 'cannon', 0.45], [12, 'G', 1], [12, 'cannon', 1], [12.6, 'hit', 0.95], [12.68, 'hit', 0.95], [12.75, 'crit', 0.8], [13, 'kill', 1], [16.5, 'boom', 1], [19.5, 'thunder', 1]]; for (const [t, n, v] of E) n === 'G' ? s.gewicht = 1 : s.sfx(n, v, t); }, {}],
  einschlaege: [22, (s, m) => { m.setOn(false); s.gewicht = 0.5; for (const [t, n, v] of [[0.6, 'hit', 0.95], [2.6, 'splash', 0.8], [5, 'thud', 0.95], [7, 'hit', 0.95], [9, 'splash', 0.8], [11.4, 'cannon', 1], [12, 'hit', 0.9], [12.1, 'splash', 0.8], [12.16, 'hit', 0.9], [12.3, 'splash', 0.8], [15.5, 'cannon', 1], [16.1, 'splash', 0.8], [16.25, 'splash', 0.8], [18.8, 'cannon', 1], [19.4, 'thud', 0.9], [19.5, 'thud', 0.9]]) s.sfx(n, v, t); }, {}],
  effekte: [58, (s, m) => { m.setOn(false); let t = 0.4; for (const [n, d] of [['harpoon', 1.6], ['bite', 1.4], ['spit', 1.2], ['zap', 1.6], ['flame', 2.2], ['shield', 2], ['crit', 1.2], ['repair', 1.6], ['craft', 1.8], ['tab', 0.6], ['tab', 0.6], ['open', 1], ['close', 1], ['coin', 1.2], ['deny', 1.2], ['loot', 2.2], ['level', 3.6], ['elite', 3.4], ['wanted', 4.4], ['revenge', 3], ['ghost', 5], ['horn', 5], ['sink', 5.5]]) { s.sfx(n, 1, t); t += d; } }, {}],
};
(async () => {
  const b = await chromium.launch(); fs.mkdirSync(OUT, { recursive: true });
  const auf = Object.entries(S).filter(([k]) => ONLY.length ? ONLY.some((o) => o.endsWith('*') ? k.startsWith(o.slice(0, -1)) : o === k) : !k.includes('spur-')).sort((x, y) => y[1][0] - x[1][0]);
  const eine = async ([k, [dur, szene, arg]]) => {
    const p = await buehne(b), t0 = Date.now(), raw = await rendern(p, dur, szene, arg), info = await p.evaluate(() => window.__info), f = path.join(OUT, k + '.f32'), w = path.join(OUT, k + '.wav'); await p.close();
    fs.writeFileSync(f, raw); execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', f, w]); fs.unlinkSync(f);
    const r = require('node:child_process').spawnSync('ffmpeg', ['-hide_banner', '-i', w, '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, g = (x) => (r.match(new RegExp(x + ':\\s+(-?[\\d.]+)')) ?? [])[1];
    console.log(`${k}: ${dur} s in ${((Date.now() - t0) / 1000).toFixed(1)} s, ${g('I')} LUFS, Spitze ${g('Peak')} dBFS`, info?.length ? JSON.stringify(info) : '');
  };
  await Promise.all([0, 1, 2].map(async () => { for (let x; (x = auf.shift());) await eine(x); })); // höchstens drei gleichzeitig
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
