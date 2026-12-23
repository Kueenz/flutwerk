// Angriffe mit Ansage (gemeinsam für Spiel und Server): Zone wird auf dem Wasser markiert, dann schlägt es ein.
// Wer rechtzeitig Kurs oder Fahrt ändert, bleibt heil.

/** Markierung: Kreis (c) oder Kegel (k). x/z = Mitte bzw. Spitze, r = Radius bzw. Länge, h/a = Richtung und halber Öffnungswinkel */
export interface Mark { s: 'c' | 'k'; x: number; z: number; r: number; h: number; a: number; dur: number; fx: 'blitz' | 'glut' | 'moerser' }

const R2 = (v: number) => Math.round(v * 100) / 100;
const circle = (x: number, z: number, r: number, dur: number, fx: Mark['fx']): Mark => ({ s: 'c', x: R2(x), z: R2(z), r, h: 0, a: 0, dur, fx });

/** Trifft die Markierung ein Schiff? Es zählt die Schiffsmitte (plus halbe Breite) – grosse Schiffe werden nicht bestraft */
export function markHits(m: Mark, x: number, z: number, hb: number) {
  const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz);
  if (m.s === 'c') return d <= m.r + hb;
  if (d > m.r + hb) return false;
  const da = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - m.h), Math.cos(Math.atan2(dx, dz) - m.h)));
  return da <= m.a + Math.atan2(hb, Math.max(2, d));
}

interface Tgt { x: number; z: number; vx: number; vz: number }

/** Sturmrochen: Blitz dorthin, wo das Schiff bei gleichem Kurs sein wird. Seltene Tiere setzen drei Blitze hintereinander */
export const RAY = { hp: 1100, xp: 175, gold: [80, 130] as [number, number], level: 5, r: 4.5, big: 1.4, sense: [40, 115] as [number, number], reach: 46, wind: 1.25, radius: 8, dmg: 380, cd: [4.4, 1.8] as [number, number], speed: 13 };
export function rayMarks(p: Tgt, strong: boolean): Mark[] {
  const at = (t: number) => circle(p.x + p.vx * t, p.z + p.vz * t, RAY.radius, t, 'blitz');
  return strong ? [at(RAY.wind), at(RAY.wind + 0.55), at(RAY.wind + 1.1)] : [at(RAY.wind)];
}

/** Glutdrache: bäumt sich auf und speit einen Feuerkegel in die Richtung, in die er schaut (drei Schübe) */
export const DRAKE = { hp: 2000, xp: 300, gold: [150, 230] as [number, number], level: 7, r: 4.8, big: 1.45, sense: [36, 110] as [number, number], reach: 30, wind: 1.15, len: 36, half: 0.42, breath: 1.1, ticks: 3, dmg: 200, cd: [4.6, 1.6] as [number, number], speed: 9.5, gap: 2.45, chain: 11 };
export const drakeMark = (x: number, z: number, h: number): Mark => ({ s: 'k', x: R2(x + Math.sin(h) * 3.5), z: R2(z + Math.cos(h) * 3.5), r: DRAKE.len, h: R2(h), a: DRAKE.half, dur: DRAKE.wind, fx: 'glut' });

/** Bosse ab Stufe 14: Sperrfeuer – ein Einschlag auf dem Kurs, die anderen rundherum. Unter halbem Rumpf dichter */
export const BARRAGE = { level: 14, reach: 85, cd: 9, radius: 7, dmg: 200 };
export function barrageMarks(p: Tgt, R: () => number, rage: boolean, fx: Mark['fx']): Mark[] {
  const n = rage ? 8 : 5, out: Mark[] = [];
  for (let i = 0; i < n; i++) {
    const t = 1.5 + i * 0.16, a = R() * Math.PI * 2, d = i === 0 ? 0 : 7 + R() * 17;
    out.push(circle(p.x + p.vx * t + Math.cos(a) * d, p.z + p.vz * t + Math.sin(a) * d, BARRAGE.radius, t, fx));
  }
  return out;
}
/** Einschlagsart der Bosse je Seegebiet */
export const bossFx = (zone: string): Mark['fx'] => (zone === 'schwefel' || zone === 'glut' ? 'glut' : zone === 'mahlstrom' || zone === 'sternen' || zone === 'nebel' ? 'blitz' : 'moerser');
/** Leibwache der Bosse: je nach Stufe grössere Schiffe */
export const escortDesign = (level: number) => (level >= 50 ? 'leviathan' : level >= 40 ? 'panzerkreuzer' : level >= 24 ? 'dampffregatte' : level >= 14 ? 'fregatte' : 'kutter') as 'leviathan' | 'panzerkreuzer' | 'dampffregatte' | 'fregatte' | 'kutter';
