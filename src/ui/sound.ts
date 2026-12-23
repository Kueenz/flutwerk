// Ton: Meer und Wind (laufend erzeugt), Bordkapelle (music.ts) und alle Effekte (klang.mp3).
// Startet nach der ersten Berührung (Browser-Regel). Ein Begrenzer am Ausgang hält auch eine volle Schlacht sauber.
import { Klang, hallraum, holen, type Abspiel } from './klang';
import { Music } from './music';

const GRUND = 0.62;
/** Effekte gegenüber Musik und Meer; der Hallanteil geht mit */
const EFFEKTE = 0.66;

export class Sound {
  private music: Music | null = null;
  private klang!: Klang;
  private musicT = 0;
  musicOn = true;
  private ctx: BaseAudioContext | null = null;
  private master!: GainNode;
  private fx!: GainNode;
  private hall!: GainNode; private echo!: GainNode; // echo: Hallanteil der Effekte
  private sea!: GainNode;
  private wind!: GainNode;
  muted = false;
  /** Grösse des eigenen Schiffs 0..1: grosse Schiffe donnern tiefer */
  gewicht = 0.2;

  constructor() { if (!/[?&]shot\b/.test(location.search)) void holen(); }

  /** ohne Argument: Lautsprecher. Mit OfflineAudioContext: für Trailer und Messungen */
  async start(offline?: OfflineAudioContext) {
    if (this.ctx) return;
    try { this.ctx = offline ?? new (window.AudioContext || (window as any).webkitAudioContext)(); } catch { return; }
    const ctx = this.ctx!, g = (v: number, to?: AudioNode) => { const n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    const grenze = ctx.createDynamicsCompressor();
    grenze.threshold.value = -9; grenze.knee.value = 7; grenze.ratio.value = 14; grenze.attack.value = 0.002; grenze.release.value = 0.16;
    this.master = g(this.muted ? 0 : GRUND, grenze); grenze.connect(g(0.62, ctx.destination)); // 0,62 gleicht die Aufholverstärkung des Begrenzers aus
    this.fx = g(EFFEKTE, this.master);
    // ein Hallraum für alles
    this.hall = g(1); const conv = ctx.createConvolver(); conv.buffer = hallraum(ctx, 2.6); this.hall.connect(conv).connect(g(0.9, this.master)); this.echo = g(EFFEKTE, this.hall);

    // Meer: braunes Rauschen, links und rechts unabhängig, schwillt in zwei verschiedenen Rhythmen an und ab
    const len = ctx.sampleRate * 6, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0; for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    for (let i = 0, n = ctx.sampleRate / 4; i < n; i++) d[len - n + i] = d[len - n + i] * (1 - i / n) + d[i] * (i / n) * 0.5;
    this.sea = g(0.24, this.master); this.wind = g(0, this.master);
    const filter = (type: BiquadFilterType, f: number, q = 0.6) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
    for (const [pan, hz, start] of [[-0.65, 0.083, 0], [0.65, 0.117, 2.7]]) {
      const s = ctx.createBufferSource(), p = ctx.createStereoPanner(), w = g(0.75), lfo = ctx.createOscillator(); s.buffer = buf; s.loop = true; p.pan.value = pan;
      lfo.frequency.value = hz; lfo.connect(g(0.3)).connect(w.gain); lfo.start();
      s.connect(filter('lowpass', 480)).connect(w).connect(p).connect(this.sea);
      const gischt = g(0.1); s.connect(filter('bandpass', 1500, 0.5)).connect(gischt).connect(w); // etwas Gischt obendrauf, schwillt mit
      s.start(0, start);
    }
    const ws = ctx.createBufferSource(); ws.buffer = buf; ws.loop = true; ws.connect(filter('bandpass', 620, 0.5)).connect(this.wind); ws.start(0, 1.3);

    this.klang = new Klang(ctx);
    this.music = new Music(ctx, g(0.8, this.master), this.hall, this.klang); this.music.on = this.musicOn;
    if (offline) { this.music.setOn(true); await this.klang.laden(); return; }
    this.music.start();
    void this.klang.laden().catch(() => { /* ohne Tondatei bleiben Meer und Wind */ });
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
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 700;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200;
      this.rain = ctx.createGain(); this.rain.gain.value = 0;
      s.connect(hp).connect(lp).connect(this.rain).connect(this.master);
      s.start();
    }
    if (Math.abs(k - this.stormK) > 0.01) { this.stormK = k; this.rain.gain.setTargetAtTime(k * 0.08, this.ctx.currentTime, 0.5); }
  }

