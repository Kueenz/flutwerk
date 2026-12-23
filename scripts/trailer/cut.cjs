// Schneidet die aufgenommenen Bilder zu fertigen Clips: Text, Musik (Bordkapelle aus dem Spiel), Effekte, MP4 (H.264/AAC).
// Aufruf: node scripts/trailer/cut.cjs <Ordner> [--preview] [--ton] [--only 1-meere,…]   → <Ordner>/fertig/*.mp4
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path');
const { CLIPS, BEAT } = require('./clips.cjs');
const { buehne, rendern } = require('../klang/buehne.cjs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const OUT = process.argv[2], PREVIEW = process.argv.includes('--preview'), ONLY = arg('only', '').split(',').filter(Boolean);
const NUR_TON = process.argv.includes('--ton'), KLANG = 'acompressor=threshold=-14dB:ratio=1.6:attack=20:release=200:makeup=1.3,loudnorm=I=-14:TP=-1.5:LRA=14,aresample=48000,alimiter=limit=0.74:attack=3:release=60:level=false';
const FPS = PREVIEW ? 10 : 30, W = 1080, H = 1920, URL_TEXT = 'flutwerk.onrender.com';
const src = fs.readFileSync('src/game/progress.ts', 'utf8');
/** Werte direkt aus dem Spiel, damit im Clip nichts Veraltetes steht */
const shipInfo = (k) => { const m = src.match(new RegExp(`^  ${k}: \\{.*?hp: (\\d+).*?level: (\\d+)`, 'm')); return `Stufe ${m[2]}`; };

const CSS = `*{margin:0;box-sizing:border-box}html,body{width:${W}px;height:${H}px;background:transparent;overflow:hidden;font-family:'Barlow Condensed',sans-serif;color:#fff6e0;text-align:center}
.sh{text-shadow:0 5px 0 rgba(4,14,24,.6),0 0 26px rgba(4,14,24,.75),0 0 80px rgba(4,14,24,.6)}em{font-style:normal;color:var(--t,#ffd77a)}
.hook{position:absolute;left:50px;right:50px;top:250px;white-space:nowrap;font-weight:800;font-size:112px;line-height:1.02;letter-spacing:-.5px}
.label{position:absolute;left:60px;right:60px;top:1330px;font-weight:800;font-size:104px;line-height:1}.label small{display:block;font-weight:700;font-size:60px;margin-top:10px;color:#8ff0e0}
.formula{position:absolute;left:50%;top:1290px;transform:translateX(-50%);white-space:nowrap;font-weight:700;font-size:58px;padding:24px 34px;border-radius:26px;background:rgba(8,22,34,.86);border:3px solid rgba(214,178,106,.65);color:#fff}
.end{position:absolute;inset:0;background:radial-gradient(120% 70% at 50% 42%,rgba(6,18,30,.38),rgba(6,18,30,.74))}
.end svg{position:absolute;left:50%;top:520px;width:230px;transform:translateX(-50%)}.end h1{position:absolute;left:0;right:0;top:765px;font-weight:800;font-size:220px;line-height:1;letter-spacing:-2px}
.end p{position:absolute;left:0;right:0;top:1012px;font-weight:700;font-size:74px;line-height:1.12}.end b{position:absolute;left:50%;top:1240px;transform:translateX(-50%);white-space:nowrap;font-weight:800;font-size:82px;padding:20px 48px 24px;border-radius:26px;color:#2a1c06;background:linear-gradient(#ffe7a8,#d6a84a)}`;
const MARK = '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="#2a8a87" stroke="#d6b26a" stroke-width="3"/><path d="M8 18 q4 -5 8 0 t8 0 t8 0" fill="none" stroke="#f4ead2" stroke-width="3.2" stroke-linecap="round"/><path d="M8 25 q4 -5 8 0 t8 0 t8 0" fill="none" stroke="#f4ead2" stroke-width="3.2" stroke-linecap="round"/></svg>';
const em = (s) => s.replace(/\*(.+?)\*/g, '<em>$1</em>');
const html = (t) => t.end ? `<div class="end">${MARK}<h1>Flutwerk</h1><p>Kostenlos im Browser.<br>Kein Download.</p><b>${URL_TEXT}</b></div>`
  : t.hook ? `<div class="hook sh" style="${t.tint ? `--t:${t.tint}` : ''}">${t.hook.map(em).join('<br>')}</div>`
  : t.formula ? `<div class="formula">${t.formula}</div>` : `<div class="label sh">${t.label}${t.sub || t.key ? `<small>${t.sub ?? shipInfo(t.key)}</small>` : ''}</div>`;

/** Lied je Clip; ruhig = Bordkapelle mit leichtem Schlagwerk, sonst Kampfmusik. gross: wie tief die eigenen Kanonen donnern */
const LIED = { '1-meere': ['Bug im Wind', true, 0.6], '2-schiffe': ['Breitseite', false], '3-rochen': ['Enterhaken', false, 0.5], '4-drache': ['Sturmfahrt', false, 0.85], '5-chemie': ['Rum für den Klabauter', true, 0.35], '6-boss': ['Unter schwarzen Segeln', false, 0.95] };
/** Clips gegen Seewesen: ältere Aufnahmen kennen nur «hit», volle Lautstärke heisst dort eigener Rumpf */
const TIER = ['3-rochen', '4-drache', '5-chemie'];

/** Musik und Effekte ohne Lautsprecher rendern, der Klang kommt aus dem Tonmodul des Spiels. Zwei Schläge sind ein 6/8-Takt */
function audio(p, clip, sfx, dur) {
  const [lied, ruhig, gross] = LIED[clip.id];
  return rendern(p, dur, (s, m, dur, { sfx, lied, ruhig, endTakt, tier }) => {
    s.sea.gain.value = 0.13; s.wind.gain.value = 0.03; m.trailer(lied, Math.round(endTakt), ruhig); m.spiele(0.1); let i = 0;
    // Musik und Effekte gemeinsam vorrücken, damit die Töne beim Einsammeln zum laufenden Akkord passen
    for (const [t, n, v, w] of sfx) { m.spiele(Math.min(dur, t + 0.05)); s.gewicht = w; if (n === 'chime') { if (t < dur - 1.2) s.chime(v, t); } else s.sfx(n === 'level' && v < 0.5 ? 'loot' : n === 'hit' && tier && v < 1 ? 'thud' : n, v, t); i++; }
    m.spiele(dur); s.master.gain.setValueAtTime(0.62, dur - 0.4); s.master.gain.linearRampToValueAtTime(0, dur - 0.01); return [i];
  }, { sfx: sfx.map(([t, n, v, k]) => [t, n, v, gross ?? k]).sort((a, b) => a[0] - b[0]), lied, ruhig, tier: TIER.includes(clip.id), endTakt: clip.text.find((t) => t.end).from / 2, seed: 2 });
}

(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ton = await buehne(b);
  const tp = await b.newPage({ viewport: { width: W, height: H } });
  await tp.setContent(`<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700;800&display=swap" rel="stylesheet"><style>${CSS}</style><div id="r"></div>`, { waitUntil: 'networkidle' });
  await tp.evaluate(() => Promise.all(['700 60px "Barlow Condensed"', '800 60px "Barlow Condensed"'].map((f) => document.fonts.load(f, 'Aä₃⁺→'))));
  fs.mkdirSync(path.join(OUT, 'fertig'), { recursive: true });
  for (const c of CLIPS) {
    if (ONLY.length && !ONLY.includes(c.id)) continue;
    const dir = path.join(OUT, c.id), seq = path.join(dir, '_seq'), txt = path.join(dir, '_text'); for (const d of [seq, txt]) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); }
    let beat = 0, n = 0; const sfx = [];
    for (const s of c.shots) {
      const t0 = beat * BEAT, sd = path.join(dir, s.id); beat += s.beats;
      for (const f of fs.readdirSync(sd).filter((f) => f.endsWith('.jpg')).sort()) fs.symlinkSync(path.resolve(sd, f), path.join(seq, String(n++).padStart(5, '0') + '.jpg'));
      for (const [t, k, v] of JSON.parse(fs.readFileSync(path.join(sd, 'sfx.json'), 'utf8'))) sfx.push([t0 + t, k, v, c.shots.indexOf(s) / (c.shots.length - 1)]);
    }
    const dur = beat * BEAT, raw = path.join(dir, '_ton.f32'); fs.writeFileSync(raw, await audio(ton, c, sfx, dur));
    if (NUR_TON) { execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', raw, '-af', KLANG, path.join(OUT, 'fertig', `ton-${c.id}.wav`)]); console.log(c.id, dur.toFixed(1) + ' s Ton'); continue; }
    const ins = ['-framerate', String(FPS), '-i', path.join(seq, '%05d.jpg'), '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', raw], fl = [`[0:v]scale=${W}:${H}:flags=lanczos,setsar=1[v0]`];
    for (const [i, t] of c.text.entries()) {
      await tp.evaluate((h) => { document.getElementById('r').innerHTML = h; }, html(t));
      // Schrift so gross wie möglich, aber jede Zeile bleibt im Bild
      const over = await tp.evaluate(() => { const e = document.querySelector('#r > *'); if (e.className === 'end') return false; let f = parseFloat(getComputedStyle(e).fontSize);
        while (e.scrollWidth > e.clientWidth && f > 70) e.style.fontSize = --f + 'px'; return e.scrollWidth > e.clientWidth + 2 || e.getBoundingClientRect().left < 20; }); if (over) console.log('  Text zu breit:', JSON.stringify(t));
      const f = path.join(txt, i + '.png'); await tp.screenshot({ path: f, omitBackground: true });
      const a = t.from * BEAT, d = (t.to - t.from) * BEAT, fi = t.end ? 0.3 : 0.1;
      ins.push('-loop', '1', '-framerate', String(FPS), '-t', d.toFixed(3), '-i', f);
      fl.push(`[${i + 2}:v]format=rgba,fade=t=in:st=0:d=${fi}:alpha=1${t.end ? '' : `,fade=t=out:st=${(d - 0.1).toFixed(3)}:d=0.1:alpha=1`},setpts=PTS+${a.toFixed(3)}/TB[t${i}]`);
      fl.push(`[v${i}][t${i}]overlay=x=0:y='if(lt(t-${a.toFixed(3)},0.18),46*pow(1-(t-${a.toFixed(3)})/0.18,2),0)':eval=frame:eof_action=pass:enable='between(t,${a.toFixed(3)},${(a + d).toFixed(3)})'[v${i + 1}]`);
    }
    const file = path.join(OUT, 'fertig', `flutwerk-${c.id}.mp4`);
    execFileSync('ffmpeg', ['-y', '-v', 'error', ...ins, '-filter_complex', fl.join(';') + `;[v${c.text.length}]format=yuv420p[v];[1:a]${KLANG}[a]`,
      '-map', '[v]', '-map', '[a]', '-r', String(FPS), '-t', dur.toFixed(3), '-c:v', 'libx264', '-preset', PREVIEW ? 'veryfast' : 'slow', '-crf', PREVIEW ? '26' : '19', '-maxrate', '12M', '-bufsize', '20M', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', file], { stdio: 'inherit' });
    console.log(`${path.basename(file)}: ${dur.toFixed(1)} s, ${n} Bilder, ${sfx.length} Klänge, ${(fs.statSync(file).size / 1e6).toFixed(1)} MB`);
  }
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
