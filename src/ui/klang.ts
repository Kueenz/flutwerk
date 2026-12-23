// Tondatei des Spiels: eine MP3 mit allen Instrumenten und Effekten, gebaut von scripts/klang/bauen.py.
import karte from './klang-karte.json';

interface Eintrag { t: number; d: number; m?: number; a?: number; b?: number; g?: number }
const { _: { v: FASSUNG }, ...rest } = karte as unknown as Record<string, Eintrag> & { _: { v: string } };
const K = rest as Record<string, Eintrag>;
export type Instrument = 'harfe' | 'gitarre' | 'bass' | 'konz' | 'geige' | 'floete' | 'horn' | 'chor' | 'streich' | 'cello' | 'pauke' | 'kal';
const NOTEN: Record<string, [string, number][]> = {};
for (const [k, e] of Object.entries(K)) {
  const n = k.match(/^([a-z]+)(\d\d)$/); if (!n) continue;
  (NOTEN[n[1]] ??= []).push([k, e.m ?? Number(n[2])]);
}

export interface Abspiel { v?: number; rate?: number; pan?: number; dumpf?: number; send?: AudioNode; hall?: number }

let bytes: Promise<ArrayBuffer | null> | null = null;
/** Datei früh holen (noch vor der ersten Berührung), damit der erste Schuss schon klingt */
export function holen() {
  return bytes ??= (async () => {
    const eigen = (window as unknown as { __klang?: string }).__klang; // eingebettet (Einzeldatei ohne Server)
    if (eigen) return Uint8Array.from(atob(eigen), (c) => c.charCodeAt(0)).buffer;
    for (let i = 0; i < 3; i++) {
      try { const r = await fetch(`klang.mp3?v=${FASSUNG}`); if (r.ok) return await r.arrayBuffer(); } catch { /* gleich noch einmal */ }
      await new Promise((f) => setTimeout(f, 1500 * (i + 1)));
    }
    bytes = null; return null;
  })();
}

export class Klang {
  private buf: AudioBuffer | null = null;
  private null = 0;
  constructor(private ctx: BaseAudioContext) {}
  get bereit() { return !!this.buf; }

  async laden() {
    const b = await holen(); if (!b) return false;
    const buf = await this.ctx.decodeAudioData(b.slice(0));
    // Messpunkt suchen: Dekoder lassen am Anfang einer MP3 unterschiedlich viel Stille stehen
    const d = buf.getChannelData(0); let best = 0;
    for (let i = 0, n = Math.floor(buf.sampleRate * 0.24); i < n; i++) if (Math.abs(d[i]) > Math.abs(d[best])) best = i;
    this.null = best / buf.sampleRate; this.buf = buf; return true;
  }

  dauer(name: string) { return K[name]?.d ?? 0; }

  /** Klang einmal abspielen */
  spiel(name: string, out: AudioNode, t: number, { v = 1, rate = 1, pan = 0, dumpf = 0, send, hall = 0 }: Abspiel = {}) {
    const e = K[name]; if (!this.buf || !e || v <= 0.001) return;
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = this.buf; s.playbackRate.value = rate; g.gain.value = v;
    let end: AudioNode = s.connect(g);
    if (dumpf) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = dumpf; f.Q.value = 0.4; end = end.connect(f); }
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; end = end.connect(p); }
    end.connect(out);
    if (send && hall) { const h = c.createGain(); h.gain.value = hall; end.connect(h).connect(send); }
    s.start(t, this.null + e.t, e.d);
  }

  /** Instrumentennote: nächstliegende Aufnahme, passend gestimmt; lange Noten laufen in der Schleife weiter */
  note(ins: Instrument, m: number, out: AudioNode, t: number, dauer: number, v = 1, aus = 0.12) {
    const L = NOTEN[ins]; if (!this.buf || !L) return;
    let best = L[0]; for (const n of L) if (Math.abs(n[1] - m) < Math.abs(best[1] - m)) best = n;
    const e = K[best[0]], rate = Math.pow(2, (m - best[1]) / 12), c = this.ctx, s = c.createBufferSource(), g = c.createGain(), o = this.null + e.t;
    s.buffer = this.buf; s.playbackRate.value = rate;
    const ende = e.b ? t + dauer : Math.min(t + dauer, t + e.d / rate - aus);
    g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v, Math.max(t, ende)); g.gain.setTargetAtTime(0, Math.max(t, ende), aus / 3);
    if (e.b) { s.loop = true; s.loopStart = o + e.a!; s.loopEnd = o + e.b; }
    s.connect(g).connect(out); s.start(t, o); s.stop(Math.max(t, ende) + aus * 2);
  }
}

/** Hall aus gefiltertem Rauschen, hinten dunkler */
export function hallraum(ctx: BaseAudioContext, sek: number) {
  const n = Math.floor(ctx.sampleRate * sek), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch); let y = 0;
    for (let i = 0; i < n; i++) { const k = i / n, f = 0.55 * Math.pow(1 - k, 2) + 0.05; y += (Math.random() * 2 - 1 - y) * f; d[i] = y * Math.pow(1 - k, 2.8) * (i < 400 ? i / 400 : 1); }
  }
  return b;
}
