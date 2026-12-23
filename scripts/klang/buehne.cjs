// Lädt das echte Tonmodul des Spiels in eine leere Seite und rendert es ohne Lautsprecher (für Trailer und Hörproben).
const fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..', '..');
async function buehne(browser) {
  const { build } = require('esbuild');
  const r = await build({ stdin: { contents: "export { Sound } from './src/ui/sound'; export { STUECKE } from './src/ui/melodien';", resolveDir: ROOT, loader: 'ts' }, bundle: true, write: false, format: 'iife', globalName: 'Ton', target: 'es2022' });
  const p = await browser.newPage(); p.on('pageerror', (e) => console.log('[Fehler]', e.message));
  await p.goto('about:blank'); await p.evaluate((b) => { window.__klang = b; }, fs.readFileSync(path.join(ROOT, 'public/klang.mp3')).toString('base64'));
  await p.addScriptTag({ content: r.outputFiles[0].text });
  return p;
}
/** szene: Funktion im Browser (s = Sound, m = Musik, dur, arg), plant alles ein; Rückgabe: Float32 stereo 48 kHz als Buffer */
async function rendern(p, dur, szene, arg) {
  return Buffer.from(await p.evaluate(async ({ dur, code, arg }) => {
    const sr = 48000, ctx = new OfflineAudioContext(2, Math.ceil(sr * dur), sr), s = new Ton.Sound(); await s.start(ctx);
    if (!s.klang.bereit) throw new Error('Tondatei nicht geladen');
    let a = (arg?.seed ?? 1) * 7919; const zufall = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    s.music.rnd = zufall; const info = await (0, eval)('(' + code + ')')(s, s.music, dur, arg); window.__info = info;
    const buf = await ctx.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1), f = new Float32Array(L.length * 2);
    for (let i = 0; i < L.length; i++) { f[i * 2] = L[i]; f[i * 2 + 1] = R[i]; }
    const u = new Uint8Array(f.buffer); let o = ''; for (let i = 0; i < u.length; i += 32768) o += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(o);
  }, { dur, code: szene.toString(), arg }), 'base64');
}
module.exports = { buehne, rendern };
