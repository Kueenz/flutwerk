// Die Karte der Startbucht: Inseln, Hafen, versunkene Stadt.
// x = Osten, z = Süden (zur Kamera hin). Wasserspiegel bei y = 0.

export interface Island { x: number; z: number; r: number; peak: number; seed: number }
export interface Sandbar { x1: number; z1: number; x2: number; z2: number; w: number; top: number }
export interface Tower { x: number; z: number; w: number; d: number; h: number; tilt: number; rot: number; broken: boolean }

export const ISLANDS: Island[] = [
  { x: -132, z: 22, r: 74, peak: 13, seed: 1 }, // Ankerstadt
  { x: -24, z: -60, r: 12, peak: 6, seed: 2 }, // Leuchtturm-Insel
  { x: 42, z: 118, r: 22, peak: 6, seed: 3 },
  { x: 178, z: 48, r: 15, peak: 4, seed: 4 },
  { x: -18, z: 170, r: 30, peak: 9, seed: 5 },
  { x: 150, z: -178, r: 30, peak: 11, seed: 6 },
  { x: -150, z: -160, r: 42, peak: 15, seed: 7 },
  { x: 236, z: 196, r: 36, peak: 10, seed: 8 },
  { x: -236, z: 214, r: 30, peak: 8, seed: 9 },
  { x: 262, z: -40, r: 26, peak: 9, seed: 10 },
];

export const SANDBARS: Sandbar[] = [
  { x1: 8, z1: 66, x2: 72, z2: 96, w: 10, top: -0.7 },
  { x1: 118, z1: 24, x2: 160, z2: -6, w: 7, top: 0.4 },
  { x1: -60, z1: 110, x2: -20, z2: 140, w: 8, top: -1.0 },
];

// Natürliches Hafenbecken an der Ostseite der Hauptinsel
export const HARBOR = { x: -64, z: 22, r: 27, depth: -6 };

export const LIGHTHOUSE = { x: -24, z: -60 };

export const SHIP_SPAWN = { x: -22, z: 26, heading: Math.PI * 0.5 };

// Versunkene Hochhäuser im Nordosten
export const TOWERS: Tower[] = [
  { x: 82, z: -82, w: 12, d: 12, h: 14, tilt: 0.0, rot: 0.1, broken: false },
  { x: 112, z: -118, w: 10, d: 14, h: 22, tilt: 0.04, rot: -0.05, broken: false },
  { x: 152, z: -92, w: 14, d: 10, h: 9, tilt: -0.07, rot: 0.3, broken: true },
  { x: 96, z: -152, w: 9, d: 9, h: 17, tilt: 0.0, rot: 0.0, broken: false },
  { x: 178, z: -132, w: 12, d: 12, h: 12, tilt: 0.05, rot: -0.2, broken: false },
  { x: 136, z: -58, w: 8, d: 8, h: 4, tilt: 0.12, rot: 0.6, broken: true },
  { x: 62, z: -126, w: 10, d: 10, h: 7, tilt: -0.04, rot: 0.15, broken: true },
  { x: 208, z: -96, w: 9, d: 11, h: 18, tilt: 0.0, rot: 0.08, broken: false },
  { x: 140, z: -150, w: 11, d: 9, h: 26, tilt: 0.0, rot: -0.12, broken: false },
];

export const WRECK = { x: 56, z: -34, heading: 0.9 };
export const RUIN_CRANE = { x: 170, z: -60 };
