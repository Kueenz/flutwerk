// Die Welt nach der Grossen Flut: mehrere Seegebiete, jedes eine eigene Karte (Reisen über die Seekarte).
// Reine Daten (ohne three.js) – Spiel und Server nutzen dieselben Zonen.
import { Island, Sandbar, ISLANDS, SANDBARS, HARBOR, SHIP_SPAWN, RUIN_CRANE } from './layout';
import type { ShipKind } from '../shared/rules';
import { expandZone, ringOf } from './worldgen';

export type ZoneId = 'bucht' | 'leucht' | 'rost' | 'schwefel';
export type FoeType = 'jelly' | 'serpent' | 'raider' | 'crab' | 'worm';
export type PoiKind = 'hafen' | 'leuchtturm' | 'ruinen' | 'wrack' | 'turm' | 'riff' | 'schlot' | 'kristall' | 'plattform' | 'insel';
/** benannter Ort auf der Seekarte (Ziel für Aufträge, Rätsel, Erkundung) */
export interface Poi { id: string; name: string; kind: PoiKind; x: number; z: number }

export interface ZoneDef {
  id: ZoneId; name: string; level: number;
  islands: Island[]; sandbars: Sandbar[];
  harbor: { x: number; z: number; r: number; depth: number } | null;
  /** sicherer Bereich: Hafen von Ankerstadt bzw. Ankerplatz */
  safe: { x: number; z: number; r: number };
  spawn: { x: number; z: number; heading: number };
  foes: { kind: FoeType; x: number; z: number; design?: ShipKind }[];
  boss: { name: string; design: ShipKind; x: number; z: number; level: number; hp: number; dmgMul: number; xp: number; gold: [number, number] } | null;
  /** Stärke der Gegner: Stufen-Aufschlag und Faktoren */
  tier: { lvl: number; hp: number; dmg: number; reward: number };
  /** Farben: Wasser (tief, mittel, flach), Dunst, Boden */
  palette: { water?: [string, string, string]; fog?: string; mix: number; sand?: string[]; grass?: string[]; rock?: string[]; glow?: number };
  veg: 'palmen' | 'karg' | 'leucht';
  /** Glimmer: Anzahl und Anteil blauer */
  glimmer: { n: number; blue: number };
  /** Treibgut-Stellen */
  debris: { x: number; z: number; r: number; n: number }[];
  /** Sehenswertes (Wracks, Schlote, Korallen) */
  marks: { kind: 'wreck' | 'tower' | 'vent' | 'coral' | 'crystal' | 'platform'; x: number; z: number; s: number; r?: number }[];
  /** benannte Orte (vom Weltgenerator ergänzt) */
  pois: Poi[];
  /** Ankerplatz-Bojen (nicht in Ankerstadt) */
  anchorage: boolean;
  /** Name des sicheren Liegeplatzes (Werft, Labor, Kneipe) */
  port: string;
  /** «in der Startbucht», «im Leuchtalgen-Meer» … */
  loc: string;
}

const bucht: ZoneDef = {
  id: 'bucht', name: 'Startbucht', level: 1,
  // Kopien: der Weltgenerator hängt Inseln an, die Kernkarte bleibt unverändert
  islands: [...ISLANDS], sandbars: [...SANDBARS], harbor: HARBOR,
  safe: { x: HARBOR.x - 8, z: HARBOR.z, r: 58 },
  spawn: SHIP_SPAWN,
  foes: [
    { kind: 'jelly', x: 20, z: -20 }, { kind: 'jelly', x: 60, z: 40 }, { kind: 'jelly', x: -20, z: -105 }, { kind: 'jelly', x: 120, z: 20 },
    { kind: 'jelly', x: 170, z: 60 }, { kind: 'jelly', x: -110, z: 120 },
    // Schlammaale: nur noch zwei, weit draussen (sie nerven sonst)
    { kind: 'serpent', x: 140, z: -120 }, { kind: 'serpent', x: -70, z: -100 },
    { kind: 'raider', x: 110, z: -70 }, { kind: 'raider', x: 150, z: 100, design: 'schoner' }, { kind: 'raider', x: -40, z: 150 },
  ],
  boss: { name: 'Kapitän Rostzahn', design: 'fregatte', x: RUIN_CRANE.x - 30, z: RUIN_CRANE.z + 40, level: 8, hp: 4200, dmgMul: 1.5, xp: 900, gold: [450, 650] },
  tier: { lvl: 0, hp: 1, dmg: 1, reward: 1 },
  palette: { mix: 0 },
  veg: 'palmen',
  glimmer: { n: 34, blue: 0.22 },
  debris: [],
  marks: [],
  pois: [],
  anchorage: false,
  port: 'Ankerstadt',
  loc: 'in der Startbucht',
};

