// Generative Musik: gemütlicher Lo-Fi-Soundtrack für die Fahrt, Boom-Bap-Groove mit Swing im Kampf.
// Alles aus Oszillatoren und Rauschen – keine Audiodateien.

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// Akkorde (Stimmen) und Basstöne, je ein Takt
const PROG_A = [
  { v: [53, 57, 60, 64], b: 41 }, // Fmaj7
  { v: [52, 55, 59, 62], b: 40 }, // Em7
  { v: [50, 53, 57, 60, 64], b: 38 }, // Dm9
  { v: [52, 55, 59, 62], b: 36 }, // Cmaj9 (ohne Grundton)
];
const PROG_B = [
  { v: [50, 53, 57, 60], b: 46 }, // Bbmaj7 (Dm/Bb)
  { v: [52, 55, 60, 64], b: 45 }, // Am7
  { v: [50, 53, 58, 62], b: 43 }, // Gm9
  { v: [52, 55, 57, 61], b: 45 }, // A7sus → A
];
const PENTA = [65, 67, 69, 72, 74, 77, 79, 81];

// Boom-Bap: 16 Schritte pro Takt (1 = voll, 0.35 = Geisterschlag)
const KICK = [1, 0, 0, 0, 0, 0, 0, 0.35, 0, 0, 1, 0, 0, 0.3, 0, 0];
const KICK2 = [1, 0, 0, 0.35, 0, 0, 0, 0, 0, 0, 1, 0, 0.8, 0, 0, 0];
const SNARE = [0, 0, 0, 0, 1, 0, 0, 0.22, 0, 0, 0, 0, 1, 0, 0, 0.25];
const HAT = [0.8, 0, 0.45, 0.2, 0.8, 0, 0.45, 0, 0.8, 0.2, 0.45, 0, 0.8, 0, 0.6, 0.25];

export class Music {
  private bus: GainNode;
  private drums: GainNode;
  private calm: GainNode;
  private padF: BiquadFilterNode;
  private verb: ConvolverNode;
  private send: GainNode;
  private noise: AudioBuffer;
  private timer = 0;
  private step = 0;
  private bar = 0;
  private next = 0;
  private bpm = 84;
  private swing = 0.17;
  private intensity = 0;
  private night = 0;
  private mel = 3;
  on = true;

  constructor(private ctx: AudioContext, out: AudioNode) {
    // weisses Rauschen für Snare und Hi-Hats
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noise = nb;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    // Lo-Fi: oben etwas weich, leichtes Rauschen
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass'; tone.frequency.value = 5200; tone.Q.value = 0.3;
    this.bus.connect(tone).connect(out);
    // Hall aus erzeugter Impulsantwort
    this.verb = ctx.createConvolver();
    this.verb.buffer = this.impulse(2.8);
    this.send = ctx.createGain();
    this.send.gain.value = 0.5;
    this.send.connect(this.verb).connect(this.bus);
    this.drums = ctx.createGain(); this.drums.gain.value = 0; this.drums.connect(this.bus);
    this.calm = ctx.createGain(); this.calm.gain.value = 0.35; this.calm.connect(this.bus);
    this.padF = ctx.createBiquadFilter();
    this.padF.type = 'lowpass'; this.padF.frequency.value = 900; this.padF.Q.value = 0.7;
    this.padF.connect(this.bus); this.padF.connect(this.send);
    this.vinyl();
  }

