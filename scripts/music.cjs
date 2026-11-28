// Rendert die generative Musik offline (ruhig, dann Kampf) und schreibt eine WAV-Datei zum Anhören.
const { chromium } = require('playwright');
const fs = require('node:fs');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  p.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await p.goto('http://localhost:5173/?shot=1&ui=0');
  const out = await p.evaluate(async () => {
    const { Music } = await import('/src/ui/music.ts');
    const sr = 44100, bars = 16, bpm = 84, sd = 60 / bpm / 4;
    const dur = bars * 16 * sd + 3;
    const ctx = new OfflineAudioContext(2, Math.ceil(sr * dur), sr);
    const master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    const m = new Music(ctx, master);
    m.bus.gain.value = 0.85;
    const half = 8 * 16 * sd;
    m.drums.gain.setValueAtTime(0, 0); m.drums.gain.setValueAtTime(0.9, half);
    m.calm.gain.setValueAtTime(0.35, 0); m.calm.gain.setValueAtTime(0, half);
    let t = 0.05;
    for (let i = 0; i < bars * 16; i++) {
      const s = i % 16; m.bar = Math.floor(i / 16);
      m.intensity = t >= half ? 1 : 0;
      m.play(s, s % 2 ? t + sd * m.swing : t, sd);
      t += sd;
    }
    const buf = await ctx.startRendering();
    const L = buf.getChannelData(0), R = buf.getChannelData(1);
    const stat = (a, b0, b1) => { let pk = 0, ss = 0; for (let i = b0; i < b1; i++) { pk = Math.max(pk, Math.abs(a[i])); ss += a[i] * a[i]; } return { peak: +pk.toFixed(3), rms: +Math.sqrt(ss / (b1 - b0)).toFixed(4) }; };
    const h = Math.floor(half * sr);
    // 16 bit für die WAV
    const n = L.length, pcm = new Int16Array(n * 2);
    for (let i = 0; i < n; i++) { pcm[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; pcm[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
    return { calm: stat(L, 0, h), fight: stat(L, h, n), pcm: Array.from(new Uint8Array(pcm.buffer)) };
  });
  console.log('ruhig', JSON.stringify(out.calm), 'Kampf', JSON.stringify(out.fight));
  const data = Buffer.from(out.pcm);
  const hdr = Buffer.alloc(44);
  hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + data.length, 4); hdr.write('WAVE', 8); hdr.write('fmt ', 12);
  hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(2, 22); hdr.writeUInt32LE(44100, 24);
  hdr.writeUInt32LE(44100 * 4, 28); hdr.writeUInt16LE(4, 32); hdr.writeUInt16LE(16, 34); hdr.write('data', 36); hdr.writeUInt32LE(data.length, 40);
  fs.mkdirSync('shots', { recursive: true });
  fs.writeFileSync(process.argv[2] || 'shots/flutwerk-musik.wav', Buffer.concat([hdr, data]));
  await b.close();
})();
