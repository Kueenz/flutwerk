// Bordkapelle: spielt eigene Piratenlieder (melodien.ts) mit Gitarre, Harfe, Konzertina, Flöte und Geige.
// Damit das stundenlang angenehm bleibt: Melodie nur rund ein Drittel der Zeit, sonst Gitarre, Harfe, Luft und Meer,
// jedes Lied erst wieder, wenn alle dran waren, jedes Mal andere Instrumente und andere Tonlage.
// Kleine Gefechte legen nur Trommeln und Celli darunter; eigene Kampfmusik gibt es nur bei Bossen.
import { type Klang, type Instrument } from './klang';
import { STUECKE, takte, akkord, dreiklang, grundton, type Akkord, type Note, type Stueck } from './melodien';

type Begleitung = 'keine' | 'tropfen' | 'zupf' | 'schlag' | 'harfe';
interface Takt {
  ch: Akkord; bpm: number; ton: number; dur: boolean; mel?: Note[]; lead?: Instrument; okt?: number; v?: number; zweite?: Instrument;
  begl: Begleitung; muster: number; pad: number; bass: number; trommel: number; perlen?: boolean; kampf?: boolean; fuell?: boolean; ende?: boolean;
}
const ZUPF = [[0, 1, 2, 3, 2, 1], [0, 2, 3, 1, 3, 2], [0, -1, 2, 3, -1, 2], [0, 1, 3, 2, 3, 1]];
// Rahmentrommel im 6/8: klare Schläge und viele leise Geisterschläge
const RAHMEN = [[1, 0, 0.18, 0.55, 0.16, 0.3], [0.9, 0.15, 0.3, 0, 0.5, 0.2]];
const GEIST = [[0, 0.3, 0, 0.2, 0, 0.34], [0, 0.18, 0.3, 0.75, 0, 0.26]];
const LEAD_V: Partial<Record<Instrument, number>> = { konz: 0.8, geige: 0.74, floete: 0.92, harfe: 1.1, horn: 1.0 };

export class Music {
  private bus: GainNode; private duck: GainNode; private pegel: GainNode; private kanal: Record<string, AudioNode> = {}; private schlag: GainNode; private hall: GainNode;
  private timer = 0; private plan: Takt[] = []; private takt: Takt | null = null; private achtel = 6; private next = 0;
  private kampf = 0; private stufe = 0; private night = 0; private beutel: Stueck[] = []; private zuletzt = ''; private gespielt: string[] = []; private war = false; private nLied = 0;
  on = true;
  /** austauschbar, damit Prüfläufe wiederholbar sind */
  rnd: () => number = Math.random;

  constructor(private ctx: BaseAudioContext, out: AudioNode, raum: AudioNode, private klang: Klang) {
    const g = (v: number) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    this.bus = g(0); this.duck = g(1); this.pegel = g(1); this.bus.connect(this.pegel).connect(this.duck).connect(out);
    this.hall = g(0); this.hall.connect(raum);
    this.schlag = g(0); this.schlag.connect(this.bus);
    // Platz auf der Bühne: links Gitarre, rechts Harfe, Melodie leicht versetzt in der Mitte
    const kanal = (k: string, pan: number, hall: number, ziel: AudioNode = this.bus) => {
      const e = g(1), p = ctx.createStereoPanner(), s = g(hall); p.pan.value = pan; e.connect(p).connect(ziel); p.connect(s).connect(this.hall); this.kanal[k] = e;
    };
    kanal('gitarre', -0.32, 0.22); kanal('harfe', 0.34, 0.4); kanal('bass', 0, 0.04); kanal('lead', 0.08, 0.36); kanal('zwei', -0.16, 0.42);
    kanal('pad', 0, 0.55); kanal('cello', -0.1, 0.22, this.schlag); kanal('trommel', 0.06, 0.24, this.schlag); kanal('leise', 0.12, 0.2); kanal('gross', 0, 0.3);
  }

