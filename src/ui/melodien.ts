// Eigene Melodien für Flutwerk, alle im 6/8-Takt (wiegt wie ein Schiff). Je 8 Takte A und 8 Takte B.
// Schreibweise wie ABC: C–B = eingestrichene Oktave, c–b = eine höher, ^ Kreuz, _ Be, z Pause, Zahl = Länge in Achteln.

export interface Stueck { name: string; art: 'ruhig' | 'munter' | 'nacht' | 'kampf'; ton: string; dur?: boolean; vz?: string; bpm: number; a: string; ac: string; b: string; bc: string }

export const STUECKE: Stueck[] = [
  { name: 'Auslaufen', art: 'ruhig', ton: 'D', bpm: 58,
    a: 'A3 d3 | B3 A2 G | A3 F2 G | A6 | A3 d3 | e3 d2 c | B2 c B2 G | A6', ac: 'Dm G Dm Am Dm C G Am',
    b: 'f3 e2 c | e3 d2 c | d3 B2 G | A6 | f3 e2 d | c3 e2 g | e2 d c2 e | d6', bc: 'F C G Dm Dm C Am Dm' },
  { name: 'Der Kutter tanzt', art: 'munter', ton: 'G', dur: true, bpm: 66,
    a: 'G2 B d2 B | c2 A F2 A | G2 B d2 e | d6 | g2 f d2 B | c2 d c2 A | B2 A G2 A | G6', ac: 'G F G G G F G G',
    b: 'e3 g3 | d3 B2 d | c2 d c2 A | B3 G3 | e2 f g2 e | d2 B G2 B | A2 c F2 A | G6', bc: 'C G F G C G F G' },
  { name: 'Hundewache', art: 'nacht', ton: 'A', bpm: 52,
    a: 'A6 | c4 A2 | G6 | B4 d2 | c3 e3 | f4 c2 | B3 ^G3 | A6', ac: 'Am F C G Am F E Am',
    b: 'a4 g2 | e6 | g4 d2 | e6 | c3 f3 | e3 c3 | B4 ^G2 | A6', bc: 'F C G Am F C E Am' },
  { name: 'Glimmerfischer', art: 'ruhig', ton: 'F', dur: true, vz: 'B-', bpm: 60,
    a: 'F2 A c2 d | d3 c2 B | A2 c A2 F | G6 | F2 A c2 f | d3 f2 d | c2 B G2 E | F6', ac: 'F Bb F C F Bb C F',
    b: 'f3 a3 | f3 d2 f | c3 A2 c | e3 c3 | f2 e d2 A | B3 d3 | c2 B G2 E | F6', bc: 'Dm Bb F C Dm Bb C F' },
  { name: 'Drei Faden Nebel', art: 'nacht', ton: 'D', bpm: 54,
    a: 'D3 A3 | d3 c2 A | B3 G2 B | A6 | f3 e2 d | e3 c2 G | B2 A G3 | A3 D3', ac: 'Dm Dm G Dm Dm C G Dm',
    b: 'c3 f3 | g3 e2 c | d3 B2 d | c3 A3 | A2 c f2 a | g3 e3 | ^c2 d e3 | d6', bc: 'F C G Am F C A Dm' },
  { name: 'Rum für den Klabauter', art: 'munter', ton: 'D', vz: 'B-', bpm: 68,
    a: 'd2 A F2 A | d2 e f2 d | e2 c G2 c | e2 f g2 e | f2 d A2 d | f2 d B2 d | ^c2 d e2 ^c | d6', ac: 'Dm Dm C C Dm Bb A Dm',
    b: 'a2 f c2 f | g2 e c2 e | d2 B G2 B | f2 d A3 | d2 f d2 B | c2 A F2 A | e2 d ^c2 A | d6', bc: 'F C Gm Dm Bb F A Dm' },
  { name: 'Lange Dünung', art: 'ruhig', ton: 'C', dur: true, bpm: 54,
    a: 'G3 c3 | e4 d2 | c3 A3 | G6 | c3 e3 | f3 d3 | d4 B2 | c6', ac: 'C C F C Am Dm G C',
    b: 'a4 f2 | g3 e3 | f4 d2 | e6 | c3 f3 | e3 g3 | d4 B2 | c6', bc: 'F C Dm Am F C G C' },
  { name: 'Bug im Wind', art: 'munter', ton: 'D', dur: true, vz: 'F+', bpm: 66,
    a: 'D2 F A2 d | c2 G E2 G | A2 d f2 d | e6 | g2 e d2 B | A2 d F2 A | G2 c e2 c | d6', ac: 'D C D Am G D C D',
    b: 'b2 g d2 g | a2 f d2 f | g2 e c2 e | f3 d3 | g2 b g2 d | f2 a f2 d | e2 d c2 G | d6', bc: 'G D C D G D C D' },
  { name: 'Am Riff vorbei', art: 'ruhig', ton: 'A', bpm: 60,
    a: 'e3 c2 A | d3 B2 G | A2 B c2 d | e6 | a3 g2 e | f3 c2 f | d2 e d2 B | A6', ac: 'Am G Am Em Am F G Am',
    b: 'g3 e2 g | d3 g3 | a3 f2 c | e6 | e2 g e2 c | B2 d G2 B | c2 A F2 A | A6', bc: 'C G F Am C G F Am' },
  { name: 'Ahoi, Leuchtfeuer', art: 'ruhig', ton: 'G', vz: 'B-E-', bpm: 58,
    a: 'G3 B2 d | g3 e3 | f3 c2 A | B3 G3 | e3 g2 e | d3 B2 d | c3 A2 F | G6', ac: 'Gm Eb F Gm Eb Bb F Gm',
    b: 'f3 d2 f | c3 f3 | e3 g3 | d6 | e3 c2 e | d3 B2 G | ^F2 A d2 c | B3 G3', bc: 'Bb F Eb Bb Cm Gm D Gm' },
  { name: 'Windstille', art: 'nacht', ton: 'D', bpm: 50,
    a: 'A6 | z3 B3 | A6 | z3 G3 | A4 c2 | G6 | E4 G2 | D6', ac: 'Dm G Dm C F C Am Dm',
    b: 'c6 | d4 B2 | A6 | c3 A3 | f6 | e4 c2 | B4 G2 | A6', bc: 'F G Dm Am F C G Dm' },
  { name: 'Kielwasser', art: 'munter', ton: 'E', vz: 'F+', bpm: 64,
    a: 'E2 G B2 e | d2 A F2 A | G2 c e2 g | d3 B3 | e2 g e2 B | c3 e3 | d2 e f2 d | e6', ac: 'Em D C G Em C D Em',
    b: 'g2 b g2 d | f2 a f2 d | e2 g e2 B | c3 G3 | A2 c e2 c | B2 e G2 B | A2 d F2 A | E6', bc: 'G D Em C Am Em D Em' },
  { name: 'Salz im Bart', art: 'ruhig', ton: 'D', bpm: 60,
    a: 'd e f a3 | g2 e c3 | f2 d A3 | B2 A G3 | A B c e3 | d2 c A3 | B A G B3 | A6', ac: 'Dm C Dm G Am Dm G Dm',
    b: 'a3 g f e | f3 d3 | g3 f e d | e3 c3 | f3 e d c | d3 A3 | c B A G3 | D6', bc: 'Dm Dm C C F Dm C Dm' },
  // --- Gefecht mit Bossen (und Trailer)
  { name: 'Breitseite', art: 'kampf', ton: 'D', vz: 'B-', bpm: 84,
    a: 'd3 A2 d | f2 e d3 | d3 B2 d | e2 f g3 | a3 f2 d | f2 g f2 d | e2 f e2 ^c | d6', ac: 'Dm Dm Bb C Dm Bb A Dm',
    b: 'f2 f a2 f | e2 e g2 e | d2 d g2 B | A6 | B2 d f2 d | a2 f c2 f | e2 ^c A2 ^c | d6', bc: 'F C Gm Dm Bb F A Dm' },
  { name: 'Unter schwarzen Segeln', art: 'kampf', ton: 'D', vz: 'B-', bpm: 80,
    a: 'D4 F2 | A6 | B4 A2 | F6 | G4 B2 | A4 F2 | E4 ^C2 | D6', ac: 'Dm Dm Bb F Gm Dm A Dm',
    b: 'd4 f2 | e6 | f4 c2 | d3 A3 | g4 d2 | f4 d2 | e3 ^c3 | d6', bc: 'Bb C F Dm Gm Dm A Dm' },
  { name: 'Enterhaken', art: 'kampf', ton: 'D', bpm: 84,
    a: 'A2 A d2 A | G2 G c2 G | F2 A d2 f | e3 c3 | f2 e d2 A | c2 d e2 g | d2 B G2 B | d6', ac: 'Dm C Dm Am Dm C G Dm',
    b: 'f3 c2 f | e3 c2 e | d3 B2 d | a6 | a2 g f2 c | e2 g e2 c | B2 d g2 d | d6', bc: 'F C G Dm F C G Dm' },
  { name: 'Sturmfahrt', art: 'kampf', ton: 'A', bpm: 84,
    a: 'e3 c2 e | d2 B G3 | c2 d e2 c | B3 ^G3 | a2 g e2 c | f2 e c2 A | B2 c B2 ^G | A6', ac: 'Am G Am E Am F E Am',
    b: 'c3 f3 | B3 e3 | A3 d3 | ^G3 B3 | c2 e a2 e | f2 a f2 c | e2 d B2 ^G | A6', bc: 'F Em Dm E Am F E Am' },
];