// Leuchtalgen-Meer: warmes, tiefblaues Wasser, Riffe und Lagunen, das Meer leuchtet – viele Quallen, viel Glimmer
const leucht: ZoneDef = {
  id: 'leucht', name: 'Leuchtalgen-Meer', level: 4,
  islands: [
    { x: -190, z: 40, r: 30, peak: 7, seed: 31 }, { x: -60, z: -150, r: 18, peak: 5, seed: 32 }, { x: 40, z: 60, r: 14, peak: 4, seed: 33 },
    { x: 130, z: -40, r: 24, peak: 8, seed: 34 }, { x: 210, z: 140, r: 34, peak: 9, seed: 35 }, { x: -120, z: 190, r: 22, peak: 6, seed: 36 },
    { x: 60, z: -210, r: 26, peak: 10, seed: 37 }, { x: 250, z: -190, r: 20, peak: 6, seed: 38 }, { x: -250, z: -170, r: 28, peak: 8, seed: 39 },
  ],
  sandbars: [
    { x1: -150, z1: -40, x2: -90, z2: -70, w: 9, top: -1.2 }, { x1: 0, z1: 130, x2: 70, z2: 150, w: 8, top: -1.0 },
    { x1: 160, z1: 20, x2: 210, z2: 60, w: 7, top: -0.9 }, { x1: -40, z1: -40, x2: 10, z2: -10, w: 6, top: -1.4 },
  ],
  harbor: null,
  safe: { x: -150, z: 70, r: 40 },
  spawn: { x: -140, z: 80, heading: Math.PI * 0.55 },
  foes: [
    { kind: 'jelly', x: -60, z: 40 }, { kind: 'jelly', x: 0, z: -80 }, { kind: 'jelly', x: 80, z: 20 }, { kind: 'jelly', x: 100, z: 120 },
    { kind: 'jelly', x: -20, z: 180 }, { kind: 'jelly', x: 170, z: -110 }, { kind: 'jelly', x: -170, z: -80 }, { kind: 'jelly', x: 40, z: -140 },
    { kind: 'jelly', x: 230, z: 40 }, { kind: 'raider', x: 160, z: 60 }, { kind: 'raider', x: -50, z: -220, design: 'schoner' },
  ],
  boss: { name: 'Admiralin Nesselfang', design: 'schoner', x: 180, z: -150, level: 10, hp: 6000, dmgMul: 2.0, xp: 1600, gold: [700, 1000] },
  tier: { lvl: 3, hp: 1.6, dmg: 1.3, reward: 1.8 },
  palette: { water: ['#02143a', '#073a78', '#18b0b8'], fog: '#5070c8', mix: 0.7, sand: ['#f2e2c0', '#f6e8c8', '#eadab4'], grass: ['#4fae7a', '#45a06e', '#5fbc86', '#3f9466'], glow: 1 },
  veg: 'leucht',
  glimmer: { n: 44, blue: 0.4 },
  debris: [],
  marks: [
    { kind: 'coral', x: -20, z: 10, s: 1.2 }, { kind: 'coral', x: 90, z: 80, s: 1 }, { kind: 'coral', x: -90, z: -100, s: 1.4 },
    { kind: 'coral', x: 150, z: -90, s: 1.1 }, { kind: 'coral', x: 20, z: 210, s: 0.9 }, { kind: 'coral', x: 230, z: -60, s: 1.2 },
  ],
  pois: [],
  anchorage: true,
  port: 'Ankerplatz im Leuchtalgen-Meer',
  loc: 'im Leuchtalgen-Meer',
};