  start() {
    if (this.timer) return;
    this.next = this.ctx.currentTime + 0.3; this.setOn(this.on);
    this.timer = window.setInterval(() => {
      const t = this.ctx.currentTime; if (!this.klang.bereit) { this.next = t + 0.2; return; }
      if (this.next < t - 0.1) this.next = t + 0.05; // Tab war eingefroren: nicht alles nachholen
      this.spiele(t + (document.hidden ? 1.8 : 0.35));
    }, 70);
  }
  setOn(on: boolean) { this.on = on; for (const g of [this.bus, this.hall]) g.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, on ? 0.8 : 0.3); }

  /** Kampf: 0 Ruhe, 1 Gefecht, 2 Boss. Nacht 0..1. Wird fünfmal pro Sekunde gerufen */
  update(kampf: number, night: number, t = this.ctx.currentTime) {
    this.night = night; this.stufe = kampf;
    const ziel = Math.min(1, kampf); this.kampf += (ziel - this.kampf) * (ziel > this.kampf ? 0.12 : 0.03); // rasch da, langsam weg
    this.schlag.gain.setTargetAtTime(this.takt?.kampf ? 1 : this.kampf * 0.62, t, 0.4);
  }

  /** Musik kurz zurücknehmen, damit ein Knall Platz hat */
  ducken(t: number, k = 0.5) { const g = this.duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(k, t, 0.02); g.setTargetAtTime(1, t + 0.22, 0.45); }

  /** Töne, die gerade zu Lied und Akkord passen (tief nach hoch) – für Klänge beim Einsammeln */
  leiter(): number[] {
    const T = this.takt, ton = T?.ton ?? 2, dur = T?.dur ?? false, ch = dreiklang(T?.ch ?? { pc: 2, moll: true });
    const ok = (dur ? [0, 2, 4, 7, 9] : [0, 3, 5, 7, 10]).map((i) => (ton + i) % 12).filter((p) => ch.includes(p) || !ch.some((c) => (p - c + 12) % 12 === 1 || (c - p + 12) % 12 === 1));
    const out: number[] = []; for (let m = 64; m <= 84; m++) if (ok.includes(m % 12)) out.push(m); return out;
  }
  akkordtoene() { return dreiklang(this.takt?.ch ?? { pc: 2, moll: true }); }

  // ------------------------------------------------------------- Ablauf
  private zug() {
    const art = this.stufe >= 2 ? 'kampf' : this.night > 0.6 ? 'nacht' : 'tag';
    const passt = (s: Stueck) => (art === 'kampf' ? s.art === 'kampf' : s.art !== 'kampf' && (art !== 'nacht' || s.art !== 'munter'));
    let i = this.beutel.findIndex(passt);
    if (i < 0) { // Beutel neu füllen und mischen; die zuletzt gespielten Lieder kommen erst in der zweiten Hälfte wieder
      const neu = STUECKE.filter((s) => passt(s) && !this.beutel.includes(s));
      for (let k = neu.length - 1; k > 0; k--) { const j = Math.floor(this.rnd() * (k + 1)); [neu[k], neu[j]] = [neu[j], neu[k]]; }
      const frisch = this.gespielt.slice(-Math.floor(neu.length / 2)), alt = neu.filter((s) => frisch.includes(s.name)).sort((a, b) => frisch.indexOf(a.name) - frisch.indexOf(b.name));
      this.beutel.push(...neu.filter((s) => !frisch.includes(s.name)), ...alt); i = this.beutel.findIndex(passt);
    }
    const s = this.beutel.splice(i, 1)[0]; this.zuletzt = s.name; this.gespielt.push(s.name); if (this.gespielt.length > 12) this.gespielt.shift(); return s;
  }
  private aus<T>(a: T[]) { return a[Math.floor(this.rnd() * a.length)]; }

  /** ein ganzer Abschnitt: Vorspiel, Lied, Nachspiel, Luft */
  private komponiere() {
    const s = this.zug(), nacht = this.night > 0.6, A = takte(s.a, s.vz), B = takte(s.b, s.vz), aC = s.ac.split(' ').map(akkord), bC = s.bc.split(' ').map(akkord);
    if (s.art === 'kampf') return this.kampfplan(s, A, B, aC, bC);
    // Tonlage wechselt von Lied zu Lied, bleibt aber im bequemen Bereich
    const alle = [...A, ...B].flat().map((n) => n.m), hoch = Math.max(...alle), tief = Math.min(...alle);
    const tr = this.aus([-3, -2, 0, 0, 2, 3].filter((k) => hoch + k <= 82 && tief + k >= 59).concat(hoch > 82 ? [-2] : []));
    const um = (c: Akkord): Akkord => ({ pc: (c.pc + tr + 12) % 12, moll: c.moll }), mel = (T: Note[][], i: number) => T[i].map((n) => ({ ...n, m: n.m + tr }));
    const grund = { bpm: s.bpm * (nacht ? 0.88 : 0.94), ton: (grundton(s.ton) + tr + 12) % 12, dur: !!s.dur };
    const leads: Instrument[] = nacht ? ['harfe', 'harfe', 'floete'] : s.art === 'munter' ? ['konz', 'floete', 'harfe'] : ['harfe', 'harfe', 'floete', 'floete', 'geige', 'konz'];
    const l1 = this.aus(leads), l2 = this.aus(leads.filter((l) => l !== l1));
    const b1 = this.aus<Begleitung>(l1 === 'harfe' ? ['zupf'] : nacht ? ['harfe', 'zupf'] : ['zupf', 'zupf', 'harfe']), mu = Math.floor(this.rnd() * ZUPF.length), mu2 = (mu + 1 + Math.floor(this.rnd() * 3)) % ZUPF.length;
    const T = (ch: Akkord, x: Partial<Takt>): Takt => ({ ...grund, ch: um(ch), begl: b1, muster: mu, pad: 0, bass: 0, trommel: 0, ...x });
    // Vorspiel
    for (let i = 0; i < 4; i++) this.plan.push(T(aC[[0, 1, 0, 7][i]], { bass: i > 1 ? 0.7 : 0 }));
    // Lied in wechselndem Aufbau, damit es nie gleich abläuft. Strich = Zwischenspiel ohne Melodie: Gitarre oder Harfe allein
    const bau = this.aus(nacht ? ['A-B-', 'A-A-', 'A--B'] : ['A-B-A', 'A-BA-', 'AB-A-', 'A-A-B', 'A--B-']), b2: Begleitung = b1 === 'zupf' ? 'harfe' : 'zupf'; let nA = 0, nB = 0;
    [...bau].forEach((teil, k) => {
      if (teil === '-') { for (let i = 0; i < 8; i++) this.plan.push(T(aC[i], { begl: b2, muster: mu2, pad: 0.35, bass: i % 2 ? 0 : 0.8, perlen: b2 === 'zupf' })); return; }
      const a = teil === 'A', n = a ? nA++ : nB++, voll = k === bau.length - 1 && !nacht;
      for (let i = 0; i < 8; i++) this.plan.push(T((a ? aC : bC)[i], { mel: mel(a ? A : B, i), lead: (a ? n > 0 : !n) ? l2 : l1, muster: a ? mu : mu2,
        pad: voll ? 0.65 : 0.4, bass: 0.9, trommel: s.art === 'munter' && voll ? 0.4 : 0, zweite: voll ? 'streich' : undefined }));
    });
    // Nachspiel und Luft: Akkorde verklingen, einzelne Harfentöne, dann hört man das Meer
    for (let i = 0; i < 4; i++) this.plan.push(T(aC[[0, 1, 0, 7][i]], { bass: i < 2 ? 0.6 : 0, pad: 0.4 - i * 0.1, begl: i < 3 ? b1 : 'tropfen', muster: 2 }));
    const luft = 10 + Math.floor(this.rnd() * 8) + (this.nLied++ % 3 === 2 ? 6 : 0); // rund 25 bis 55 Sekunden
    for (let i = 0; i < luft; i++) this.plan.push(T(aC[[0, 0, 1, 1, 0, 0, 3, 7][i % 8]], { begl: this.rnd() < 0.35 ? 'tropfen' : 'keine', pad: i % 8 < 2 ? 0.3 : 0 }));
  }

  private kampfplan(s: Stueck, A: Note[][], B: Note[][], aC: Akkord[], bC: Akkord[]) {
    const T = (ch: Akkord, x: Partial<Takt>): Takt => ({ ch, bpm: s.bpm, ton: grundton(s.ton), dur: false, begl: 'keine', muster: 0, pad: 0.7, bass: 1, trommel: 1, kampf: true, ...x });
    if (!this.war) for (let i = 0; i < 2; i++) this.plan.push(T(aC[0], { pad: 0.5, trommel: 0.7, fuell: i === 1 }));
    for (const [k, teil] of ['A', 'B', 'A', 'B'].entries()) for (let i = 0; i < 8; i++) this.plan.push(T((teil === 'A' ? aC : bC)[i], { mel: (teil === 'A' ? A : B)[i], lead: k % 2 ? 'horn' : 'geige', zweite: k > 1 ? 'chor' : 'horn', okt: k % 2 ? -12 : 0, pad: k > 1 ? 1.1 : 0.8, fuell: i === 7 }));
  }

  /** Trailer: Thema sofort mit voller Kraft, Kadenz auf den Schlussbildschirm (endTakt), dort klingt der Schlussakkord aus */
  trailer(name: string, endTakt: number, ruhig = false) {
    const s = STUECKE.find((q) => q.name === name)!, A = takte(s.a, s.vz), B = takte(s.b, s.vz), C = s.ac.split(' ').map(akkord), D = s.bc.split(' ').map(akkord), n = endTakt;
    const reihe = [...A.map((m, i) => ({ m, c: C[i], b: false })), ...B.map((m, i) => ({ m, c: D[i], b: true }))], schluss = reihe.slice(14, 15);
    const lauf = [...reihe.slice(0, n - 1), ...schluss]; // vorletzter Takt der Melodie führt auf den Schluss
    this.plan = lauf.map((x, i) => ({ ch: x.c, bpm: 84, ton: grundton(s.ton), dur: !!s.dur, mel: x.m, lead: ruhig ? (x.b ? 'geige' : 'konz') : x.b ? 'horn' : 'geige', okt: !ruhig && x.b ? -12 : 0,
      zweite: ruhig ? (i > 3 ? 'streich' : undefined) : i > 3 ? 'chor' : 'horn', begl: ruhig ? 'schlag' : 'keine', muster: 0, pad: ruhig ? 0.5 : 0.95, bass: 1, trommel: 1, kampf: true, fuell: i === n - 1 || i === 3, v: 1 } as Takt));
    const t = reihe[15]; this.plan.push({ ...this.plan[0], ch: t.c, mel: [{ at: 0, len: 6, m: t.m[0].m }], trommel: 0, ende: true, zweite: 'chor' });
    for (let i = 0; i < 6; i++) this.plan.push({ ...this.plan[0], ch: i % 2 ? reihe[6].c : t.c, mel: undefined, begl: 'harfe', muster: i % 2, trommel: 0, pad: 0.8, bass: 0.7, zweite: undefined, ende: true }); // Harfe trägt den Schlussbildschirm
    this.kampf = 1; this.stufe = 2; this.war = true; this.achtel = 6; this.takt = null; this.schlag.gain.setValueAtTime(1, 0);
    for (const g of [this.bus, this.hall]) { g.gain.cancelScheduledValues(0); g.gain.setValueAtTime(1, 0); }
  }

  /** alles bis zum Zeitpunkt „bis“ einplanen */
  spiele(bis: number) {
    while (this.next < bis) {
      if (this.achtel >= 6) {
        this.achtel = 0;
        // Boss kommt oder geht: das laufende Lied am Taktende verlassen
        const boss = this.stufe >= 2; if (boss !== this.war) { this.plan = []; if (!boss) this.plan.push(...this.ausklang()); }
        if (!this.plan.length) this.komponiere();
        this.war = boss;
        // kleines Gefecht mitten in der Stille: nicht warten, bis das nächste Lied anfängt
        if (this.kampf > 0.4 && !boss) while (this.plan.length > 1 && this.plan[0].pad === 0 && !this.plan[0].mel && this.plan[0].begl === 'keine') this.plan.shift();
        this.takt = this.plan.shift()!;
      }
      const T = this.takt!, e = 60 / (T.bpm * (T.kampf ? 1 : 1 + this.kampf * 0.05)) / 3, i = this.achtel;
      const wiege = T.kampf ? [0, 0.03, 0][i % 3] : [0, 0.07, 0.02][i % 3]; // leichtes Schaukeln statt Metronom
      this.schritt(T, i, this.next + wiege * e, e); this.next += e; this.achtel++;
    }
  }
  private ausklang(): Takt[] {
    const T = this.takt; if (!T) return [];
    const c = { ...T, mel: undefined, kampf: false, trommel: 0, fuell: false, zweite: undefined, bpm: 60, ch: { pc: T.ton, moll: !T.dur } };
    return [{ ...c, begl: 'harfe', pad: 0.8, bass: 1, muster: 0 }, { ...c, begl: 'tropfen', pad: 0.5, bass: 0 }, { ...c, begl: 'tropfen', pad: 0.3, bass: 0 }, { ...c, begl: 'keine', pad: 0, bass: 0 }];
  }

  private schritt(T: Takt, i: number, t: number, e: number) {
    const K = this.kanal, k = this.klang, h = (v: number) => v * (0.86 + this.rnd() * 0.28), n = (ins: Instrument, m: number, ka: string, t0: number, d: number, v: number, aus?: number) => k.note(ins, m, K[ka], t0, d, v, aus);
    const tri = dreiklang(T.ch), bei = (pc: number, ab: number) => ab + ((pc - ab) % 12 + 12) % 12, bas = bei(tri[0], 36);
    if (i === 0) this.pegel.gain.setTargetAtTime(T.kampf ? 1.35 : 1, t, T.kampf ? 0.05 : 0.8); // Bossmusik darf lauter sein
    // Klangteppich
    if (i === 0 && T.pad > 0.02) for (const pc of tri) n('streich', bei(pc, T.kampf ? 50 : 53), 'pad', t, e * 5.9, T.pad * (T.kampf ? 0.34 : 0.17), T.kampf ? 0.5 : 1.3);
    if (T.kampf && T.zweite === 'chor' && i === 0) for (const pc of tri.slice(0, 2)) n('chor', bei(pc, 48), 'pad', t, e * (T.ende ? 9 : 5.8), 0.42, 0.6);
    // Bass
    if (T.bass && i === 0) n('bass', bas, 'bass', t, e * (T.kampf ? 2 : 4.6), h(T.bass * (T.kampf ? 0.72 : 0.42)), 0.25);
    if (T.bass && i === 3 && !T.ende) n('bass', T.kampf || this.rnd() < 0.4 ? bei(tri[2], 36) - (bei(tri[2], 36) > 45 ? 12 : 0) : bas, 'bass', t, e * 2.6, h(T.bass * (T.kampf ? 0.42 : 0.28)), 0.2);
    // Begleitung
    const st = [bei(tri[0], T.begl === 'harfe' ? 50 : 45), 0, 0, 0]; for (let q = 1; q < 4; q++) { let m = st[q - 1] + (q === 1 ? 5 : 2); while (!tri.includes(m % 12)) m++; st[q] = m; } // Grundton, dann weite Lage
    if (T.begl === 'zupf') { const p = ZUPF[T.muster][i]; if (p >= 0) n('gitarre', st[p], 'gitarre', t + this.rnd() * 0.012, e * (i === 0 ? 5 : 3), h(i === 0 ? 0.46 : i === 3 ? 0.36 : 0.28), 0.35); }
    if (T.begl === 'harfe') { const p = ZUPF[T.muster][i]; if (p >= 0) n('harfe', st[p], 'harfe', t + this.rnd() * 0.012, 2.4, h(i === 0 ? 0.42 : 0.28) * (T.kampf ? 1.7 : 1), 0.5); }
    if (T.begl === 'schlag') { if (i === 0) n('gitarre', st[0], 'gitarre', t, e * 3, h(0.42), 0.25); if (i === 2 || i === 3 || i === 5) st.slice(1).forEach((m, q) => n('gitarre', m, 'gitarre', t + (i === 5 ? 2 - q : q) * 0.014, e * 1.4, h(i === 3 ? 0.3 : 0.18), 0.12)); }
    if ((T.begl === 'tropfen' || T.perlen) && (i === 0 || i === 3) && this.rnd() < (T.perlen ? 0.3 : i ? 0.35 : 0.8)) { const L = this.leiter(); n('harfe', L[Math.floor(this.rnd() * Math.min(8, L.length))] - (this.night > 0.6 ? 12 : 0), 'harfe', t + this.rnd() * 0.05, 2.6, h(0.32), 0.7); }
    // Melodie mit Atem, kleinen Verzierungen und zweiter Stimme
    for (const q of T.mel ?? []) if (q.at === i) {
      const l = T.lead!, m = q.m + (T.okt ?? 0), v = (LEAD_V[l] ?? 0.5) * (T.kampf ? 1.25 : 0.72) * (T.v ?? 1) * (i === 0 ? 1.05 : i === 3 ? 0.98 : 0.86), d = l === 'harfe' ? Math.max(2, q.len * e) : q.len * e * (q.len === 1 ? 0.88 : 0.96);
      let vor = 0; // Vorschlag: kurze Note darüber, wie bei Fiddle und Konzertina üblich
      if (q.len >= 3 && l !== 'harfe' && l !== 'horn' && !T.ende && this.rnd() < (T.kampf ? 0.22 : 0.1)) { const L = this.leiter(), o = L.find((x) => x > q.m) ?? q.m + 2; if (o - q.m <= 4) { vor = 0.055; n(l, o, 'lead', t, 0.05, v * 0.55, 0.03); } }
      n(l, m, 'lead', t + vor + this.rnd() * 0.01, T.ende ? e * 8 : d, h(v), l === 'harfe' ? 0.6 : T.ende ? 1.2 : 0.14);
      if (T.kampf && l === 'geige') n('horn', m - 12, 'zwei', t, d, h(0.5), 0.15);
      else if (T.kampf && l === 'horn') n('geige', q.m, 'zwei', t, d, h(0.4), 0.15);
      else if (T.zweite && q.len >= 2) { let u = m - 3; while (!tri.includes(((u % 12) + 12) % 12)) u--; n(T.zweite, u, 'zwei', t + 0.01, d, h(T.kampf ? 0.4 : 0.26), 0.2); }
    }
    // leises Schlagwerk im Lied
    if (T.trommel && !T.kampf) {
      const r = RAHMEN[T.muster % 2][i]; if (r) k.spiel(i % 3 ? 'rand' : 'rahmen', K.leise, t, { v: h(r * T.trommel * 0.34), rate: 0.96 + this.rnd() * 0.06 });
      k.spiel(i % 2 ? 'schuettel2' : 'schuettel', K.leise, t, { v: h((i % 3 ? 0.045 : 0.08) * T.trommel) });
    }
    // Gefecht: Trommeln und Celli liegen immer bereit, hörbar macht sie erst die Kampfstufe
    if (this.kampf > 0.04 || T.kampf) {
      const mu = T.muster % 2, r = RAHMEN[mu][i], g = GEIST[mu][i];
      if (!T.ende) {
        if (r) k.spiel(i % 3 ? 'rahmen2' : 'rahmen', K.trommel, t, { v: h(r * (T.kampf ? 0.66 : 0.95)), rate: 0.86 + this.rnd() * 0.05 });
        if (g) k.spiel(this.rnd() < 0.5 ? 'snare' : 'snare2', K.trommel, t, { v: h(g * (T.kampf ? 0.45 : 0.36)) });
        if (T.kampf || i % 3 !== 1) n('cello', (i === 2 || i === 5 ? bei(tri[2], 38) : bei(tri[0], 38)) - (bei(tri[0], 38) > 46 ? 12 : 0), 'cello', t, e * 0.8, h((i % 3 ? 0.6 : 0.95) * (T.kampf ? 1.2 : 0.95)), 0.08);
      }
      if (T.kampf) {
        if (i === 0 && (!T.ende || T.mel)) { k.spiel('gross', K.gross, t, { v: T.ende ? 0.85 : h(0.62) }); n('pauke', bei(tri[0], 38) > 48 ? bei(tri[0], 38) - 12 : bei(tri[0], 38), 'gross', t, 1.5, T.ende ? 0.9 : h(0.6), 0.4); }
        if (i === 3 && !T.ende) k.spiel('gross', K.gross, t, { v: h(0.36), rate: 1.12 });
        if (T.fuell && i >= 3) for (let q = 0; q < 2; q++) { k.spiel('snare', K.trommel, t + q * e / 2, { v: 0.2 + (i - 3) * 0.12 + q * 0.05 }); n('pauke', bei(tri[0], 41), 'gross', t + q * e / 2, 0.6, 0.18 + (i - 3) * 0.12, 0.2); }
        if (T.fuell && i === 0) k.spiel('becken', K.gross, t, { v: 0.3, rate: 2 / (6 * e) }); // Beckenwirbel, Höhepunkt auf dem nächsten Takt
      }
    }
  }
}