export interface Note { at: number; len: number; m: number }
export interface Akkord { pc: number; moll: boolean }
const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export const akkord = (s: string): Akkord => ({ pc: (PC[s[0]] + (s[1] === 'b' ? 11 : s[1] === '#' ? 1 : 0)) % 12, moll: s.endsWith('m') });
export const dreiklang = (a: Akkord) => [a.pc, (a.pc + (a.moll ? 3 : 4)) % 12, (a.pc + 7) % 12];
export const grundton = (s: string) => PC[s[0]];

/** Takte einer Melodie als Notenliste (at/len in Achteln, m = MIDI) */
export function takte(text: string, vz = ''): Note[][] {
  const sig: Record<string, number> = {};
  for (const [, n, s] of vz.matchAll(/([A-G])([+-])/g)) sig[n] = s === '+' ? 1 : -1;
  return text.split('|').map((bar) => {
    let at = 0; const out: Note[] = [];
    for (const [, acc, n, l] of bar.matchAll(/([_^=]?)([A-Ga-gz])(\d*)/g)) {
      const len = Number(l || 1), N = n.toUpperCase();
      if (n !== 'z') out.push({ at, len, m: 60 + PC[N] + (n === N ? 0 : 12) + (acc === '^' ? 1 : acc === '_' ? -1 : acc === '=' ? 0 : sig[N] ?? 0) });
      at += len;
    }
    return out;
  });
}