// Rostsee: rotbraunes Wasser voller Eisenoxid, Schrottinseln, Wracks – Rostkrebse und viele Plünderer
const rost: ZoneDef = {
  id: 'rost', name: 'Rostsee', level: 6,
  islands: [
    { x: -200, z: -20, r: 34, peak: 8, seed: 41 }, { x: -40, z: 150, r: 22, peak: 6, seed: 42 }, { x: 120, z: 120, r: 30, peak: 11, seed: 43 },
    { x: 200, z: -100, r: 26, peak: 7, seed: 44 }, { x: 0, z: -180, r: 32, peak: 12, seed: 45 }, { x: -170, z: 190, r: 20, peak: 5, seed: 46 },
    { x: 260, z: 230, r: 24, peak: 6, seed: 47 }, { x: 60, z: -40, r: 12, peak: 4, seed: 48 },
  ],
  sandbars: [{ x1: -120, z1: 60, x2: -60, z2: 90, w: 8, top: -1.0 }, { x1: 140, z1: 10, x2: 190, z2: -20, w: 7, top: -0.8 }],
  harbor: null,
  safe: { x: -150, z: -80, r: 40 },
  spawn: { x: -140, z: -70, heading: Math.PI * 0.4 },
  foes: [
    { kind: 'crab', x: -40, z: 40 }, { kind: 'crab', x: 60, z: 60 }, { kind: 'crab', x: 100, z: -150 }, { kind: 'crab', x: -100, z: 110 },
    { kind: 'crab', x: 220, z: 60 }, { kind: 'jelly', x: 20, z: -90 }, { kind: 'jelly', x: 160, z: 190 },
    { kind: 'raider', x: 40, z: 100 }, { kind: 'raider', x: 150, z: -30, design: 'schoner' }, { kind: 'raider', x: -60, z: -120 },
    { kind: 'raider', x: 240, z: 150, design: 'fregatte' }, { kind: 'serpent', x: -10, z: 230 },
  ],
  boss: { name: 'Der Schrottkönig', design: 'panzerbarke', x: 250, z: -200, level: 13, hp: 9000, dmgMul: 2.4, xp: 2600, gold: [1100, 1500] },
  tier: { lvl: 5, hp: 2.2, dmg: 1.6, reward: 2.6 },
  palette: { water: ['#2a1408', '#7a3c18', '#c07a3a'], fog: '#b07850', mix: 0.85, sand: ['#b08a68', '#a07a5a', '#c09a74'], grass: ['#7a6a3a', '#6a5a32', '#8a7a44', '#5a4a2a'], rock: ['#8a5a3a', '#7a4a30', '#9a6a48'] },
  veg: 'karg',
  glimmer: { n: 30, blue: 0.25 },
  debris: [{ x: 30, z: 20, r: 20, n: 10 }, { x: 150, z: 40, r: 18, n: 8 }, { x: -60, z: 60, r: 16, n: 6 }, { x: 110, z: -120, r: 16, n: 6 }],
  marks: [
    { kind: 'wreck', x: 30, z: 20, s: 1, r: 0.6 }, { kind: 'wreck', x: 150, z: 40, s: 1.2, r: 2.4 }, { kind: 'wreck', x: -60, z: 60, s: 0.9, r: 4 },
    { kind: 'tower', x: 110, z: -120, s: 1 }, { kind: 'tower', x: 90, z: -150, s: 0.8 }, { kind: 'tower', x: -100, z: -180, s: 1.1 },
  ],
  pois: [],
  anchorage: true,
  port: 'Ankerplatz der Rostsee',
  loc: 'in der Rostsee',
};

