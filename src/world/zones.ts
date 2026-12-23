// Die Welt nach der Grossen Flut: mehrere Seegebiete, jedes eine eigene Karte (Reisen über die Seekarte).
// Reine Daten (ohne three.js) – Spiel und Server nutzen dieselben Zonen.
import { Island, Sandbar, ISLANDS, SANDBARS, HARBOR, SHIP_SPAWN, RUIN_CRANE } from './layout';
import type { ShipKind } from '../shared/rules';
import { expandZone, ringOf } from './worldgen';
import type { BedKind } from '../gfx/seabed';

export type ZoneId = 'bucht' | 'leucht' | 'rost' | 'schwefel' | 'nebel' | 'eis' | 'abgrund' | 'mahlstrom' | 'glut' | 'sternen';
export type FoeType = 'jelly' | 'serpent' | 'raider' | 'crab' | 'worm' | 'ray' | 'drake';
export type PoiKind = 'hafen' | 'leuchtturm' | 'ruinen' | 'wrack' | 'turm' | 'riff' | 'schlot' | 'kristall' | 'plattform' | 'insel' | 'eisberg' | 'posten';
/** Aussenposten: kleiner sicherer Liegeplatz draussen auf See (Werft, Labor, Kneipe) */
export interface Outpost { x: number; z: number; r: number; name: string }
/** benannter Ort auf der Seekarte (Ziel für Aufträge, Rätsel, Erkundung) */
export interface Poi { id: string; name: string; kind: PoiKind; x: number; z: number }

export interface ZoneLook {
  /** Meeresgrund (siehe gfx/seabed.ts): zwei Farben und Sichtbarkeit */
  bed: { kind: BedKind; a: string; b: string; vis: number };
  /** Teiltonung: Farbe der Schatten und der Lichter */
  shadow: string; light: string; contrast: number; sat: number;
  /** treibender Dunst 0..1 und seine Farbe */
  mist: number; mistColor: string;
  /** Hitzeflimmern */
  heat?: number;
  /** schwebende Teilchen: Glut, Schnee, Sporen, Sternenstaub, Irrlichter */
  motes?: 'glut' | 'schnee' | 'sporen' | 'sterne' | 'irrlicht' | 'asche';
}

