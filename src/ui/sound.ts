// Ton aus Code: Meeresrauschen, Fahrtwind, Glimmer-Klang. Startet nach der ersten Berührung (Browser-Regel).
export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sea!: GainNode;
  private wind!: GainNode;
  private lfo!: OscillatorNode;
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
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.1);
  }

  update(speedFactor: number, night: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.wind.gain.setTargetAtTime(speedFactor * speedFactor * 0.22, t, 0.4);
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
}