// Schwefelgraben: gelbgrünes Säurewasser, Vulkaninseln mit dampfenden Schloten – Säurewürmer, gesetzlos
const schwefel: ZoneDef = {
  id: 'schwefel', name: 'Schwefelgraben', level: 10,
  islands: [
    { x: -180, z: 120, r: 30, peak: 16, seed: 51 }, { x: -20, z: -140, r: 36, peak: 22, seed: 52 }, { x: 150, z: 80, r: 28, peak: 18, seed: 53 },
    { x: 220, z: -160, r: 22, peak: 14, seed: 54 }, { x: -230, z: -140, r: 26, peak: 12, seed: 55 }, { x: 40, z: 220, r: 20, peak: 10, seed: 56 },
    { x: 260, z: 230, r: 18, peak: 9, seed: 57 },
  ],
  sandbars: [{ x1: -90, z1: 30, x2: -40, z2: 60, w: 6, top: -1.2 }],
  harbor: null,
  safe: { x: -160, z: 0, r: 40 },
  spawn: { x: -150, z: 10, heading: Math.PI * 0.5 },
  foes: [
    { kind: 'worm', x: -40, z: 10 }, { kind: 'worm', x: 60, z: -40 }, { kind: 'worm', x: 80, z: 160 }, { kind: 'worm', x: 210, z: -40 },
    { kind: 'worm', x: -110, z: -200 }, { kind: 'crab', x: 20, z: 90 }, { kind: 'crab', x: 140, z: -200 },
    { kind: 'raider', x: 100, z: 20, design: 'fregatte' }, { kind: 'raider', x: -60, z: 200, design: 'schoner' }, { kind: 'raider', x: 240, z: 80, design: 'panzerbarke' },
  ],
  boss: { name: 'Die Schwefelhexe', design: 'irrlicht', x: 220, z: 200, level: 16, hp: 14000, dmgMul: 3.0, xp: 4500, gold: [1800, 2400] },
  tier: { lvl: 9, hp: 3.2, dmg: 2.1, reward: 4 },
  palette: { water: ['#142008', '#4a6010', '#c8c838'], fog: '#9a9a48', mix: 0.85, sand: ['#4a4038', '#3e362f', '#56493e'], grass: ['#6a6a2a', '#5a5a24', '#7a7a30', '#4a4a20'], rock: ['#3a3430', '#2e2a26', '#4a423a'] },
  veg: 'karg',
  glimmer: { n: 30, blue: 0.35 },
  debris: [],
  marks: [
    { kind: 'vent', x: -20, z: -140, s: 1.4 }, { kind: 'vent', x: 150, z: 80, s: 1.2 }, { kind: 'vent', x: -180, z: 120, s: 1 },
    { kind: 'vent', x: 220, z: -160, s: 1 }, { kind: 'crystal', x: 10, z: 40, s: 1 }, { kind: 'crystal', x: 120, z: -90, s: 1.2 },
    { kind: 'crystal', x: -80, z: -40, s: 0.9 }, { kind: 'crystal', x: 180, z: 180, s: 1.1 },
  ],
  pois: [],
  anchorage: true,
  port: 'Ankerplatz im Schwefelgraben',
  loc: 'im Schwefelgraben',
};

// Kern bleibt, ringsum entsteht das weite Meer (src/world/worldgen.ts)
for (const z of [bucht, leucht, rost, schwefel]) expandZone(z);

export const ZONES: Record<ZoneId, ZoneDef> = { bucht, leucht, rost, schwefel };
export const ZONE_ORDER: ZoneId[] = ['bucht', 'leucht', 'rost', 'schwefel'];

/** aktives Seegebiet im Spiel (der Server übergibt die Zone direkt) */
let active: ZoneDef = bucht;
export const zone = () => active;
export function setZone(id: string | null | undefined) { active = ZONES[(id ?? 'bucht') as ZoneId] ?? bucht; return active; }

export { ringOf };
/** Stärke der Gegner an einer Stelle: je weiter draussen, desto stärker – und lohnender */
export function tierAt(zn: ZoneDef, x: number, z: number) {
  const r = ringOf(x, z), T = zn.tier;
  return { lvl: T.lvl + r * 2, hp: T.hp * (1 + 0.25 * r), dmg: T.dmg * (1 + 0.15 * r), reward: T.reward * (1 + 0.3 * r) };
}
