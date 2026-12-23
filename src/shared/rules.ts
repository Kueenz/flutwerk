// Gemeinsame Regeln für Client und Server (ohne three.js): Schiffsmasse, Hafen, Feuerwinkel, Vorhalt, Treffer.
import { zone, ZoneDef, safeAt } from '../world/zones';

export type ShipKind = 'floss' | 'kutter' | 'schoner' | 'fregatte' | 'panzerbarke' | 'sturmvogel' | 'flutbrecher' | 'glimmerklipper' | 'irrlicht' | 'nebelgaleone' | 'nebelkaiserin' | 'schillerschoner' | 'kalmarjaeger'
  | 'dampffregatte' | 'panzerkreuzer' | 'leviathan' | 'glimmertitan' | 'sturmrufer' | 'drachenboot' | 'glutbrecher' | 'sternenkoloss';
export type ShotAmmo = 'iron' | 'fire' | 'acid' | 'lime' | 'frost' | 'chain';

/** halbe Breite und halbe Länge je Schiffsklasse (B/2 und L/2 der 3D-Baupläne in world/ship.ts) */
export const SHIP_DIMS: Record<ShipKind, { hb: number; hl: number }> = {
  floss: { hb: 1.9, hl: 3.75 },
  kutter: { hb: 2.2, hl: 6.0 },
  schoner: { hb: 2.0, hl: 6.75 },
  fregatte: { hb: 2.6, hl: 8.0 },
  panzerbarke: { hb: 2.8, hl: 7.25 },
  sturmvogel: { hb: 2.15, hl: 7.5 },
  flutbrecher: { hb: 3.0, hl: 9.0 },
  glimmerklipper: { hb: 2.0, hl: 8.25 },
  irrlicht: { hb: 2.15, hl: 6.5 },
  nebelgaleone: { hb: 3.3, hl: 10.5 },
  nebelkaiserin: { hb: 4.1, hl: 14.0 },
  schillerschoner: { hb: 2.1, hl: 7.25 },
  kalmarjaeger: { hb: 2.9, hl: 8.5 },
  dampffregatte: { hb: 3.2, hl: 11.0 },
  panzerkreuzer: { hb: 3.7, hl: 13.5 },
  leviathan: { hb: 4.3, hl: 16.5 },
  glimmertitan: { hb: 5.0, hl: 20.0 },
  sturmrufer: { hb: 2.7, hl: 9.5 },
  drachenboot: { hb: 3.1, hl: 12.0 },
  glutbrecher: { hb: 5.6, hl: 22.5 },
  sternenkoloss: { hb: 6.2, hl: 25.5 },
};

/** Sicherer Bereich: Hafen bzw. Ankerplatz der Zone und alle Aussenposten (kein PvP, Gegner greifen nicht an) */
export const inSafe = (x: number, z: number, zn: ZoneDef = zone()) => safeAt(zn, x, z) !== null;

/** Neulingsschutz: wer darunter ist, kann nicht angegriffen werden und greift niemanden an */
export const PVP_MIN_LEVEL = 3;

export const BALL_SPEED = 46;
export const HARPOON_SPEED = 70;
export const ARC_SIN = 0.66;

/** Weltpunkt → lokale Schiffskoordinaten (x quer, +x = Backbord; z längs, +z = Bug) */
export function toLocal(sx: number, sz: number, heading: number, x: number, z: number) {
  const dx = x - sx, dz = z - sz;
  const s = Math.sin(heading), c = Math.cos(heading);
  return { lx: dx * c - dz * s, lz: dx * s + dz * c };
}

/** Punkt seitlich neben einem Schiff (Breitseite), auf der Seite, auf der x/z schon liegt – dort greifen Nahkämpfer an */
export function besidePoint(sx: number, sz: number, heading: number, x: number, z: number, off: number) {
  const side = toLocal(sx, sz, heading, x, z).lx >= 0 ? 1 : -1, s = Math.sin(heading), c = Math.cos(heading);
  return { x: sx + side * off * c, z: sz - side * off * s };
}

/** Liegt das Ziel in einer Breitseite? side +1 = Backbord, -1 = Steuerbord */
export function broadsideAim(sx: number, sz: number, heading: number, tx: number, tz: number, range: number) {
  const { lx, lz } = toLocal(sx, sz, heading, tx, tz);
  const d = Math.hypot(lx, lz) || 1;
  const side = lx >= 0 ? 1 : -1;
  // wie im Spiel: höchstens ~41° von der Querachse (|lz|/d <= 0.66)
  return { side, inArc: Math.abs(lz) / d <= ARC_SIN, inRange: d <= range, dist: d, lz: Math.abs(lz) / d };
}

/** Punkt im Rumpf (Ellipse) eines Schiffs? */
export function hullHit(kind: ShipKind, sx: number, sz: number, heading: number, x: number, z: number, pad = 0.6) {
  const d = SHIP_DIMS[kind] ?? SHIP_DIMS.kutter;
  const { lx, lz } = toLocal(sx, sz, heading, x, z);
  return (lx / (d.hb + pad)) ** 2 + ((lz - 0.2) / (d.hl + 0.3 + pad)) ** 2 <= 1;
}

/** Vorhalt: wo ist das Ziel, wenn die Kugel ankommt? */
export function lead(sx: number, sz: number, tx: number, tz: number, tvx: number, tvz: number, speed: number) {
  let x = tx, z = tz, t = 0;
  for (let i = 0; i < 3; i++) {
    t = Math.hypot(x - sx, z - sz) / speed;
    x = tx + tvx * t; z = tz + tvz * t;
  }
  return { x, z, t };
}

/** Kanonen-Positionen entlang des Rumpfs je Klasse (lokal z) */
export const CANNONS: Record<ShipKind, number[]> = {
  floss: [0.4], kutter: [-1.3, 0.9, 2.7], schoner: [-2.6, -0.1, 2.2], fregatte: [-2.3, -0.3, 1.7, 3.6], panzerbarke: [-1.9, -0.1, 1.9, 3.5], irrlicht: [-1.5, 0.8, 2.8],
  sturmvogel: [-2.8, -0.9, 1.0, 2.9], flutbrecher: [-3.6, -1.6, 0.4, 2.4, 4.3], glimmerklipper: [-3.4, -1.2, 1.0, 3.2],
  nebelgaleone: [-4.4, -2.2, 0, 2.2, 4.4], nebelkaiserin: [-7.5, -5.0, -2.5, 0, 2.5, 5.0, 7.5], schillerschoner: [-2.8, -0.4, 2.0, 4.0], kalmarjaeger: [-3.2, -1.0, 1.2, 3.4],
  dampffregatte: [-6.2, -3.8, -1.4, 1.0, 3.4, 5.8], panzerkreuzer: [-9.6, -6.4, -3.2, 0, 3.2, 6.4, 9.6],
  leviathan: [-11.9, -8.5, -5.1, -1.7, 1.7, 5.1, 8.5, 11.9], glimmertitan: [-15.3, -11.9, -8.5, -5.1, -1.7, 1.7, 5.1, 8.5, 11.9, 15.3],
  sturmrufer: [-4.2, -2.1, 0, 2.1, 4.2], drachenboot: [-6.4, -4.0, -1.6, 0.8, 3.2, 5.6],
  glutbrecher: [-17.4, -14.2, -11.0, -7.8, -4.6, -1.4, 1.8, 5.0, 8.2, 11.4, 14.6], sternenkoloss: [-20.0, -16.6, -13.2, -9.8, -6.4, -3.0, 0.4, 3.8, 7.2, 10.6, 14.0, 17.4],
};