  private impulse(sec: number) {
    const c = this.ctx, n = Math.floor(c.sampleRate * sec);
    const b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6);
    }
    return b;
  }

  /** leises Knistern wie von einer Schallplatte */
  private vinyl() {
    const c = this.ctx, n = c.sampleRate * 3;
    const b = c.createBuffer(1, n, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() < 0.0006 ? (Math.random() * 2 - 1) * 0.9 : (Math.random() * 2 - 1) * 0.012;
    const s = c.createBufferSource(); s.buffer = b; s.loop = true;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1200;
    const g = c.createGain(); g.gain.value = 0.05;
    s.connect(hp).connect(g).connect(this.bus);
    s.start();
  }

  start() {
    if (this.timer) return;
    this.next = this.ctx.currentTime + 0.1;
    this.bus.gain.setTargetAtTime(this.on ? 0.85 : 0, this.ctx.currentTime, 1.5);
    this.timer = window.setInterval(() => this.schedule(), 60);
  }
  setOn(on: boolean) {
    this.on = on;
    this.bus.gain.setTargetAtTime(on ? 0.85 : 0, this.ctx.currentTime, 0.4);
  }

  /** Kampf-Intensität (0 = Ruhe, 1 = Gefecht) und Nacht (0..1) */
  update(intensity: number, night: number) {
    const t = this.ctx.currentTime;
    this.intensity += (intensity - this.intensity) * 0.05;
    this.night = night;
    this.drums.gain.setTargetAtTime(this.intensity * 0.9, t, 0.6);
    this.calm.gain.setTargetAtTime((1 - this.intensity) * (0.35 - night * 0.25), t, 0.8);
    this.padF.frequency.setTargetAtTime(700 + this.intensity * 900 - night * 250, t, 0.8);
  }

  private schedule() {
    const sd = 60 / this.bpm / 4;
    while (this.next < this.ctx.currentTime + 0.25) {
      const swung = this.step % 2 === 1 ? this.next + sd * this.swing : this.next;
      this.play(this.step, swung, sd);
      this.next += sd;
      this.step = (this.step + 1) % 16;
      if (this.step === 0) this.bar++;
    }
  }

  private play(s: number, t: number, sd: number) {
    const prog = Math.floor(this.bar / 8) % 2 ? PROG_B : PROG_A;
    const ch = prog[this.bar % 4];
    const fight = this.intensity > 0.08;
    // Pad: ganzer Takt, weiche Flächen
    if (s === 0) for (const m of ch.v) this.pad(mtof(m), t, sd * 16);
    // E-Piano: Akkord-Tupfer
    if (s === 0 || s === 10 || (fight && s === 7)) {
      const notes = s === 0 ? ch.v : ch.v.slice(1);
      notes.forEach((m, i) => this.keys(mtof(m + 12), t + i * 0.012, s === 0 ? 0.05 : 0.035));
    }
    // Bass
    if (s === 0) this.bass(mtof(ch.b), t, sd * 7, 0.22);
    if (s === 10) this.bass(mtof(ch.b + (this.bar % 2 ? 7 : 0)), t, sd * 4, 0.17);
    if (s === 14 && fight) this.bass(mtof(ch.b + 12), t, sd * 2, 0.1);
    // Glockenspiel-Melodie (nachts seltener)
    if (s % 2 === 0 && Math.random() < (fight ? 0.1 : 0.16) * (1 - this.night * 0.5)) {
      this.mel = Math.max(0, Math.min(PENTA.length - 1, this.mel + Math.round((Math.random() - 0.5) * 3)));
      this.bell(mtof(PENTA[this.mel] + (this.night > 0.5 ? -12 : 0)), t);
    }
    // ruhiger Groove: Shaker-Achtel und Rimshot
    if (s % 2 === 0) this.hat(t, s % 4 === 0 ? 0.5 : 0.3, this.calm, 0.03);
    if (s === 4 || s === 12) this.rim(t, this.calm);
    // Kampf: Boom-Bap mit Geisterschlägen
    const k = (this.bar % 2 ? KICK2 : KICK)[s];
    if (k) this.kick(t, k);
    if (SNARE[s]) this.snare(t, SNARE[s]);
    if (HAT[s]) this.hat(t, HAT[s], this.drums, s === 14 ? 0.12 : 0.045);
  }

  // ------------------------------------------------------------- Klangerzeuger
  private env(g: GainNode, t: number, a: number, peak: number, d: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  private pad(f: number, t: number, dur: number) {
    const c = this.ctx, g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.022, t + 1.2);
    g.gain.setValueAtTime(0.022, t + dur - 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 1.2);
    for (const det of [-6, 7]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      o.connect(g); o.start(t); o.stop(t + dur + 1.3);
    }
    g.connect(this.padF);
  }
  private keys(f: number, t: number, v: number) {
    const c = this.ctx, car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain();
    car.type = 'sine'; car.frequency.value = f;
    mod.type = 'sine'; mod.frequency.value = f * 2;
    mg.gain.setValueAtTime(f * 1.2, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 0.6);
    mod.connect(mg).connect(car.frequency);
    this.env(g, t, 0.006, v, 1.4);
    car.connect(g); g.connect(this.bus); g.connect(this.send);
    car.start(t); mod.start(t); car.stop(t + 1.5); mod.stop(t + 1.5);
  }
  private bass(f: number, t: number, dur: number, v: number) {
    const c = this.ctx, o = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    lp.type = 'lowpass'; lp.frequency.value = 420;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.02);
    g.gain.setValueAtTime(v * 0.8, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15);
    o.connect(lp).connect(g).connect(this.bus);
    o.start(t); o.stop(t + dur + 0.2);
  }
  private bell(f: number, t: number) {
    const c = this.ctx, g = c.createGain();
    this.env(g, t, 0.004, 0.035, 1.6);
    for (const [r, a] of [[1, 1], [2.76, 0.3], [5.4, 0.1]]) {
      const o = c.createOscillator(), og = c.createGain();
      o.type = 'sine'; o.frequency.value = f * r; og.gain.value = a;
      o.connect(og).connect(g); o.start(t); o.stop(t + 1.7);
    }
    g.connect(this.bus); g.connect(this.send);
  }
  private kick(t: number, v: number) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.12);
    this.env(g, t, 0.002, 0.55 * v, 0.38);
    o.connect(g).connect(this.drums); o.start(t); o.stop(t + 0.45);
  }
  private noiseHit(t: number, type: BiquadFilterType, f: number, q: number, v: number, d: number, out: AudioNode) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    this.env(g, t, 0.002, v, d);
    s.connect(fl).connect(g).connect(out);
    s.start(t, Math.random() * 2); s.stop(t + d + 0.05);
  }
  private snare(t: number, v: number) {
    this.noiseHit(t, 'bandpass', 1900, 0.8, 0.5 * v, 0.2, this.drums);
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
    this.env(g, t, 0.002, 0.18 * v, 0.1);
    o.connect(g).connect(this.drums); o.start(t); o.stop(t + 0.15);
    if (v > 0.5) this.noiseHit(t, 'bandpass', 1900, 0.8, 0.12, 0.25, this.send);
  }
  private hat(t: number, v: number, out: AudioNode, d: number) { this.noiseHit(t, 'highpass', 7500, 0.7, 0.16 * v, d, out); }
  private rim(t: number, out: AudioNode) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'square'; o.frequency.value = 1700;
    this.env(g, t, 0.001, 0.025, 0.035);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.06);
  }
}