  setMusic(on: boolean) { this.musicOn = on; this.music?.setOn(on); }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : GRUND, this.ctx.currentTime, 0.1);
  }

  /** fight: 0 Ruhe, 1 Gefecht, 2 Boss */
  update(speedFactor: number, night: number, fight = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (t - this.musicT > 0.2) { this.musicT = t; this.music?.update(fight, night); }
    this.wind.gain.setTargetAtTime(Math.max(speedFactor * speedFactor * 0.7, this.stormK * 0.8) * 0.3, t, 0.5);
    this.sea.gain.setTargetAtTime(0.24 + speedFactor * 0.06 - night * 0.05, t, 0.8);
  }

  // ------------------------------------------------------------- Einsammeln
  private serie = 0;
  private sammelT = -9;
  private frei = 0;
  /**
   * 0 Glimmer, 1 Blauglimmer/Hinweis, 2 Relikt, 3 Ereignis.
   * Jeder Fund kurz nach dem letzten klettert eine Stufe höher – in der Tonart, die die Kapelle gerade spielt.
   */
  chime(kind: number, at?: number) {
    if (!this.ctx || this.muted || !this.music || !this.klang.bereit) return;
    const t = at ?? this.ctx.currentTime, L = this.music.leiter(), n = L.length;
    if (kind >= 2) return this.fund(kind, t, L);
    if (t - this.sammelT > 2.6) this.serie = 0;
    this.sammelT = t;
    if (this.frei > t + 0.4) { this.serie++; return; } // Magnet zieht Dutzende auf einmal: nicht zuschütten
    const t0 = Math.max(t, this.frei), s = this.serie++; this.frei = t0 + 0.065;
    // oben angekommen pendelt die Reihe weich weiter, statt schrill zu werden
    const oben = n - 1, i = s <= oben ? s : oben - [0, 2, 1, 3][(s - oben) % 4], m = L[Math.max(0, i)], v = Math.max(0.13, 0.46 * Math.pow(0.9, s)); // je länger die Reihe, desto mehr tritt sie zurück
    this.zupf(m, t0, v, 0.38);
    if (kind === 1) { this.zupf(L[Math.min(oben, i + 2)], t0 + 0.09, v * 0.8, 0.38); this.harfe(m - 12, t0, 0.22); }
    if (s === 4 || s === 9) { const A = this.music.akkordtoene(); [0, 1, 2].forEach((k) => { let q = 55 + k * 5; while (!A.includes(q % 12)) q++; this.harfe(q, t0 + 0.05 + k * 0.045, 0.17); }); } // jede fünfte: ein warmer Harfenakkord als Belohnung
  }
  private zupf(m: number, t: number, v: number, sek = 2) { this.klang.note('kal', m, this.weg(sek < 1 ? 0.3 : 0.5), t, sek, v, sek < 1 ? 0.22 : 0.3); }
  private harfe(m: number, t: number, v: number) { this.klang.note('harfe', m, this.weg(0.6), t, 2.4, v, 0.5); }
  private wege = new Map<number, GainNode>();
  /** Ausgang für Töne mit festem Hallanteil */
  private weg(h: number) {
    let n = this.wege.get(h); if (n) return n;
    const s = this.ctx!.createGain(); n = this.ctx!.createGain(); s.gain.value = h; n.connect(this.fx); n.connect(s).connect(this.echo); this.wege.set(h, n); return n;
  }
  private fund(kind: number, t: number, L: number[]) {
    const n = kind === 2 ? 7 : 4;
    for (let i = 0; i < n; i++) this.harfe(L[Math.min(L.length - 1, i + (kind === 2 ? 1 : 0))] - (i < 2 ? 12 : 0), t + i * (kind === 2 ? 0.07 : 0.13), 0.34 + i * 0.015);
    if (kind === 2) { this.zupf(L[L.length - 1], t + 0.55, 0.36); this.akkord(t + 0.5, 0.22, 1.6); } else this.klang.spiel('glocke', this.fx, t + 0.05, { v: 0.22, rate: 1.12, send: this.echo, hall: 0.3 });
  }
  /** Hörner und Streicher im laufenden Akkord */
  private akkord(t: number, v: number, sek: number, tief = 48) {
    const A = this.music!.akkordtoene(), w = this.weg(0.35);
    A.forEach((pc, k) => { const m = tief + k * 5 + ((pc - tief - k * 5) % 12 + 12) % 12; this.klang.note(k < 2 ? 'horn' : 'streich', m, w, t, sek, v, 0.5); });
  }

  // ------------------------------------------------------------- Effekte
  private zuletzt = new Map<string, { t: number; n: number }>();
  /** viele gleiche Klänge auf einmal: jeder weitere wird leiser, ab dem sechsten ist Schluss */
  private dicht(name: string, t: number, fenster = 0.28) {
    const z = this.zuletzt.get(name); if (!z || t - z.t > fenster || t < z.t) { this.zuletzt.set(name, { t, n: 1 }); return 1; }
    z.n++; return z.n > 5 ? 0 : Math.pow(0.72, z.n - 1);
  }

  sfx(name: string, vol = 1, at?: number) {
    if (!this.ctx || this.muted || vol <= 0.02 || !this.music || !this.klang.bereit) return;
    const t = at ?? this.ctx.currentTime, K = this.klang, v = Math.min(1, vol), z = (a: number, b: number) => a + Math.random() * (b - a), eins = (n: number) => 1 + Math.floor(Math.random() * n);
    // Entferntes klingt leiser, dumpfer und halliger
    const fern = v < 0.9 ? 500 + 9000 * v * v : 0;
    const p = (n: string, v0: number, o: Abspiel & { bei?: number } = {}) => K.spiel(n, this.fx, t + (o.bei ?? 0), { ...o, v: v0 * v, dumpf: o.dumpf ?? fern, send: this.echo, hall: (o.hall ?? 0.1) * (1.6 - v * 0.6) });
    const L = () => this.music!.leiter(), A = () => this.music!.akkordtoene();
    switch (name) {
      case 'cannon': {
        const k = this.dicht('cannon', t, 0.2); if (!k) return;
        const r = vol >= 1 ? 1.12 - this.gewicht * 0.34 : 1; // eigenes Schiff: je grösser, desto tiefer
        p(`kanone${eins(3)}`, 0.95 * k, { rate: r * z(0.97, 1.03), pan: z(-0.12, 0.12), hall: 0.2 });
        if (v > 0.35) { p(`kanone${eins(3)}`, 0.5 * k, { bei: z(0.06, 0.09), rate: r * z(1.03, 1.12), pan: -0.45, hall: 0.2 }); p(`kanone${eins(3)}`, 0.46 * k, { bei: z(0.14, 0.19), rate: r * z(0.9, 0.98), pan: 0.45, hall: 0.2 }); }
        if (v > 0.6) this.music.ducken(t, 0.72); break;
      }
      case 'splash': { const k = this.dicht('splash', t); if (k) p(`platsch${eins(3)}`, 0.78 * k, { rate: z(0.88, 1.14), pan: z(-0.4, 0.4), hall: 0.12 }); break; }
      case 'thud': { const k = this.dicht('thud', t); if (k) p(`koerper${eins(3)}`, 0.85 * k, { rate: z(0.9, 1.1), pan: z(-0.3, 0.3), hall: 0.1 }); break; } // Seewesen getroffen
      case 'hit': { const k = this.dicht('hit', t); if (k) { p(`treffer${eins(4)}`, 0.85 * k, { rate: z(0.88, 1.12), pan: z(-0.3, 0.3), hall: 0.14 }); if (v > 0.8) this.music.ducken(t, 0.85); } break; }
      case 'boom': { const k = this.dicht('boom', t); if (k) { p(`knall${eins(2)}`, 1 * k, { rate: z(0.94, 1.08), hall: 0.2 }); this.music.ducken(t, 0.65); } break; }
      case 'kill': { // Gegner versenkt: Explosion, dann ein kurzer Sieg in der Tonart des Lieds
        const k = this.dicht('kill', t, 0.5); if (!k) return; p(`knall${eins(2)}`, 0.95 * k, { rate: z(0.94, 1.06), hall: 0.2 }); this.music.ducken(t, 0.65);
        if (v > 0.45 && k === 1) { const l = L(); [0, 2, 4].forEach((q, i) => this.harfe(l[Math.min(q, l.length - 1)], t + 0.3 + i * 0.075, 0.42)); this.akkord(t + 0.32, 0.2, 0.7); } break;
      }
      case 'loot': { const l = L(); p(`muenzen${eins(3)}`, 0.26, { rate: z(0.92, 1.02), hall: 0.12 }); [0, 1, 2].forEach((q) => this.zupf(l[Math.min(l.length - 1, 2 + q * 2)], t + 0.06 + q * 0.075, 0.42)); this.harfe(l[0], t + 0.06, 0.34); break; }
      case 'thunder': p(`donner${eins(2)}`, 0.95, { rate: z(0.92, 1.05), dumpf: v < 0.9 ? 700 + 9000 * v * v : 0, hall: 0.12 }); if (v > 0.5) this.music.ducken(t, 0.6); break;
      case 'harpoon': p('harpune', 0.75, { rate: z(0.95, 1.06) }); break;
      case 'bite': p('biss', 0.8, { rate: z(0.9, 1.08) }); break;
      case 'spit': p('spucke', 0.55, { rate: z(0.88, 1.12) }); break;
      case 'zap': { const k = this.dicht('zap', t); if (k) p('blitz', 0.6 * k, { rate: z(0.92, 1.1) }); break; }
      case 'flame': p('flamme', 0.85, { rate: z(0.92, 1.04) }); break;
      case 'shield': p('schild', 0.6); break;
      case 'crit': { const k = this.dicht('crit', t); if (k) p('wucht', 0.7 * k, { rate: z(0.94, 1.06), hall: 0.2 }); break; }
      case 'sink': p('untergang', 0.95, { hall: 0.2 }); this.music.ducken(t, 0.3); break;
      case 'repair': for (let k = 0; k < 4; k++) p(`hammer${1 + (k % 2)}`, [0.55, 0.42, 0.5, 0.36][k], { bei: k * 0.17 + z(0, 0.015), rate: z(0.96, 1.05), pan: k % 2 ? 0.2 : -0.2 }); break;
      case 'craft': { p('amboss', 0.5, { hall: 0.2 }); const l = L(); this.harfe(l[2], t + 0.22, 0.34); this.zupf(l[4], t + 0.32, 0.34); break; }
      case 'ghost': p('geist', 0.75, { hall: 0.5 }); break;
      case 'horn': p('nebelhorn', 0.8, { hall: 0.4 }); this.music.ducken(t, 0.65); break;
      // Logbuch: Holz, Papier, Münzen
      case 'tab': p('tick', 0.5, { rate: z(0.95, 1.06), hall: 0.04 }); break;
      case 'coin': p(`muenzen${eins(3)}`, 0.5, { rate: z(0.92, 1.03), hall: 0.12 }); break;
      case 'open': p('buch_auf', 0.6, { hall: 0.05 }); break;
      case 'close': p('buch_zu', 0.65, { hall: 0.05 }); break;
      case 'deny': p('nein', 0.6, { hall: 0.05 }); break;
      // Kleine Fanfaren, immer in der Tonart der laufenden Musik
      case 'level': { const l = L(); l.slice(0, 8).forEach((m, i) => this.harfe(m, t + i * 0.055, (0.26 + i * 0.02) * v)); this.akkord(t + 0.42, 0.42 * v, 1.5); K.note('pauke', 36 + (A()[0] + 12) % 12, this.weg(0.35), t + 0.42, 1.6, 0.6 * v); this.zupf(l[l.length - 1], t + 0.5, 0.34 * v); this.music.ducken(t, 0.45); break; }
      case 'elite': { const l = L(); [0, 2, 3, 5, 7].forEach((q, i) => this.harfe(l[Math.min(q, l.length - 1)], t + i * 0.085, 0.36 * v)); K.spiel('glocke', this.fx, t + 0.1, { v: 0.3 * v, rate: 0.9, send: this.echo, hall: 0.35 }); this.akkord(t + 0.34, 0.26 * v, 1.1); break; }
      case 'wanted': [0, 1, 2].forEach((k) => K.spiel('glocke', this.fx, t + k * 0.72, { v: (0.6 - k * 0.1) * v, rate: 0.75, send: this.echo, hall: 0.4 })); this.akkord(t, 0.24 * v, 2.2, 43); break;
      case 'revenge': { const l = L(), w = this.weg(0.35); K.note('pauke', 38, w, t, 1.6, 0.8 * v); [[0, 0, 1], [0, 0.16, 1], [2, 0.32, 1], [4, 0.52, 5]].forEach(([q, d, n]) => { K.note('horn', l[q] - 12, w, t + d, 0.14 * n, 0.6 * v); K.note('horn', l[q], w, t + d, 0.14 * n, 0.3 * v); }); this.music.ducken(t, 0.35); break; }
    }
  }
}