export interface ZoneDef {
  id: ZoneId; name: string; level: number;
  islands: Island[]; sandbars: Sandbar[];
  harbor: { x: number; z: number; r: number; depth: number } | null;
  /** sicherer Bereich: Hafen von Ankerstadt bzw. Ankerplatz */
  safe: { x: number; z: number; r: number };
  /** weitere sichere Liegeplätze draussen auf See (vom Weltgenerator ergänzt) */
  outposts: Outpost[];
  /** Mindest-Sturm (Mahlstrom: immer Unwetter) */
  stormMin?: number;
  spawn: { x: number; z: number; heading: number };
  foes: { kind: FoeType; x: number; z: number; design?: ShipKind }[];
  boss: { name: string; design: ShipKind; x: number; z: number; level: number; hp: number; dmgMul: number; xp: number; gold: [number, number] } | null;
  /** Stärke der Gegner: Stufen-Aufschlag und Faktoren */
  tier: { lvl: number; hp: number; dmg: number; reward: number };
  /** Farben: Wasser (tief, mittel, flach), Dunst, Boden */
  palette: { water?: [string, string, string]; fog?: string; mix: number; sand?: string[]; grass?: string[]; rock?: string[]; glow?: number; crystal?: [string, string] };
  /** Grafik: Meeresgrund unter der Tiefsee und Farbstimmung des Gebiets */
  look: ZoneLook;
  veg: 'palmen' | 'karg' | 'leucht' | 'eis';
  /** Glimmer: Anzahl und Anteil blauer */
  glimmer: { n: number; blue: number };
  /** Treibgut-Stellen */
  debris: { x: number; z: number; r: number; n: number }[];
  /** Sehenswertes (Wracks, Schlote, Korallen) */
  marks: { kind: 'wreck' | 'tower' | 'vent' | 'coral' | 'crystal' | 'platform' | 'ice' | 'vortex'; x: number; z: number; s: number; r?: number }[];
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
  outposts: [],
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
  look: { bed: { kind: 'stadt', a: '#7ba6a4', b: '#ffc070', vis: 0.6 }, shadow: '#e4f0ff', light: '#fff8ec', contrast: 1.1, sat: 1.2, mist: 0.03, mistColor: '#d6ecf4' },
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
  outposts: [],
  spawn: { x: -140, z: 80, heading: Math.PI * 0.55 },
  foes: [
    { kind: 'jelly', x: -60, z: 40 }, { kind: 'jelly', x: 0, z: -80 }, { kind: 'jelly', x: 80, z: 20 }, { kind: 'jelly', x: 100, z: 120 },
    { kind: 'jelly', x: -20, z: 180 }, { kind: 'jelly', x: 170, z: -110 }, { kind: 'jelly', x: -170, z: -80 }, { kind: 'jelly', x: 40, z: -140 },
    { kind: 'jelly', x: 230, z: 40 }, { kind: 'raider', x: 160, z: 60 }, { kind: 'raider', x: -50, z: -220, design: 'schoner' },
  ],
  boss: { name: 'Admiralin Nesselfang', design: 'schoner', x: 180, z: -150, level: 10, hp: 6000, dmgMul: 2.0, xp: 1600, gold: [700, 1000] },
  tier: { lvl: 3, hp: 1.6, dmg: 1.3, reward: 1.8 },
  palette: { water: ['#02143a', '#073a78', '#18b0b8'], fog: '#5070c8', mix: 0.7, sand: ['#f2e2c0', '#f6e8c8', '#eadab4'], grass: ['#4fae7a', '#45a06e', '#5fbc86', '#3f9466'], glow: 1 },
  look: { bed: { kind: 'adern', a: '#18d8ff', b: '#7a6bff', vis: 1 }, shadow: '#dce4ff', light: '#f4f8ff', contrast: 1.08, sat: 1.16, mist: 0.22, mistColor: '#9fd0ff', motes: 'sporen' },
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
  outposts: [],
  spawn: { x: -140, z: -70, heading: Math.PI * 0.4 },
  foes: [
    { kind: 'crab', x: -40, z: 40 }, { kind: 'crab', x: 60, z: 60 }, { kind: 'crab', x: 100, z: -150 }, { kind: 'crab', x: -100, z: 110 },
    { kind: 'crab', x: 220, z: 60 }, { kind: 'jelly', x: 20, z: -90 }, { kind: 'jelly', x: 160, z: 190 },
    { kind: 'raider', x: 40, z: 100 }, { kind: 'raider', x: 150, z: -30, design: 'schoner' }, { kind: 'raider', x: -60, z: -120 },
    { kind: 'raider', x: 240, z: 150, design: 'fregatte' }, { kind: 'serpent', x: -10, z: 230 },
  ],
  boss: { name: 'Der Schrottkönig', design: 'panzerbarke', x: 250, z: -200, level: 13, hp: 9000, dmgMul: 2.4, xp: 2600, gold: [1100, 1500] },
  tier: { lvl: 5, hp: 2.2, dmg: 1.6, reward: 2.6 },
  palette: { water: ['#3a1c0e', '#8a4822', '#d08a48'], fog: '#b07850', mix: 0.85, sand: ['#b08a68', '#a07a5a', '#c09a74'], grass: ['#7a6a3a', '#6a5a32', '#8a7a44', '#5a4a2a'], rock: ['#8a5a3a', '#7a4a30', '#9a6a48'] },
  look: { bed: { kind: 'fabrik', a: '#b07a50', b: '#ff9a3a', vis: 0.7 }, shadow: '#e8dcdc', light: '#fff0dc', contrast: 1.13, sat: 1.12, mist: 0.12, mistColor: '#e0b890', motes: 'asche' },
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
  outposts: [],
  spawn: { x: -150, z: 10, heading: Math.PI * 0.5 },
  foes: [
    { kind: 'worm', x: -40, z: 10 }, { kind: 'worm', x: 60, z: -40 }, { kind: 'worm', x: 80, z: 160 }, { kind: 'worm', x: 210, z: -40 },
    { kind: 'worm', x: -110, z: -200 }, { kind: 'crab', x: 20, z: 90 }, { kind: 'crab', x: 140, z: -200 },
    { kind: 'raider', x: 100, z: 20, design: 'fregatte' }, { kind: 'raider', x: -60, z: 200, design: 'schoner' }, { kind: 'raider', x: 240, z: 80, design: 'panzerbarke' },
  ],
  boss: { name: 'Die Schwefelhexe', design: 'irrlicht', x: 220, z: 200, level: 16, hp: 14000, dmgMul: 3.0, xp: 4500, gold: [1800, 2400] },
  tier: { lvl: 9, hp: 3.2, dmg: 2.1, reward: 4 },
  palette: { water: ['#16260c', '#56701a', '#cfd040'], fog: '#9a9a48', mix: 0.85, sand: ['#4a4038', '#3e362f', '#56493e'], grass: ['#6a6a2a', '#5a5a24', '#7a7a30', '#4a4a20'], rock: ['#3a3430', '#2e2a26', '#4a423a'] },
  look: { bed: { kind: 'risse', a: '#1e2a10', b: '#a8d018', vis: 0.42 }, shadow: '#e6f0d8', light: '#fffbe0', contrast: 1.12, sat: 1.12, mist: 0.26, mistColor: '#d8dc8a', motes: 'asche', heat: 0.4 },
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

// Nebelmeer: silbergrauer Dunst über einem Schiffsfriedhof, Irrlichter, Geisterschiffe – und Rochen, die Blitze rufen
const nebel: ZoneDef = {
  id: 'nebel', name: 'Nebelmeer', level: 13,
  islands: [
    { x: -210, z: -40, r: 28, peak: 13, seed: 91 }, { x: -60, z: 190, r: 24, peak: 11, seed: 92 }, { x: 150, z: -150, r: 30, peak: 16, seed: 93 },
    { x: 220, z: 110, r: 24, peak: 12, seed: 94 }, { x: -120, z: -220, r: 22, peak: 10, seed: 95 }, { x: 60, z: 260, r: 18, peak: 8, seed: 96 },
  ],
  sandbars: [{ x1: 40, z1: 70, x2: 95, z2: 95, w: 7, top: -0.9 }, { x1: -120, z1: 60, x2: -80, z2: 95, w: 6, top: -1.1 }],
  harbor: null,
  safe: { x: -190, z: 60, r: 40 },
  outposts: [],
  spawn: { x: -180, z: 70, heading: Math.PI * 0.55 },
  foes: [
    { kind: 'jelly', x: -70, z: 40 }, { kind: 'jelly', x: 60, z: -30 }, { kind: 'jelly', x: 110, z: 160 },
    { kind: 'ray', x: 20, z: 90 }, { kind: 'ray', x: 150, z: 20 }, { kind: 'ray', x: -60, z: -120 }, { kind: 'crab', x: 90, z: -200 },
    { kind: 'raider', x: -20, z: -60, design: 'irrlicht' }, { kind: 'raider', x: 190, z: -40, design: 'fregatte' }, { kind: 'raider', x: -130, z: 230, design: 'irrlicht' },
    { kind: 'serpent', x: 230, z: 220 },
  ],
  boss: { name: 'Die Graue Kapitänin', design: 'nebelkaiserin', x: 220, z: -230, level: 21, hp: 60000, dmgMul: 12, xp: 7000, gold: [3000, 4200] },
  tier: { lvl: 12, hp: 5.4, dmg: 6.5, reward: 7 },
  palette: { water: ['#123034', '#3f7274', '#a6d8ce'], fog: '#a9c2be', mix: 0.95, sand: ['#8b9089', '#7c827c', '#999e96'], grass: ['#5b7265', '#4e6458', '#688072', '#425649'], rock: ['#5a625f', '#4c5452', '#69716e'], crystal: ['#e8fff6', '#8fe8d4'] },
  look: { bed: { kind: 'friedhof', a: '#7fc8ba', b: '#d8fff0', vis: 0.85 }, shadow: '#dcf0ea', light: '#f6fffb', contrast: 1.05, sat: 0.92, mist: 0.62, mistColor: '#d4e8e2', motes: 'irrlicht' },
  veg: 'karg',
  glimmer: { n: 36, blue: 0.6 },
  debris: [{ x: 30, z: 20, r: 24, n: 10 }, { x: 120, z: -90, r: 18, n: 8 }],
  marks: [
    { kind: 'wreck', x: 30, z: 20, s: 1.5, r: 0.5 }, { kind: 'wreck', x: -90, z: -40, s: 1.2, r: 2.4 }, { kind: 'wreck', x: 120, z: -90, s: 1.3, r: 4.1 },
    { kind: 'wreck', x: 170, z: 180, s: 1.1, r: 1.6 }, { kind: 'tower', x: -30, z: -170, s: 1.1 }, { kind: 'crystal', x: 90, z: 60, s: 1.1 },
    { kind: 'crystal', x: -130, z: 120, s: 0.9 },
  ],
  pois: [],
  anchorage: true,
  port: 'Ankerplatz im Nebel',
  loc: 'im Nebelmeer',
};

// Eismeer: kaltes, klares Wasser, verschneite Inseln, treibendes Packeis – Frostquallen, Eisaale, Eispiraten
const eis: ZoneDef = {
  id: 'eis', name: 'Eismeer', level: 16,
  islands: [
    { x: -210, z: 60, r: 32, peak: 14, seed: 61 }, { x: -40, z: -170, r: 30, peak: 18, seed: 62 }, { x: 110, z: 90, r: 26, peak: 12, seed: 63 },
    { x: 230, z: -120, r: 28, peak: 16, seed: 64 }, { x: -150, z: 220, r: 22, peak: 9, seed: 65 }, { x: 60, z: 240, r: 24, peak: 11, seed: 66 },
    { x: 260, z: 190, r: 20, peak: 8, seed: 67 }, { x: -250, z: -200, r: 26, peak: 13, seed: 68 },
  ],
  sandbars: [{ x1: -100, z1: -30, x2: -50, z2: -60, w: 7, top: -1.1 }, { x1: 150, z1: -10, x2: 200, z2: 20, w: 6, top: -0.9 }],
  harbor: null,
  safe: { x: -170, z: -40, r: 40 },
  outposts: [],
  spawn: { x: -160, z: -30, heading: Math.PI * 0.45 },
  foes: [
    { kind: 'jelly', x: -60, z: 30 }, { kind: 'jelly', x: 40, z: -60 }, { kind: 'jelly', x: 160, z: 30 }, { kind: 'serpent', x: 20, z: 140 },
    { kind: 'crab', x: -80, z: 120 }, { kind: 'crab', x: 140, z: -200 }, { kind: 'crab', x: 200, z: 100 },
    { kind: 'raider', x: 60, z: 10, design: 'fregatte' }, { kind: 'raider', x: -60, z: -230, design: 'panzerbarke' }, { kind: 'raider', x: 250, z: 20, design: 'flutbrecher' },
    { kind: 'jelly', x: -10, z: 230 }, { kind: 'serpent', x: 230, z: -230 },
  ],
  boss: { name: 'Der Eiskaiser', design: 'dampffregatte', x: 240, z: 250, level: 26, hp: 90000, dmgMul: 14, xp: 14000, gold: [5500, 7500] },
  tier: { lvl: 15, hp: 9, dmg: 11, reward: 12 },
  palette: { water: ['#0c2a3c', '#347c96', '#b4f0f8'], fog: '#b6cee0', mix: 0.85, sand: ['#e8f0f6', '#dce8f0', '#f4f8fb'], grass: ['#f2f6fa', '#e4edf4', '#ffffff', '#d6e2ec'], rock: ['#6e7e8e', '#5e6e7e', '#8494a4'], crystal: ['#bfefff', '#f0fcff'] },
  look: { bed: { kind: 'eis', a: '#2f86b0', b: '#c8f0ff', vis: 0.62 }, shadow: '#dcecff', light: '#ffffff', contrast: 1.1, sat: 1.1, mist: 0.16, mistColor: '#e6f4ff', motes: 'schnee' },
  veg: 'eis',
  glimmer: { n: 34, blue: 0.5 },
  debris: [],
  marks: [
    { kind: 'ice', x: -20, z: 60, s: 1.3 }, { kind: 'ice', x: 80, z: -110, s: 1.1 }, { kind: 'ice', x: -110, z: -110, s: 1 },
    { kind: 'ice', x: 170, z: 160, s: 1.4 }, { kind: 'ice', x: -30, z: 190, s: 0.9 }, { kind: 'crystal', x: 30, z: -10, s: 1.1 },
    { kind: 'crystal', x: 180, z: -40, s: 1 }, { kind: 'wreck', x: -90, z: 30, s: 1.1, r: 1.2 },
  ],
  pois: [],
  anchorage: true,
  port: 'Ankerplatz im Eismeer',
  loc: 'im Eismeer',
};

// Der Abgrund: schwarzes Tiefenwasser über einem Graben, Basaltinseln, leuchtende Tiefseewesen und Schwarze Raucher
const abgrund: ZoneDef = {
  id: 'abgrund', name: 'Der Abgrund', level: 24,
  islands: [
    { x: -200, z: -60, r: 28, peak: 20, seed: 71 }, { x: -20, z: 170, r: 26, peak: 16, seed: 72 }, { x: 140, z: -130, r: 32, peak: 24, seed: 73 },
    { x: 230, z: 120, r: 22, peak: 14, seed: 74 }, { x: -230, z: 200, r: 20, peak: 12, seed: 75 }, { x: 40, z: -250, r: 22, peak: 15, seed: 76 },
    { x: -120, z: -230, r: 18, peak: 10, seed: 77 },
  ],
  sandbars: [{ x1: 60, z1: 30, x2: 110, z2: 60, w: 6, top: -1.3 }],
  harbor: null,
  safe: { x: -180, z: 40, r: 40 },
  outposts: [],
  spawn: { x: -170, z: 50, heading: Math.PI * 0.55 },
  foes: [
    { kind: 'jelly', x: -60, z: 60 }, { kind: 'jelly', x: 40, z: -40 }, { kind: 'jelly', x: 100, z: 100 }, { kind: 'jelly', x: -40, z: -140 },
    { kind: 'worm', x: 20, z: 60 }, { kind: 'worm', x: 160, z: 20 }, { kind: 'worm', x: -110, z: 130 }, { kind: 'crab', x: 70, z: -170 },
    { kind: 'crab', x: 230, z: -40 }, { kind: 'serpent', x: 110, z: 220 },
    { kind: 'raider', x: -40, z: 240, design: 'flutbrecher' }, { kind: 'raider', x: 220, z: -220, design: 'panzerbarke' },
  ],
  boss: { name: 'Die Tiefenmutter', design: 'panzerkreuzer', x: 230, z: 240, level: 34, hp: 450000, dmgMul: 130, xp: 50000, gold: [20000, 26000] },
  tier: { lvl: 23, hp: 50, dmg: 100, reward: 45 },
  palette: { water: ['#060726', '#141650', '#4a38a8'], fog: '#2a1c52', mix: 0.92, sand: ['#2c2834', '#24202c', '#34303c'], grass: ['#3c2c50', '#342646', '#46345c', '#2c2040'], rock: ['#1e1c24', '#18161e', '#26242c'], glow: 1, crystal: ['#b070ff', '#6af0ff'] },
  look: { bed: { kind: 'adern', a: '#b04aff', b: '#38e0ff', vis: 1.25 }, shadow: '#e2d8ff', light: '#f6f0ff', contrast: 1.06, sat: 1.18, mist: 0.3, mistColor: '#8a70d8', motes: 'sporen' },
  veg: 'leucht',
  glimmer: { n: 40, blue: 0.6 },
  debris: [{ x: -60, z: -40, r: 18, n: 8 }],
  marks: [
    { kind: 'coral', x: -60, z: 140, s: 1.3 }, { kind: 'coral', x: 160, z: 70, s: 1.1 }, { kind: 'coral', x: -110, z: -150, s: 1.2 },
    { kind: 'crystal', x: 10, z: -60, s: 1.3 }, { kind: 'crystal', x: 110, z: -40, s: 1 }, { kind: 'crystal', x: -50, z: 40, s: 1.1 },
    { kind: 'vent', x: 140, z: -130, s: 1.5 }, { kind: 'vent', x: -200, z: -60, s: 1.1 }, { kind: 'wreck', x: -60, z: -40, s: 1.5, r: 2.1 },
  ],
  pois: [],
  anchorage: true,
  port: 'Ankerplatz am Abgrund',
  loc: 'im Abgrund',
};

// Der Mahlstrom: ewiger Sturm über der versunkenen Megastadt, in der Mitte ein riesiger Strudel – nur für die grössten Schiffe
const mahlstrom: ZoneDef = {
  id: 'mahlstrom', name: 'Der Mahlstrom', level: 32,
  islands: [
    { x: -220, z: 40, r: 30, peak: 18, seed: 81 }, { x: -90, z: -200, r: 26, peak: 16, seed: 82 }, { x: 180, z: -170, r: 30, peak: 20, seed: 83 },
    { x: 230, z: 150, r: 26, peak: 15, seed: 84 }, { x: -140, z: 230, r: 24, peak: 13, seed: 85 }, { x: 70, z: 250, r: 20, peak: 11, seed: 86 },
  ],
  sandbars: [{ x1: -160, z1: -60, x2: -110, z2: -100, w: 7, top: -1.0 }],
  harbor: null,
  safe: { x: -200, z: -70, r: 40 },
  outposts: [],
  stormMin: 0.62,
  spawn: { x: -190, z: -60, heading: Math.PI * 0.4 },
  foes: [
    { kind: 'jelly', x: -90, z: 60 }, { kind: 'jelly', x: 120, z: 60 }, { kind: 'crab', x: -40, z: -110 }, { kind: 'crab', x: 140, z: -60 },
    { kind: 'worm', x: -60, z: 160 }, { kind: 'worm', x: 150, z: 220 }, { kind: 'serpent', x: 40, z: -150 },
    { kind: 'raider', x: -110, z: 120, design: 'panzerkreuzer' }, { kind: 'raider', x: 220, z: -60, design: 'dampffregatte' }, { kind: 'raider', x: 20, z: 170, design: 'panzerbarke' },
    { kind: 'raider', x: -30, z: -250, design: 'glimmerklipper' },
  ],
  boss: { name: 'Admiral Mahlstrom', design: 'leviathan', x: 250, z: -250, level: 44, hp: 2000000, dmgMul: 700, xp: 150000, gold: [60000, 80000] },
  tier: { lvl: 31, hp: 210, dmg: 560, reward: 140 },
  palette: { water: ['#0c2230', '#2c5664', '#7ab4bc'], fog: '#5a6e7a', mix: 0.9, sand: ['#5a5a5e', '#4e4e54', '#66666a'], grass: ['#3e4a44', '#36403a', '#46524a', '#2e3832'], rock: ['#3a3c42', '#2e3036', '#46484e'], crystal: ['#ff5a7a', '#ffd06a'] },
  look: { bed: { kind: 'stadt', a: '#8fb0bc', b: '#ffb458', vis: 0.7 }, shadow: '#dce8f4', light: '#f4f6ff', contrast: 1.12, sat: 1.05, mist: 0.18, mistColor: '#a8b8c4' },
  veg: 'karg',
  glimmer: { n: 30, blue: 0.5 },
  debris: [{ x: 60, z: -20, r: 22, n: 10 }, { x: -40, z: 80, r: 18, n: 8 }],
  marks: [
    { kind: 'vortex', x: 30, z: 30, s: 1 },
    { kind: 'tower', x: 120, z: -110, s: 1.4 }, { kind: 'tower', x: 90, z: 140, s: 1.2 }, { kind: 'tower', x: -100, z: -60, s: 1.1 },
    { kind: 'tower', x: 160, z: 20, s: 1.6 }, { kind: 'wreck', x: -40, z: 80, s: 1.4, r: 0.8 }, { kind: 'wreck', x: 60, z: -120, s: 1.2, r: 3.1 },
    { kind: 'platform', x: -20, z: -170, s: 1.1, r: 0.6 }, { kind: 'crystal', x: 200, z: 40, s: 1.2 },
  ],
  pois: [],
  anchorage: true,
  port: 'Ankerplatz am Mahlstrom',
  loc: 'im Mahlstrom',
};

// Glutsee: ein Meer über einer offenen Spalte. Lava glüht durchs Wasser, die Luft flimmert, Drachen speien Feuer
const glut: ZoneDef = {
  id: 'glut', name: 'Die Glutsee', level: 40,
  islands: [
    { x: -220, z: -30, r: 32, peak: 26, seed: 101 }, { x: -70, z: -210, r: 28, peak: 22, seed: 102 }, { x: 170, z: -150, r: 34, peak: 30, seed: 103 },
    { x: 220, z: 140, r: 26, peak: 20, seed: 104 }, { x: -130, z: 220, r: 26, peak: 21, seed: 105 }, { x: 60, z: 230, r: 20, peak: 14, seed: 106 },
  ],
  sandbars: [{ x1: 60, z1: -60, x2: 105, z2: -95, w: 6, top: -1.2 }],
  harbor: null,
  safe: { x: -190, z: 90, r: 40 },
  outposts: [],
  spawn: { x: -180, z: 100, heading: Math.PI * 0.6 },
  foes: [
    { kind: 'drake', x: 60, z: 60 }, { kind: 'drake', x: -40, z: -90 }, { kind: 'drake', x: 210, z: -20 }, { kind: 'jelly', x: -80, z: 40 },
    { kind: 'jelly', x: 120, z: 130 }, { kind: 'crab', x: 20, z: 150 }, { kind: 'crab', x: 100, z: -200 }, { kind: 'worm', x: 150, z: 40 }, { kind: 'worm', x: -130, z: -130 },
    { kind: 'raider', x: -60, z: 140, design: 'leviathan' }, { kind: 'raider', x: 240, z: -240, design: 'panzerkreuzer' }, { kind: 'raider', x: 0, z: -250, design: 'panzerkreuzer' },
  ],
  boss: { name: 'Der Schlackenfürst', design: 'glutbrecher', x: 240, z: 250, level: 54, hp: 30000000, dmgMul: 18000, xp: 700000, gold: [240000, 320000] },
  tier: { lvl: 39, hp: 900, dmg: 3600, reward: 480 },
  palette: { water: ['#1c0b0a', '#552015', '#d0622c'], fog: '#6a3626', mix: 0.92, sand: ['#312826', '#282120', '#3c3230'], grass: ['#3e332b', '#332a24', '#4a3d32', '#2a221e'], rock: ['#251e1e', '#1d1818', '#302828'], crystal: ['#ff7a2a', '#ffd45a'] },
  look: { bed: { kind: 'risse', a: '#3a120a', b: '#ff5a14', vis: 0.52 }, shadow: '#ffe2d4', light: '#fff2e4', contrast: 1.1, sat: 1.12, mist: 0.2, mistColor: '#d08a66', heat: 0.8, motes: 'glut' },
  veg: 'karg',
  glimmer: { n: 34, blue: 0.35 },
  debris: [{ x: 90, z: 0, r: 18, n: 8 }],
  marks: [
    { kind: 'vent', x: -220, z: -30, s: 1.6 }, { kind: 'vent', x: 170, z: -150, s: 1.8 }, { kind: 'vent', x: -130, z: 220, s: 1.2 }, { kind: 'vent', x: -70, z: -210, s: 1.3 },
    { kind: 'crystal', x: 20, z: 10, s: 1.3 }, { kind: 'crystal', x: 130, z: 90, s: 1.1 }, { kind: 'crystal', x: -110, z: -50, s: 1 },
    { kind: 'wreck', x: 90, z: 0, s: 1.4, r: 0.9 }, { kind: 'platform', x: -20, z: 80, s: 1, r: 2.2 },
  ],
  pois: [],
  anchorage: true,
  port: 'Ankerplatz an der Glutsee',
  loc: 'in der Glutsee',
};

// Sternenmeer: spiegelglattes, nachtblaues Wasser über Einschlagkratern. Im Grund funkeln Splitter vom Himmel
const sternen: ZoneDef = {
  id: 'sternen', name: 'Das Sternenmeer', level: 50,
  islands: [
    { x: -210, z: 60, r: 28, peak: 20, seed: 111 }, { x: -110, z: -190, r: 26, peak: 18, seed: 112 }, { x: 150, z: -170, r: 30, peak: 24, seed: 113 },
    { x: 230, z: 100, r: 24, peak: 16, seed: 114 }, { x: -40, z: 230, r: 24, peak: 17, seed: 115 }, { x: 120, z: 250, r: 18, peak: 12, seed: 116 },
  ],
  sandbars: [{ x1: -70, z1: 60, x2: -30, z2: 90, w: 6, top: -1.1 }],
  harbor: null,
  safe: { x: -200, z: -60, r: 40 },
  outposts: [],
  spawn: { x: -190, z: -50, heading: Math.PI * 0.45 },
  foes: [
    { kind: 'ray', x: 40, z: 40 }, { kind: 'ray', x: -50, z: -80 }, { kind: 'ray', x: 180, z: 20 }, { kind: 'drake', x: 90, z: -110 }, { kind: 'drake', x: 60, z: 170 },
    { kind: 'jelly', x: -90, z: 20 }, { kind: 'jelly', x: 130, z: 90 }, { kind: 'worm', x: 10, z: -170 }, { kind: 'crab', x: -120, z: 150 },
    { kind: 'raider', x: 220, z: -80, design: 'glimmertitan' }, { kind: 'raider', x: -10, z: 130, design: 'leviathan' }, { kind: 'raider', x: 30, z: -250, design: 'glutbrecher' },
  ],
  boss: { name: 'Der Sternenfresser', design: 'sternenkoloss', x: 240, z: 240, level: 64, hp: 200000000, dmgMul: 150000, xp: 3200000, gold: [900000, 1200000] },
  tier: { lvl: 49, hp: 4000, dmg: 17000, reward: 1500 },
  palette: { water: ['#05071f', '#1c2064', '#5f74dc'], fog: '#20205a', mix: 0.92, sand: ['#3b3a54', '#32314a', '#464562'], grass: ['#3b4c7c', '#32406c', '#46598c', '#2a365c'], rock: ['#28283e', '#202034', '#33334c'], glow: 1, crystal: ['#8ad4ff', '#ff9ae8'] },
  look: { bed: { kind: 'sterne', a: '#5a78f0', b: '#f0a8e0', vis: 0.85 }, shadow: '#dde2ff', light: '#fbf6ff', contrast: 1.08, sat: 1.18, mist: 0.18, mistColor: '#8c94e8', motes: 'sterne' },
  veg: 'leucht',
  glimmer: { n: 48, blue: 0.7 },
  debris: [{ x: -20, z: -30, r: 18, n: 7 }],
  marks: [
    { kind: 'crystal', x: 10, z: 20, s: 1.7 }, { kind: 'crystal', x: 110, z: -40, s: 1.4 }, { kind: 'crystal', x: -100, z: -100, s: 1.2 }, { kind: 'crystal', x: 160, z: 170, s: 1.3 },
    { kind: 'crystal', x: -130, z: 100, s: 1.1 }, { kind: 'coral', x: 60, z: 100, s: 1.2 }, { kind: 'coral', x: -20, z: -30, s: 1.1 }, { kind: 'wreck', x: 80, z: -200, s: 1.4, r: 2.6 },
  ],
  pois: [],
  anchorage: true,
  port: 'Ankerplatz im Sternenmeer',
  loc: 'im Sternenmeer',
};

// Kern bleibt, ringsum entsteht das weite Meer (src/world/worldgen.ts)
for (const z of [bucht, leucht, rost, schwefel, nebel, eis, abgrund, mahlstrom, glut, sternen]) expandZone(z);

export const ZONES: Record<ZoneId, ZoneDef> = { bucht, leucht, rost, schwefel, nebel, eis, abgrund, mahlstrom, glut, sternen };
export const ZONE_ORDER: ZoneId[] = ['bucht', 'leucht', 'rost', 'schwefel', 'nebel', 'eis', 'abgrund', 'mahlstrom', 'glut', 'sternen'];

/** aktives Seegebiet im Spiel (der Server übergibt die Zone direkt) */
let active: ZoneDef = bucht;
export const zone = () => active;
export function setZone(id: string | null | undefined) { active = ZONES[(id ?? 'bucht') as ZoneId] ?? bucht; return active; }

export { ringOf };
/** alle sicheren Liegeplätze: Hafen bzw. Ankerplatz und die Aussenposten */
export function safeSpots(zn: ZoneDef): { x: number; z: number; r: number; name: string }[] {
  return [{ ...zn.safe, name: zn.port }, ...zn.outposts];
}
/** nächster sicherer Liegeplatz */
export function nearestSafe(zn: ZoneDef, x: number, z: number) {
  let best = safeSpots(zn)[0], bd = Infinity;
  for (const s of safeSpots(zn)) { const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = s; } }
  return best;
}
/** in welchem sicheren Liegeplatz liegt die Stelle? */
export function safeAt(zn: ZoneDef, x: number, z: number) {
  for (const s of safeSpots(zn)) if (Math.hypot(x - s.x, z - s.z) < s.r) return s;
  return null;
}
/** Stärke der Gegner an einer Stelle: je weiter draussen, desto stärker – und lohnender */
export function tierAt(zn: ZoneDef, x: number, z: number) {
  const r = ringOf(x, z), T = zn.tier;
  return { lvl: T.lvl + r * 2, hp: T.hp * (1 + 0.25 * r), dmg: T.dmg * (1 + 0.15 * r), reward: T.reward * (1 + 0.3 * r) };
}
