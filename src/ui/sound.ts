// Ton aus Code: Meeresrauschen, Fahrtwind, Glimmer-Klang. Startet nach der ersten Berührung (Browser-Regel).
import { Music } from './music';

export class Sound {
  private music: Music | null = null;
  private musicT = 0;
  musicOn = true;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sea!: GainNode;
  private wind!: GainNode;
  private lfo!: OscillatorNode;
  private noiseBuf!: AudioBuffer;
  muted = false;

  start() {
    if (this.ctx) return;
    try {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new Ctx();
    } catch { return; }
    const ctx = this.ctx!;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(ctx.destination);

    // Rauschquelle (braunes Rauschen klingt nach Meer)
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    }
    this.noiseBuf = buf;
    const noise = () => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, Math.random() * 4); return s; };

    // Meer: tiefes Rauschen, das langsam an- und abschwillt
    const seaSrc = noise();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 520;
    this.sea = ctx.createGain();
    this.sea.gain.value = 0.35;
    seaSrc.connect(lp).connect(this.sea).connect(this.master);
    this.lfo = ctx.createOscillator();
    this.lfo.frequency.value = 0.11;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.18;
    this.lfo.connect(lfoGain).connect(this.sea.gain);
    this.lfo.start();

    // Fahrtwind: helleres Rauschen, lauter mit der Geschwindigkeit
    const windSrc = noise();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6;
    this.wind = ctx.createGain();
    this.wind.gain.value = 0;
    windSrc.connect(bp).connect(this.wind).connect(this.master);

    // Musik
    try {
      this.music = new Music(ctx, this.master);
      this.music.on = this.musicOn;
      this.music.start();
    } catch { this.music = null; }
  }

  private rain: GainNode | null = null;
  private stormK = 0;
  /** Regenrauschen je nach Sturmstärke */
  setRain(k: number) {
    if (!this.ctx) return;
    if (!this.rain) {
      const ctx = this.ctx, n = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = ctx.createBufferSource(); s.buffer = n; s.loop = true;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6000;
      this.rain = ctx.createGain(); this.rain.gain.value = 0;
      s.connect(hp).connect(lp).connect(this.rain).connect(this.master);
      s.start();
    }
    if (Math.abs(k - this.stormK) > 0.01) { this.stormK = k; this.rain.gain.setTargetAtTime(k * 0.12, this.ctx.currentTime, 0.5); }
  }

  setMusic(on: boolean) { this.musicOn = on; this.music?.setOn(on); }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.1);
  }

  update(speedFactor: number, night: number, fight = 0) {
    if (!this.ctx) return;
    if (this.ctx.currentTime - this.musicT > 0.2) { this.musicT = this.ctx.currentTime; this.music?.update(fight, night); }
    const t = this.ctx.currentTime;
    this.wind.gain.setTargetAtTime(Math.max(speedFactor * speedFactor, this.stormK * 0.7) * 0.22, t, 0.4);
    this.sea.gain.setTargetAtTime(0.3 + speedFactor * 0.1 - night * 0.08, t, 0.8);
  }

  chime(kind: number) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const notes = kind ? [987.8, 1318.5, 1975.5] : [1046.5, 1568];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      const t0 = ctx.currentTime + i * 0.07;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.16, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.7);
      o.connect(g).connect(this.master);
      o.start(t0);
      o.stop(t0 + 0.75);
    });
  }

  /** kurzer Rauschstoss durch einen Filter */
  private burst(t0: number, dur: number, type: BiquadFilterType, f0: number, f1: number, gain: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0, Math.random() * 3);
    src.stop(t0 + dur + 0.05);
  }

  private tone(t0: number, dur: number, f0: number, f1: number, gain: number, type: OscillatorType = 'sine') {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  sfx(name: string, vol = 1) {
    if (!this.ctx || this.muted || vol <= 0.02) return;
    const t = this.ctx.currentTime;
    const v = Math.min(1, vol);
    switch (name) {
      case 'cannon':
        for (let k = 0; k < 3; k++) {
          const t0 = t + k * 0.07;
          this.burst(t0, 0.7, 'lowpass', 1800, 90, 0.55 * v);
          this.tone(t0, 0.35, 120, 38, 0.5 * v);
        }
        break;
      case 'splash': this.burst(t, 0.6, 'bandpass', 1400, 300, 0.25 * v); break;
      case 'hit': this.burst(t, 0.25, 'lowpass', 900, 120, 0.45 * v); this.tone(t, 0.18, 180, 70, 0.3 * v, 'triangle'); break;
      case 'harpoon': this.burst(t, 0.35, 'bandpass', 600, 3000, 0.25 * v); this.tone(t + 0.05, 0.2, 400, 900, 0.06 * v, 'sawtooth'); break;
      case 'bite': this.burst(t, 0.18, 'highpass', 2500, 800, 0.35 * v); this.tone(t, 0.4, 90, 50, 0.35 * v, 'sawtooth'); break;
      case 'spit': this.tone(t, 0.35, 900, 220, 0.12 * v, 'sine'); this.burst(t, 0.2, 'bandpass', 2000, 900, 0.1 * v); break;
      case 'kill': [523.3, 659.3, 784].forEach((f, i) => this.tone(t + i * 0.08, 0.6, f, f, 0.12 * v, 'triangle')); break;
      case 'level': [523.3, 659.3, 784, 1046.5].forEach((f, i) => this.tone(t + i * 0.09, 0.8, f, f, 0.14 * v, 'triangle')); break;
      case 'repair': for (let k = 0; k < 4; k++) this.tone(t + k * 0.14, 0.08, 1800, 1500, 0.08 * v, 'square'); break;
      case 'sink': this.tone(t, 2.5, 160, 40, 0.3 * v, 'sawtooth'); this.burst(t, 2.5, 'lowpass', 800, 60, 0.3 * v); break;
      case 'zap': this.burst(t, 0.28, 'highpass', 5200, 1800, 0.5 * v); this.tone(t, 0.16, 1400, 180, 0.22 * v, 'sawtooth'); this.burst(t + 0.07, 0.2, 'bandpass', 3200, 900, 0.35 * v); break;
      case 'flame': this.burst(t, 1.15, 'lowpass', 500, 1500, 0.55 * v); this.burst(t + 0.05, 1.0, 'bandpass', 260, 700, 0.4 * v); this.tone(t, 0.9, 90, 55, 0.2 * v, 'sawtooth'); break;
      case 'shield': this.tone(t, 0.45, 520, 180, 0.22 * v, 'triangle'); this.burst(t, 0.3, 'highpass', 6000, 2600, 0.2 * v); break;
      case 'thunder': this.burst(t, 2.8, 'lowpass', 900, 50, 0.6 * v); this.burst(t + 0.05, 0.4, 'lowpass', 2400, 300, 0.35 * v); this.tone(t, 2.2, 70, 35, 0.25 * v, 'sawtooth'); break;
      case 'crit': this.tone(t, 0.12, 1800, 2600, 0.07 * v, 'triangle'); this.burst(t, 0.15, 'highpass', 3000, 5000, 0.12 * v); break;
      case 'elite': [392, 523.3, 659.3, 784, 1046.5].forEach((f, i) => this.tone(t + i * 0.07, 0.9, f, f, 0.1 * v, 'triangle')); break;
      case 'ghost': [220, 233, 196].forEach((f, i) => this.tone(t + i * 0.35, 2.2, f, f * 0.98, 0.07 * v, 'sine')); this.burst(t, 2.5, 'bandpass', 400, 900, 0.08 * v); break;
      // Logbuch: Blättern, Münzen, Buch auf/zu, Ablehnung
      case 'tab': this.burst(t, 0.09, 'bandpass', 2600, 1800, 0.12 * v); this.tone(t, 0.06, 1200, 900, 0.03 * v, 'triangle'); break;
      case 'coin': [1568, 2093, 2637].forEach((f, i) => { this.tone(t + i * 0.055, 0.35, f, f * 0.995, 0.06 * v, 'triangle'); this.tone(t + i * 0.055, 0.2, f * 2.76, f * 2.7, 0.02 * v, 'sine'); }); break;
      case 'open': this.burst(t, 0.35, 'bandpass', 900, 2600, 0.14 * v); this.burst(t + 0.12, 0.25, 'bandpass', 1800, 700, 0.1 * v); break;
      case 'close': this.burst(t, 0.22, 'lowpass', 1400, 300, 0.16 * v); this.tone(t + 0.02, 0.12, 160, 90, 0.12 * v, 'triangle'); break;
      case 'deny': this.tone(t, 0.16, 220, 180, 0.08 * v, 'square'); this.tone(t + 0.12, 0.2, 180, 140, 0.08 * v, 'square'); break;
      // PvP: Glocke für «Gesucht», Fanfare für Rache, Nebelhorn der Goldgaleone
      case 'wanted': [0, 0.55, 1.1].forEach((d) => { this.tone(t + d, 1.6, 196, 194, 0.12 * v, 'triangle'); this.tone(t + d, 1.2, 588, 584, 0.04 * v, 'sine'); this.tone(t + d, 0.9, 1176, 1170, 0.015 * v, 'sine'); }); break;
      case 'revenge': [[392, 0], [392, 0.12], [523.3, 0.24], [784, 0.42]].forEach(([f, d]) => { this.tone(t + d, 0.5, f, f, 0.11 * v, 'sawtooth'); this.tone(t + d, 0.5, f * 1.5, f * 1.5, 0.04 * v, 'triangle'); }); break;
      case 'horn': this.tone(t, 2.4, 110, 104, 0.16 * v, 'sawtooth'); this.tone(t, 2.4, 165, 158, 0.08 * v, 'sawtooth'); this.burst(t, 2.4, 'lowpass', 400, 200, 0.08 * v); break;
      case 'craft': this.burst(t, 0.5, 'bandpass', 500, 3200, 0.12 * v); [880, 1318.5].forEach((f, i) => this.tone(t + 0.25 + i * 0.1, 0.5, f, f, 0.07 * v, 'sine')); break;
    }
  }
}
