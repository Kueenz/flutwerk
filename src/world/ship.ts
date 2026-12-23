// Schiffe: aus Bauteilen zusammengesetzt, je Klasse ein eigener Bauplan. Fahren per Klick, schaukeln auf den Wellen.
import * as THREE from 'three';
import { box, cyl, beam, merge, paint, place, canvasTexture } from '../gfx/geo';
import { flatMat, addWorldFX } from '../gfx/materials';
import { hullGeometry, hullTexture, deckTexture, sailTexture, flagTexture, widthProfile, sheerAt, HullShape, SailLook, SAIL_PLAYER, SAIL_RAIDER } from './hull';
import { Heightmap } from './heightmap';
import { waveHeight, depthDamp } from '../gfx/waves';
import { Particles } from '../gfx/particles';
import { clamp, lerp, HALF } from '../config';
import { LIGHTS } from '../gfx/lights';
import type { ShipKey } from '../game/progress';

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

interface Sail { mesh: THREE.Mesh; base: Float32Array; weight: Float32Array; axis: 0 | 2 }

// Aussehen und Grundwerte eines Schiffstyps
export interface ShipLook {
  name: string; stripe: string; cabinWall: string; cabinRoof: string;
  sail: SailLook; flag: 'flutwerk' | 'raider'; light: boolean; maxSpeed: number; hp: number;
}
export const PLAYER_LOOK: ShipLook = { name: 'FLUTWERK', stripe: '#2e8b88', cabinWall: '#ead9b8', cabinRoof: '#2f7d7a', sail: SAIL_PLAYER, flag: 'flutwerk', light: true, maxSpeed: 17, hp: 1000 };
export const RAIDER_LOOK: ShipLook = { name: 'ROSTZAHN', stripe: '#8a2a20', cabinWall: '#5a4a40', cabinRoof: '#3a2a24', sail: SAIL_RAIDER, flag: 'raider', light: false, maxSpeed: 12.5, hp: 700 };

// ---------------------------------------------------------------- Baupläne
interface SquareSail { yTop: number; wTop: number; yBot: number; wBot: number; emblem?: boolean }
interface GaffSail { yTop: number; yBot: number; len: number; slope: number; emblem?: boolean }
interface MastDef { z: number; h: number; r?: number; nest?: number; square?: SquareSail[]; gaff?: GaffSail }
export interface ShipDesign {
  shape: HullShape; deckY: number; kind: 'wood' | 'iron' | 'ghost' | 'raft';
  cabin: { z: number; w: number; h: number; d: number };
  masts: MastDef[]; flagMast: number;
  jibs: { y: number; z: number; c: number }[]; bowsprit: number;
  cannons: number[]; hatch: number | null; ports?: boolean; ram?: boolean;
  /** leuchtende Kristalle und Segel (Glimmerklipper) */
  glow?: string;
  /** Galionsfigur Drachenkopf bzw. leuchtender Reaktor mittschiffs */
  figure?: 'drache' | 'reaktor';
  /** Name am Heck (Geisterschiffe) */
  title?: string;
  chimney: 'small' | 'big' | 'funnels' | null;
  /** Dampfschiffe: grosse Schlote (lokal z, Radius, Höhe über der Kajüte); band = Farbring */
  funnels?: { z: number; r: number; h: number }[];
  /** drehbare Geschütztürme (z, Grösse), Beiboote (z), Tesla-Spulen (z, Höhe) */
  turrets?: [number, number][]; boats?: number[]; tesla?: [number, number][];
  barrels: [number, number][]; crates: [number, number][]; coils: [number, number][];
}

export const DESIGNS: Record<ShipKey, ShipDesign> = {
  floss: {
    shape: { L: 7.5, B: 3.8, keel: -0.4, sheerMid: 0.3 }, deckY: 0.42, kind: 'raft',
    cabin: { z: -2.3, w: 1.8, h: 1.15, d: 1.6 },
    masts: [{ z: 0.8, h: 5.4, r: 0.1, square: [{ yTop: 5.2, wTop: 2.8, yBot: 1.5, wBot: 3.2, emblem: true }] }], flagMast: 0,
    jibs: [], bowsprit: 0, cannons: [0.4], hatch: null, chimney: null,
    barrels: [[0.95, 2.4]], crates: [[-0.95, 2.3]], coils: [[0.9, -0.5]],
  },
  kutter: {
    shape: { L: 12, B: 4.4, keel: -1.25, sheerMid: 1.0 }, deckY: 0.55, kind: 'wood',
    cabin: { z: -4.1, w: 2.6, h: 1.55, d: 3.0 },
    masts: [
      { z: 0.4, h: 10.1, r: 0.17, nest: 8.9, square: [{ yTop: 4.3, wTop: 5.1, yBot: 1.95, wBot: 5.5, emblem: true }, { yTop: 7.8, wTop: 4.0, yBot: 4.55, wBot: 5.0 }] },
      { z: 3.6, h: 7.9, r: 0.15, square: [{ yTop: 3.9, wTop: 4.1, yBot: 1.95, wBot: 4.5 }, { yTop: 6.7, wTop: 3.1, yBot: 4.15, wBot: 4.1 }] },
    ], flagMast: 0,
    jibs: [{ y: 8.1, z: 3.75, c: 0.97 }], bowsprit: 3.5, cannons: [-1.3, 0.9, 2.7], hatch: -0.7, chimney: 'small',
    barrels: [[1.0, 1.9], [-1.1, 1.6], [-0.6, 2.3]], crates: [[0.95, -1.75]], coils: [[-0.9, 3.3], [0.8, -0.2], [-1.0, -1.0]],
  },
  schoner: {
    shape: { L: 13.5, B: 4.0, keel: -1.3, sheerMid: 0.95 }, deckY: 0.5, kind: 'wood',
    cabin: { z: -5.0, w: 2.3, h: 1.25, d: 2.6 },
    masts: [
      { z: -1.2, h: 11.8, r: 0.17, gaff: { yTop: 9.8, yBot: 2.75, len: 4.9, slope: 0.9, emblem: true } },
      { z: 2.8, h: 10.8, r: 0.16, gaff: { yTop: 8.4, yBot: 1.85, len: 3.5, slope: 0.8 }, square: [{ yTop: 10.7, wTop: 2.6, yBot: 8.95, wBot: 3.3 }] },
    ], flagMast: 0,
    jibs: [{ y: 8.9, z: 2.95, c: 0.55 }, { y: 10.2, z: 2.95, c: 1 }], bowsprit: 4.3, cannons: [-2.6, -0.1, 2.2], hatch: 0.85, chimney: 'small',
    barrels: [[0.85, -2.7], [-0.85, -2.95]], crates: [[0.8, 1.9]], coils: [[-0.8, 4.0], [0.75, -0.6], [-0.85, -0.4]],
  },
  fregatte: {
    shape: { L: 16, B: 5.2, keel: -1.55, sheerMid: 1.2 }, deckY: 0.75, kind: 'wood', ports: true,
    cabin: { z: -5.9, w: 3.5, h: 1.8, d: 4.0 },
    masts: [
      { z: -2.9, h: 9.4, r: 0.15, square: [{ yTop: 5.4, wTop: 4.0, yBot: 3.0, wBot: 4.6 }, { yTop: 8.7, wTop: 3.1, yBot: 5.7, wBot: 3.8 }] },
      { z: 0.9, h: 12.8, r: 0.21, nest: 10.6, square: [{ yTop: 5.5, wTop: 6.0, yBot: 2.4, wBot: 6.6, emblem: true }, { yTop: 9.1, wTop: 4.8, yBot: 5.8, wBot: 5.8 }, { yTop: 12.1, wTop: 3.4, yBot: 9.4, wBot: 4.4 }] },
      { z: 4.7, h: 11.4, r: 0.19, nest: 9.4, square: [{ yTop: 5.1, wTop: 5.2, yBot: 2.4, wBot: 5.8 }, { yTop: 8.5, wTop: 4.2, yBot: 5.4, wBot: 5.0 }, { yTop: 11.0, wTop: 3.0, yBot: 8.8, wBot: 3.8 }] },
    ], flagMast: 1,
    jibs: [{ y: 10.2, z: 4.85, c: 0.6 }, { y: 11.3, z: 4.85, c: 1 }], bowsprit: 4.2, cannons: [-2.3, -0.3, 1.7, 3.6], hatch: 2.8, chimney: 'small',
    barrels: [[1.4, -1.4], [-1.4, -1.7], [-0.9, -1.0]], crates: [[1.3, 3.2]], coils: [[-1.2, 6.0], [1.1, 0.1], [-1.2, 0.3]],
  },
  panzerbarke: {
    shape: { L: 14.5, B: 5.6, keel: -1.35, sheerMid: 1.1 }, deckY: 0.65, kind: 'iron', ram: true,
    cabin: { z: -4.3, w: 3.8, h: 2.1, d: 4.2 },
    masts: [
      { z: 1.1, h: 10.0, r: 0.21, nest: 8.6, square: [{ yTop: 5.3, wTop: 5.6, yBot: 2.5, wBot: 6.2, emblem: true }, { yTop: 8.4, wTop: 4.2, yBot: 5.6, wBot: 5.2 }] },
      { z: 4.7, h: 7.6, r: 0.16, gaff: { yTop: 6.9, yBot: 2.0, len: 2.6, slope: 0.6 } },
    ], flagMast: 0,
    jibs: [{ y: 7.7, z: 4.85, c: 0.92 }], bowsprit: 2.2, cannons: [-1.9, -0.1, 1.9, 3.5], hatch: 2.9, chimney: 'big',
    barrels: [[1.6, -1.2], [-1.6, -1.0]], crates: [[1.5, 2.9], [-1.5, 3.1]], coils: [[-1.3, 5.2], [1.2, 0.0]],
  },
  sturmvogel: {
    shape: { L: 15, B: 4.3, keel: -1.4, sheerMid: 1.0 }, deckY: 0.6, kind: 'wood', ports: true,
    cabin: { z: -5.5, w: 2.6, h: 1.4, d: 2.8 },
    masts: [
      { z: -3.0, h: 10.6, r: 0.15, gaff: { yTop: 8.8, yBot: 2.4, len: 3.6, slope: 0.85 } },
      { z: 0.6, h: 13.2, r: 0.19, nest: 11.0, square: [{ yTop: 5.2, wTop: 5.2, yBot: 2.3, wBot: 5.8, emblem: true }, { yTop: 8.8, wTop: 4.2, yBot: 5.5, wBot: 5.0 }, { yTop: 12.4, wTop: 3.0, yBot: 9.1, wBot: 3.9 }] },
      { z: 4.1, h: 11.2, r: 0.17, square: [{ yTop: 4.9, wTop: 4.4, yBot: 2.3, wBot: 4.9 }, { yTop: 8.2, wTop: 3.5, yBot: 5.2, wBot: 4.3 }, { yTop: 10.8, wTop: 2.5, yBot: 8.5, wBot: 3.2 }] },
    ], flagMast: 1,
    jibs: [{ y: 9.6, z: 4.25, c: 0.6 }, { y: 10.9, z: 4.25, c: 1 }], bowsprit: 4.6, cannons: [-2.8, -0.9, 1.0, 2.9], hatch: 2.3, chimney: null,
    barrels: [[1.2, -1.6], [-1.2, -1.9]], crates: [[1.1, 2.4]], coils: [[-1.0, 5.3], [0.95, -0.3], [-1.05, -0.1]],
  },
  flutbrecher: {
    shape: { L: 18, B: 6.0, keel: -1.7, sheerMid: 1.3 }, deckY: 0.85, kind: 'iron', ports: true, ram: true,
    cabin: { z: -6.7, w: 4.2, h: 2.2, d: 4.2 },
    masts: [
      { z: -3.4, h: 10.8, r: 0.19, nest: 9.2, square: [{ yTop: 5.6, wTop: 4.8, yBot: 3.0, wBot: 5.4 }, { yTop: 9.6, wTop: 3.7, yBot: 6.0, wBot: 4.5 }] },
      { z: 1.0, h: 14.0, r: 0.24, nest: 11.8, square: [{ yTop: 6.0, wTop: 6.8, yBot: 2.6, wBot: 7.4, emblem: true }, { yTop: 10.0, wTop: 5.4, yBot: 6.3, wBot: 6.5 }, { yTop: 13.3, wTop: 3.8, yBot: 10.3, wBot: 4.9 }] },
      { z: 5.3, h: 12.0, r: 0.21, nest: 10.0, square: [{ yTop: 5.5, wTop: 5.8, yBot: 2.6, wBot: 6.4 }, { yTop: 9.2, wTop: 4.6, yBot: 5.8, wBot: 5.6 }, { yTop: 11.6, wTop: 3.2, yBot: 9.5, wBot: 4.0 }] },
    ], flagMast: 1,
    jibs: [{ y: 10.8, z: 5.45, c: 0.6 }, { y: 11.9, z: 5.45, c: 1 }], bowsprit: 3.4, cannons: [-3.6, -1.6, 0.4, 2.4, 4.3], hatch: 3.2, chimney: 'big',
    barrels: [[1.9, -1.4], [-1.9, -1.2], [1.8, -2.2]], crates: [[1.8, 2.6], [-1.8, 2.8]], coils: [[-1.5, 6.6], [1.4, -0.4], [-1.5, -0.2]],
  },
  glimmerklipper: {
    shape: { L: 16.5, B: 4.0, keel: -1.45, sheerMid: 0.9 }, deckY: 0.55, kind: 'wood', glow: '#6fffe0',
    cabin: { z: -6.1, w: 2.4, h: 1.3, d: 2.8 },
    masts: [
      { z: -2.6, h: 12.4, r: 0.16, square: [{ yTop: 5.0, wTop: 4.6, yBot: 2.4, wBot: 5.0 }, { yTop: 8.6, wTop: 3.8, yBot: 5.3, wBot: 4.4 }, { yTop: 11.8, wTop: 2.8, yBot: 8.9, wBot: 3.5 }] },
      { z: 1.2, h: 14.6, r: 0.19, nest: 12.2, square: [{ yTop: 5.3, wTop: 5.4, yBot: 2.3, wBot: 5.9, emblem: true }, { yTop: 9.2, wTop: 4.5, yBot: 5.6, wBot: 5.2 }, { yTop: 13.9, wTop: 3.1, yBot: 9.5, wBot: 4.2 }] },
      { z: 4.8, h: 12.8, r: 0.17, square: [{ yTop: 5.0, wTop: 4.4, yBot: 2.3, wBot: 4.8 }, { yTop: 8.6, wTop: 3.6, yBot: 5.3, wBot: 4.2 }, { yTop: 12.2, wTop: 2.6, yBot: 8.9, wBot: 3.3 }] },
    ], flagMast: 1,
    jibs: [{ y: 10.6, z: 4.95, c: 0.55 }, { y: 12.1, z: 4.95, c: 1 }], bowsprit: 5.0, cannons: [-3.4, -1.2, 1.0, 3.2], hatch: 3.0, chimney: null,
    barrels: [[0.95, -3.6], [-0.95, -3.9]], crates: [[0.9, 2.2]], coils: [[-0.85, 6.2], [0.8, -0.2], [-0.85, -0.3]],
  },
  irrlicht: {
    shape: { L: 13, B: 4.3, keel: -1.3, sheerMid: 1.05 }, deckY: 0.6, kind: 'ghost',
    cabin: { z: -4.5, w: 2.5, h: 1.5, d: 2.9 },
    masts: [
      { z: 0.3, h: 11.0, r: 0.17, nest: 9.6, square: [{ yTop: 4.7, wTop: 5.0, yBot: 2.1, wBot: 5.6, emblem: true }, { yTop: 8.5, wTop: 4.0, yBot: 5.0, wBot: 5.0 }] },
      { z: 3.9, h: 9.0, r: 0.15, square: [{ yTop: 4.4, wTop: 4.2, yBot: 2.1, wBot: 4.7 }, { yTop: 7.6, wTop: 3.2, yBot: 4.7, wBot: 4.2 }] },
    ], flagMast: 0,
    jibs: [{ y: 8.9, z: 4.05, c: 0.95 }], bowsprit: 3.5, cannons: [-1.5, 0.8, 2.8], hatch: -0.8, chimney: null,
    barrels: [[1.0, 2.1], [-1.1, 1.8]], crates: [[0.95, -1.9]], coils: [[-0.95, -0.9], [0.85, -0.3]],
  },
  nebelgaleone: {
    shape: { L: 21, B: 6.6, keel: -1.9, sheerMid: 1.5 }, deckY: 0.95, kind: 'ghost', ports: true, title: 'NEBELGALEONE',
    cabin: { z: -7.6, w: 4.6, h: 2.6, d: 4.6 },
    masts: [
      { z: -4.2, h: 12.4, r: 0.2, nest: 10.4, square: [{ yTop: 6.0, wTop: 5.4, yBot: 3.0, wBot: 6.0 }, { yTop: 10.0, wTop: 4.2, yBot: 6.4, wBot: 5.0 }] },
      { z: 0.6, h: 16.0, r: 0.26, nest: 13.6, square: [{ yTop: 6.6, wTop: 7.6, yBot: 2.8, wBot: 8.2, emblem: true }, { yTop: 11.2, wTop: 6.0, yBot: 7.0, wBot: 7.2 }, { yTop: 15.2, wTop: 4.2, yBot: 11.6, wBot: 5.4 }] },
      { z: 5.4, h: 13.6, r: 0.22, nest: 11.6, square: [{ yTop: 6.2, wTop: 6.4, yBot: 2.8, wBot: 7.0 }, { yTop: 10.4, wTop: 5.0, yBot: 6.6, wBot: 6.0 }, { yTop: 13.0, wTop: 3.4, yBot: 10.8, wBot: 4.2 }] },
    ], flagMast: 1,
    jibs: [{ y: 11.6, z: 5.6, c: 0.6 }, { y: 13.0, z: 5.6, c: 1 }], bowsprit: 5.0, cannons: [-4.4, -2.2, 0, 2.2, 4.4], hatch: 3.0, chimney: null,
    barrels: [[2.2, -2.0], [-2.2, -1.8]], crates: [[2.0, 3.0], [-2.0, 3.2]], coils: [[-1.8, 7.4], [1.7, -0.6], [-1.8, -0.4]],
  },
  nebelkaiserin: {
    shape: { L: 28, B: 8.2, keel: -2.4, sheerMid: 1.9 }, deckY: 1.15, kind: 'ghost', ports: true, title: 'NEBELKAISERIN',
    cabin: { z: -10.4, w: 6.0, h: 3.2, d: 5.6 },
    masts: [
      { z: -6.6, h: 14.0, r: 0.24, nest: 11.8, square: [{ yTop: 6.8, wTop: 6.4, yBot: 3.4, wBot: 7.0 }, { yTop: 11.2, wTop: 5.0, yBot: 7.2, wBot: 6.0 }, { yTop: 13.6, wTop: 3.4, yBot: 11.6, wBot: 4.2 }] },
      { z: -1.6, h: 18.5, r: 0.3, nest: 15.6, square: [{ yTop: 7.4, wTop: 9.0, yBot: 3.2, wBot: 9.8, emblem: true }, { yTop: 12.6, wTop: 7.2, yBot: 7.8, wBot: 8.6 }, { yTop: 17.6, wTop: 5.0, yBot: 13.0, wBot: 6.4 }] },
      { z: 3.6, h: 17.0, r: 0.28, nest: 14.4, square: [{ yTop: 7.0, wTop: 8.2, yBot: 3.2, wBot: 9.0 }, { yTop: 11.8, wTop: 6.6, yBot: 7.4, wBot: 7.8 }, { yTop: 16.2, wTop: 4.6, yBot: 12.2, wBot: 5.8 }] },
      { z: 8.4, h: 14.6, r: 0.24, nest: 12.4, square: [{ yTop: 6.6, wTop: 6.8, yBot: 3.2, wBot: 7.4 }, { yTop: 11.0, wTop: 5.4, yBot: 7.0, wBot: 6.4 }, { yTop: 14.0, wTop: 3.6, yBot: 11.4, wBot: 4.6 }] },
    ], flagMast: 1,
    jibs: [{ y: 12.4, z: 8.6, c: 0.55 }, { y: 14.0, z: 8.6, c: 1 }], bowsprit: 6.5, cannons: [-7.5, -5.0, -2.5, 0, 2.5, 5.0, 7.5], hatch: 1.0, chimney: null,
    barrels: [[2.8, -4.0], [-2.8, -3.6], [2.6, 6.0]], crates: [[2.6, 1.2], [-2.6, 1.6], [-2.4, 6.2]], coils: [[-2.2, 10.6], [2.2, -0.4], [-2.4, -1.0]],
  },
  schillerschoner: {
    shape: { L: 14.5, B: 4.2, keel: -1.35, sheerMid: 1.0 }, deckY: 0.55, kind: 'wood', glow: '#ff9cf2',
    cabin: { z: -5.4, w: 2.4, h: 1.3, d: 2.7 },
    masts: [
      { z: -1.4, h: 12.6, r: 0.17, gaff: { yTop: 10.4, yBot: 2.8, len: 5.2, slope: 0.9, emblem: true } },
      { z: 3.0, h: 11.6, r: 0.16, gaff: { yTop: 9.0, yBot: 1.9, len: 3.8, slope: 0.8 }, square: [{ yTop: 11.5, wTop: 2.8, yBot: 9.6, wBot: 3.5 }] },
    ], flagMast: 0,
    jibs: [{ y: 9.6, z: 3.15, c: 0.55 }, { y: 10.9, z: 3.15, c: 1 }], bowsprit: 4.6, cannons: [-2.8, -0.4, 2.0, 4.0], hatch: 0.9, chimney: null,
    barrels: [[0.9, -2.9], [-0.9, -3.1]], crates: [[0.85, 2.2]], coils: [[-0.85, 4.4], [0.8, -0.6], [-0.9, -0.4]],
  },
  kalmarjaeger: {
    shape: { L: 17, B: 5.8, keel: -1.6, sheerMid: 1.2 }, deckY: 0.8, kind: 'iron', ram: true, ports: true,
    cabin: { z: -6.2, w: 3.8, h: 2.0, d: 3.8 },
    masts: [
      { z: -3.0, h: 10.2, r: 0.18, gaff: { yTop: 8.6, yBot: 2.6, len: 3.8, slope: 0.8 } },
      { z: 1.0, h: 13.0, r: 0.22, nest: 11.0, square: [{ yTop: 5.8, wTop: 6.0, yBot: 2.6, wBot: 6.6, emblem: true }, { yTop: 9.6, wTop: 4.8, yBot: 6.1, wBot: 5.8 }, { yTop: 12.4, wTop: 3.4, yBot: 9.9, wBot: 4.4 }] },
      { z: 4.8, h: 11.0, r: 0.19, square: [{ yTop: 5.4, wTop: 5.0, yBot: 2.6, wBot: 5.6 }, { yTop: 8.8, wTop: 4.0, yBot: 5.7, wBot: 4.8 }] },
    ], flagMast: 1,
    jibs: [{ y: 9.8, z: 5.0, c: 0.6 }, { y: 10.8, z: 5.0, c: 1 }], bowsprit: 3.0, cannons: [-3.2, -1.0, 1.2, 3.4], hatch: 3.0, chimney: 'big',
    barrels: [[1.8, -1.6], [-1.8, -1.4], [1.7, -2.4]], crates: [[1.7, 2.4], [-1.7, 2.6]], coils: [[-1.4, 6.2], [1.3, -0.3], [-1.4, -0.1]],
  },
  dampffregatte: {
    shape: { L: 22, B: 6.4, keel: -1.9, sheerMid: 1.35 }, deckY: 0.9, kind: 'iron', ports: true,
    cabin: { z: -7.6, w: 4.6, h: 2.4, d: 4.4 },
    masts: [
      { z: -2.8, h: 14.0, r: 0.24, nest: 11.6, square: [{ yTop: 6.2, wTop: 6.6, yBot: 3.0, wBot: 7.2, emblem: true }, { yTop: 10.2, wTop: 5.2, yBot: 6.6, wBot: 6.2 }] },
      { z: 6.4, h: 12.0, r: 0.2, nest: 10.0, square: [{ yTop: 5.6, wTop: 5.4, yBot: 2.8, wBot: 6.0 }, { yTop: 9.2, wTop: 4.2, yBot: 6.0, wBot: 5.0 }] },
    ], flagMast: 0,
    jibs: [{ y: 10.4, z: 6.6, c: 0.6 }, { y: 11.4, z: 6.6, c: 1 }], bowsprit: 3.6, cannons: [-6.2, -3.8, -1.4, 1.0, 3.4, 5.8], hatch: null, turrets: [[4.2, 0.85]], boats: [-0.6],
    chimney: 'funnels', funnels: [{ z: 1.4, r: 0.85, h: 5.2 }],
    barrels: [[2.2, -3.0], [-2.2, -2.8], [2.1, 8.2]], crates: [[2.0, -1.2], [-2.0, -1.0]], coils: [[-1.8, 8.4], [1.8, 4.6], [-1.9, 4.4]],
  },
  panzerkreuzer: {
    shape: { L: 27, B: 7.4, keel: -2.2, sheerMid: 1.5 }, deckY: 1.05, kind: 'iron', ports: true, ram: true,
    cabin: { z: -8.8, w: 5.4, h: 3.2, d: 5.2 },
    masts: [
      { z: 4.8, h: 15.0, r: 0.26, nest: 12.6, square: [{ yTop: 7.4, wTop: 6.4, yBot: 3.8, wBot: 7.0, emblem: true }, { yTop: 11.6, wTop: 4.8, yBot: 8.0, wBot: 5.8 }] },
    ], flagMast: 0,
    jibs: [{ y: 12.2, z: 5.0, c: 1 }], bowsprit: 2.0, cannons: [-9.6, -6.4, -3.2, 0, 3.2, 6.4, 9.6], hatch: null, turrets: [[2.3, 1.0], [8.2, 1.0]], boats: [-2.1],
    chimney: 'funnels', funnels: [{ z: -3.8, r: 1.0, h: 6.2 }, { z: -0.4, r: 1.0, h: 6.2 }],
    barrels: [[2.6, -4.0], [-2.6, -3.8], [2.5, 10.2]], crates: [[2.4, 1.6], [-2.4, 1.8]], coils: [[-2.2, 10.6], [2.2, 7.2], [-2.3, 7.0]],
  },
  leviathan: {
    shape: { L: 33, B: 8.6, keel: -2.6, sheerMid: 1.7 }, deckY: 1.2, kind: 'iron', ports: true, ram: true,
    cabin: { z: -11.2, w: 6.2, h: 3.8, d: 6.0 },
    masts: [
      { z: 9.6, h: 16.0, r: 0.28, nest: 13.4, square: [{ yTop: 7.8, wTop: 7.0, yBot: 4.0, wBot: 7.8, emblem: true }, { yTop: 12.4, wTop: 5.4, yBot: 8.4, wBot: 6.4 }] },
      { z: -6.4, h: 13.0, r: 0.24, gaff: { yTop: 11.0, yBot: 3.6, len: 4.6, slope: 0.8 } },
    ], flagMast: 0,
    jibs: [{ y: 13.0, z: 9.8, c: 1 }], bowsprit: 2.4, cannons: [-11.9, -8.5, -5.1, -1.7, 1.7, 5.1, 8.5, 11.9], hatch: null, turrets: [[7.1, 1.1], [12.6, 1.05]], boats: [-1.0, 2.6],
    chimney: 'funnels', funnels: [{ z: -2.8, r: 1.1, h: 7.0 }, { z: 0.8, r: 1.1, h: 7.0 }, { z: 4.4, r: 1.1, h: 7.0 }],
    barrels: [[3.0, -5.0], [-3.0, -4.8], [3.0, 13.6]], crates: [[2.9, 7.0], [-2.9, 7.2]], coils: [[-2.6, 13.8], [2.6, -1.6], [-2.7, -1.8]],
  },
  glimmertitan: {
    shape: { L: 40, B: 10, keel: -3.0, sheerMid: 2.0 }, deckY: 1.4, kind: 'iron', ports: true, ram: true, glow: '#7fe8ff', title: 'GLIMMER-TITAN',
    cabin: { z: -13.6, w: 7.2, h: 4.4, d: 7.0 },
    masts: [
      { z: 12.0, h: 19.0, r: 0.32, nest: 16.0, square: [{ yTop: 8.6, wTop: 8.4, yBot: 4.4, wBot: 9.2, emblem: true }, { yTop: 14.0, wTop: 6.4, yBot: 9.2, wBot: 7.6 }, { yTop: 18.2, wTop: 4.4, yBot: 14.6, wBot: 5.6 }] },
      { z: -7.6, h: 16.0, r: 0.28, nest: 13.6, square: [{ yTop: 8.0, wTop: 7.0, yBot: 4.2, wBot: 7.8 }, { yTop: 12.8, wTop: 5.4, yBot: 8.6, wBot: 6.4 }] },
    ], flagMast: 0,
    jibs: [{ y: 15.0, z: 12.2, c: 0.6 }, { y: 16.6, z: 12.2, c: 1 }], bowsprit: 4.0, cannons: [-15.3, -11.9, -8.5, -5.1, -1.7, 1.7, 5.1, 8.5, 11.9, 15.3], hatch: null, turrets: [[8.6, 1.4], [15.6, 1.2]], boats: [-1.3, 2.9],
    chimney: 'funnels', funnels: [{ z: -3.4, r: 1.3, h: 8.4 }, { z: 0.8, r: 1.3, h: 8.4 }, { z: 5.0, r: 1.3, h: 8.4 }],
    barrels: [[3.6, -6.0], [-3.6, -5.8], [3.5, 16.6]], crates: [[3.4, 8.6], [-3.4, 8.8], [-3.3, 17.0]], coils: [[-3.0, 17.4], [3.0, -2.0], [-3.1, -2.2]],
  },
  sturmrufer: {
    shape: { L: 19, B: 5.4, keel: -1.65, sheerMid: 1.15 }, deckY: 0.75, kind: 'wood', ports: true, glow: '#9ac8ff', title: 'STURMRUFER',
    cabin: { z: -6.8, w: 3.6, h: 1.9, d: 3.6 },
    masts: [
      { z: -3.6, h: 12.6, r: 0.19, nest: 10.4, square: [{ yTop: 5.6, wTop: 5.2, yBot: 2.8, wBot: 5.8 }, { yTop: 9.4, wTop: 4.1, yBot: 6.0, wBot: 4.9 }, { yTop: 12.0, wTop: 2.9, yBot: 9.7, wBot: 3.7 }] },
      { z: 2.4, h: 14.4, r: 0.22, nest: 12.2, square: [{ yTop: 6.0, wTop: 6.2, yBot: 2.7, wBot: 6.8, emblem: true }, { yTop: 10.0, wTop: 4.9, yBot: 6.3, wBot: 5.9 }, { yTop: 13.7, wTop: 3.4, yBot: 10.4, wBot: 4.5 }] },
    ], flagMast: 1,
    jibs: [{ y: 11.2, z: 2.6, c: 0.6 }, { y: 12.6, z: 2.6, c: 1 }], bowsprit: 4.2, cannons: [-4.2, -2.1, 0, 2.1, 4.2], hatch: null, chimney: null, tesla: [[-0.6, 3.4], [5.6, 2.8]],
    barrels: [[1.6, -2.4], [-1.6, -2.2]], crates: [[1.5, 3.8], [-1.5, 4.0]], coils: [[-1.3, 7.2], [1.2, -1.8], [-1.35, -1.6]],
  },
  drachenboot: {
    shape: { L: 24, B: 6.2, keel: -1.9, sheerMid: 1.4 }, deckY: 0.85, kind: 'wood', ports: true, glow: '#ff7a3a', figure: 'drache', title: 'DRACHENBOOT',
    cabin: { z: -8.4, w: 4.2, h: 2.2, d: 4.2 },
    masts: [
      { z: -3.4, h: 13.2, r: 0.22, nest: 11.0, square: [{ yTop: 6.4, wTop: 6.4, yBot: 2.9, wBot: 7.2 }, { yTop: 11.0, wTop: 4.8, yBot: 6.9, wBot: 6.0 }] },
      { z: 3.2, h: 15.4, r: 0.25, nest: 13.0, square: [{ yTop: 7.2, wTop: 8.0, yBot: 2.9, wBot: 9.0, emblem: true }, { yTop: 12.6, wTop: 5.8, yBot: 7.8, wBot: 7.4 }] },
    ], flagMast: 1,
    jibs: [{ y: 12.8, z: 3.4, c: 0.7 }], bowsprit: 1.2, cannons: [-6.4, -4.0, -1.6, 0.8, 3.2, 5.6], hatch: 0.2, chimney: null, turrets: [[7.4, 0.8]],
    barrels: [[1.9, -2.6], [-1.9, -2.4], [1.8, 5.4]], crates: [[1.8, -4.6], [-1.8, 5.2]], coils: [[-1.6, 9.2], [1.6, 0.6], [-1.7, 0.8]],
  },
  glutbrecher: {
    shape: { L: 45, B: 11.2, keel: -3.3, sheerMid: 2.2 }, deckY: 1.55, kind: 'iron', ports: true, ram: true, glow: '#ff7a2a', title: 'GLUTBRECHER',
    cabin: { z: -15.4, w: 8.0, h: 5.0, d: 7.6 },
    masts: [
      { z: 9.8, h: 20.5, r: 0.36, nest: 17.4, square: [{ yTop: 9.4, wTop: 9.2, yBot: 4.8, wBot: 10.0, emblem: true }, { yTop: 15.4, wTop: 7.0, yBot: 10.0, wBot: 8.4 }] },
    ], flagMast: 0,
    jibs: [{ y: 17.4, z: 10.0, c: 1 }], bowsprit: 3.6, cannons: [-17.4, -14.2, -11.0, -7.8, -4.6, -1.4, 1.8, 5.0, 8.2, 11.4, 14.6], hatch: null, turrets: [[6.0, 1.4], [13.6, 1.6], [18.4, 1.1]], boats: [-8.6, 2.6],
    chimney: 'funnels', funnels: [{ z: -6.6, r: 1.45, h: 9.0 }, { z: -3.0, r: 1.45, h: 9.6 }, { z: 0.6, r: 1.45, h: 9.0 }],
    barrels: [[4.0, -9.6], [-4.0, -9.4], [3.9, 16.4]], crates: [[3.8, 9.6], [-3.8, 9.8], [-3.6, 16.8]], coils: [[-3.4, 19.4], [3.4, -1.0], [-3.5, -1.2]],
  },
  sternenkoloss: {
    shape: { L: 51, B: 12.4, keel: -3.6, sheerMid: 2.4 }, deckY: 1.7, kind: 'iron', ports: true, ram: true, glow: '#a89aff', figure: 'reaktor', title: 'STERNENKOLOSS',
    cabin: { z: -17.6, w: 8.8, h: 5.6, d: 8.4 },
    masts: [
      { z: 12.4, h: 22.0, r: 0.38, nest: 18.6, square: [{ yTop: 10.0, wTop: 9.8, yBot: 5.2, wBot: 10.8, emblem: true }, { yTop: 16.4, wTop: 7.4, yBot: 10.7, wBot: 8.9 }, { yTop: 21.2, wTop: 5.0, yBot: 17.0, wBot: 6.4 }] },
    ], flagMast: 0,
    jibs: [{ y: 17.4, z: 12.6, c: 0.6 }, { y: 19.2, z: 12.6, c: 1 }], bowsprit: 5.0, cannons: [-20.0, -16.6, -13.2, -9.8, -6.4, -3.0, 0.4, 3.8, 7.2, 10.6, 14.0, 17.4], hatch: null, turrets: [[8.4, 1.6], [16.4, 1.7], [21.6, 1.2]], boats: [-10.4],
    chimney: 'funnels', funnels: [{ z: -7.6, r: 1.5, h: 9.6 }, { z: 4.4, r: 1.5, h: 9.6 }], tesla: [[-11.6, 5.4], [1.0, 4.6], [19.0, 4.0]],
    barrels: [[4.4, -12.0], [-4.4, -11.8], [4.3, 19.6]], crates: [[4.2, 11.6], [-4.2, 11.8], [-4.0, 20.0]], coils: [[-3.8, 22.4], [3.8, -0.6], [-3.9, -0.8]],
  },
};

// Kanonen-Positionen des Standardschiffs (für Gegner ohne eigenen Bauplan)
export const CANNON_Z = DESIGNS.kutter.cannons;

export class Ship {
  readonly group = new THREE.Group();
  readonly body = new THREE.Group();
  private model = new THREE.Group();
  x: number; z: number; heading: number;
  speed = 0;
  maxSpeed = 17;
  hp = 1000;
  maxHp = 1000;
  alive = true;
  sinkT = 0;
  onSunk?: () => void;
  private kickRoll = 0;
  /** Trefferblitz: kurz hell aufleuchten */
  private flashT = 0;
  private flashMats: THREE.MeshStandardMaterial[] = [];
  private dmgSmokeT = 0;
  burning = 0;
  turnMul = 1;
  holding = false;
  /** von aussen gesteuert (andere Spieler im Mehrspieler): keine eigene Fahrtberechnung */
  puppet = false;
  manual: { throttle: number; turn: number } | null = null;
  target: THREE.Vector2 | null = null;
  private sails: Sail[] = [];
  private flag!: { mesh: THREE.Mesh; base: Float32Array };
  private pitch = 0; private roll = 0; private y = 0;
  private turnVel = 0;
  private lanternCore!: THREE.MeshBasicMaterial;
  private windowMat!: THREE.MeshStandardMaterial;
  private sternMat: THREE.MeshStandardMaterial | null = null;
  private sailMats: THREE.MeshStandardMaterial[] = [];
  private glowMat: THREE.MeshStandardMaterial | null = null;
  private smokeT = 0; private sprayT = 0;
  chimney: THREE.Vector3 | null = null;
  private funnelTops: THREE.Vector3[] = [];
  private funnelI = 0;
  private turrets: { mesh: THREE.Mesh; k: number }[] = [];
  /** Spitzen der Tesla-Spulen (Schiffskoordinaten) */
  private teslaTops: THREE.Vector3[] = [];
  /** worauf die Geschütztürme zielen (Welt) */
  aim: { x: number; z: number } | null = null;
  lanternPos = new THREE.Vector3();
  designKey: ShipKey;
  design: ShipDesign;
  private sailLook: Omit<SailLook, 'emblem'>;
  onArrive?: () => void;
  onBlocked?: () => void;

  constructor(x: number, z: number, heading: number, readonly look: ShipLook = PLAYER_LOOK, design: ShipKey = 'kutter') {
    this.x = x; this.z = z; this.heading = heading;
    this.maxSpeed = look.maxSpeed;
    this.hp = this.maxHp = look.hp;
    this.group.add(this.body);
    this.body.add(this.model);
    this.designKey = design;
    this.design = DESIGNS[design];
    this.sailLook = look.sail;
    this.build();
    this.group.position.set(x, 0, z);
    this.group.rotation.y = heading;
  }

  get sternOffset() { return this.design.shape.L / 2 - 0.4; }
  /** halbe Breite und halbe Länge für Wasser-Effekte und Treffer */
  get halfB() { return this.design.shape.B / 2; }
  get halfL() { return this.design.shape.L / 2 + 0.3; }

  /** Schiffsklasse wechseln: Modell wird neu gebaut */
  setDesign(key: ShipKey) {
    if (key === this.designKey) return;
    this.designKey = key;
    this.design = DESIGNS[key];
    this.body.remove(this.model);
    this.model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mat of mats) { (mat as THREE.MeshStandardMaterial).map?.dispose(); (mat as THREE.MeshStandardMaterial).emissiveMap?.dispose(); mat.dispose(); }
    });
    this.model = new THREE.Group();
    this.body.add(this.model);
    this.sails = [];
    this.flashMats = [];
    this.sternMat = null;
    this.build();
  }

  // ---------------------------------------------------------------- Bau
  private build() {
    const D = this.design, S = D.shape, look = this.look;
    const DY = D.deckY;
    this.glowMat = null;
    const ghost = D.kind === 'ghost', raft = D.kind === 'raft', iron = D.kind === 'iron';
    const sternZ = -S.L / 2, bowZ = S.L / 2;
    const W = (t: number) => (S.B / 2) * widthProfile(t);
    const tOf = (z: number) => (z + S.L / 2) / S.L;
    const M = this.model;
    const wood = ghost ? '#5a7a74' : '#6b4a2e', dark = ghost ? '#2a4a48' : '#3e2a1a', ironC = '#2b2e33', brass = ghost ? '#8fe8d8' : '#c9a25a';
    const ghostMat = (opts: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({
      transparent: true, opacity: 0.58, depthWrite: false, emissive: '#2ad6c4', emissiveIntensity: 0.45, roughness: 0.6, ...opts,
    });

    // Rumpf (beim Floss: Baumstämme)
    const parts: THREE.BufferGeometry[] = [];
    if (raft) {
      for (let k = -3; k <= 3; k++) {
        const x = k * 0.54, len = S.L - Math.abs(k) * 0.45;
        parts.push(cyl(0.27, 0.27, len, 8, k % 2 ? '#7a5634' : '#6a4a2c', { x, y: 0.12, z: (k % 2) * 0.15, rx: Math.PI / 2 }, 0.12));
        parts.push(cyl(0.2, 0.27, 0.05, 8, '#c8a070', { x, y: 0.12, z: len / 2 + (k % 2) * 0.15, rx: Math.PI / 2 }, 0.05));
      }
      for (const cz of [-2.6, 0, 2.6]) {
        parts.push(cyl(0.1, 0.1, S.B, 6, '#4e3420', { y: 0.4, z: cz, rz: Math.PI / 2 }));
        for (const k of [-3, -1, 1, 3]) parts.push(cyl(0.29, 0.29, 0.12, 8, '#c8a46e', { x: k * 0.54, y: 0.12, z: cz, rx: Math.PI / 2 }, 0));
      }
    } else {
      const hullMat = ghost
        ? ghostMat({ map: hullTexture('#2aa8a0', 4, true), vertexColors: true, side: THREE.DoubleSide, color: '#bff6ee' })
        : addWorldFX(new THREE.MeshStandardMaterial({
          map: hullTexture(look.stripe, look === PLAYER_LOOK ? 3 : 9, false, { iron, ports: D.ports ? D.cannons.map(tOf) : undefined }),
          vertexColors: true, roughness: iron ? 0.55 : 0.75, metalness: iron ? 0.35 : 0, side: THREE.DoubleSide,
        }));
      const hull = new THREE.Mesh(hullGeometry(S), hullMat);
      if (!ghost) this.flashMats.push(hullMat as THREE.MeshStandardMaterial);
      hull.castShadow = !ghost; hull.receiveShadow = true;
      M.add(hull);
      if (!ghost) {
        // Dunkler Umriss um den Rumpf: das Schiff hebt sich klar vom Wasser ab
        const outlineMat = new THREE.ShaderMaterial({
          uniforms: { uColor: { value: new THREE.Color('#1c120a') } },
          vertexShader: /* glsl */ `
            void main(){
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              vec3 n = normalize(normalMatrix * -normal);
              mv.xyz += n * (-mv.z) * 0.0028;
              gl_Position = projectionMatrix * mv;
            }`,
          fragmentShader: /* glsl */ `
            uniform vec3 uColor;
            void main(){
              gl_FragColor = vec4(uColor, 1.0);
              #include <colorspace_fragment>
            }`,
          side: THREE.FrontSide,
        });
        M.add(new THREE.Mesh(hull.geometry, outlineMat));
      }
      // Deck
      const shape = new THREE.Shape();
      const N = 24;
      const outline: [number, number][] = [];
      for (let i = 0; i < N; i++) { const t = i / N; outline.push([W(t) * 0.93, -S.L / 2 + t * S.L]); }
      shape.moveTo(outline[0][0], -outline[0][1]);
      for (const [x, z] of outline) shape.lineTo(x, -z);
      shape.lineTo(0, -(S.L / 2 - 0.25));
      for (let i = outline.length - 1; i >= 0; i--) shape.lineTo(-outline[i][0], -outline[i][1]);
      const deckGeo = new THREE.ShapeGeometry(shape);
      deckGeo.rotateX(-Math.PI / 2);
      deckGeo.translate(0, DY, 0);
      const deckMat = ghost ? ghostMat({ color: '#8fd8cc', opacity: 0.45 })
        : addWorldFX(new THREE.MeshStandardMaterial({ map: deckTexture(), roughness: 0.85, color: iron ? '#b8b0a4' : '#ffffff' }));
      const deck = new THREE.Mesh(deckGeo, deckMat);
      deck.receiveShadow = true;
      M.add(deck);
      if (D.glow) {
        // Glimmerkristalle entlang der Bordwand – leuchten von innen, nachts heller
        const gm = new THREE.MeshStandardMaterial({ color: D.glow, emissive: D.glow, emissiveIntensity: 1.2, roughness: 0.25, transparent: true, opacity: 0.92 });
        const N = 9, inst = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.24, 0), gm, N * 2);
        const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
        let i = 0;
        for (const sgn of [-1, 1]) for (let k = 0; k < N; k++) {
          const z = -S.L / 2 + 1.8 + (k / (N - 1)) * (S.L - 4);
          e.set(0, k * 0.7, 0.35 * sgn); q.setFromEuler(e);
          m4.compose(new THREE.Vector3(sgn * (W(tOf(z)) + 0.05), DY - 0.3, z), q, new THREE.Vector3(0.8, 1.5, 0.8));
          inst.setMatrixAt(i++, m4);
        }
        M.add(inst);
        this.glowMat = gm;
      }
    }

    // Kajüte
    const C = D.cabin;
    const cabTop = DY + C.h;
    if (raft) {
      // Hütte aus Brettern mit Blätterdach
      parts.push(box(C.w, C.h, C.d, '#8a6440', { y: DY + C.h / 2, z: C.z }, 0.1));
      parts.push(place(paint(new THREE.ConeGeometry(C.w * 0.9, 0.9, 4), '#7aa04a', 0.15), { y: cabTop + 0.4, z: C.z, ry: Math.PI / 4, s: [1, 1, C.d / C.w] }));
      parts.push(box(0.55, 0.8, 0.06, '#2a1c10', { y: DY + 0.4, z: C.z + C.d / 2 + 0.03 }));
    } else {
      const wall = iron ? '#6e757c' : ghost ? '#9fd8d0' : look.cabinWall;
      const roof = iron ? '#3a3f45' : ghost ? '#3a8a84' : look.cabinRoof;
      parts.push(box(C.w, C.h, C.d, wall, { y: DY + C.h / 2, z: C.z }, 0.03));
      parts.push(box(C.w + 0.5, 0.2, C.d + 0.45, roof, { y: cabTop + 0.09, z: C.z }, 0.04));
      parts.push(box(0.7, 1.1, 0.08, dark, { y: DY + 0.6, z: C.z + C.d / 2 + 0.03 }));
      if (iron) {
        // Sehschlitze und Nietenband an der Zitadelle
        for (const sgn of [-1, 1]) parts.push(box(0.06, 0.12, C.d * 0.8, '#1a1d20', { x: sgn * (C.w / 2 + 0.01), y: cabTop - 0.35, z: C.z }, 0));
        parts.push(box(C.w + 0.06, 0.1, C.d + 0.06, '#8a9198', { y: DY + 0.25, z: C.z }, 0));
      }
      if (D.chimney === 'funnels') {
        // Dampfschiff: Fensterreihe an der Kajüte und eine verglaste Brücke obenauf
        const n = Math.max(3, Math.round(C.d / 1.3));
        for (const sgn of [-1, 1]) for (let k = 0; k < n; k++) {
          parts.push(box(0.05, 0.42, 0.5, '#f4d68a', { x: sgn * (C.w / 2 + 0.02), y: DY + C.h * 0.55, z: C.z - C.d / 2 + (k + 0.5) * (C.d / n) }, 0));
        }
        const bw = C.w * 0.62, bh = C.h * 0.42, bd = C.d * 0.42, bz = C.z - C.d * 0.18, by = cabTop + 0.18 + bh / 2;
        parts.push(box(bw, bh, bd, wall, { y: by, z: bz }, 0.03));
        parts.push(box(bw + 0.4, 0.16, bd + 0.4, roof, { y: by + bh / 2 + 0.08, z: bz }, 0.04));
        parts.push(box(bw * 0.86, bh * 0.42, 0.05, '#9fe4ff', { y: by + bh * 0.08, z: bz + bd / 2 + 0.03 }, 0));
        for (const sgn of [-1, 1]) parts.push(box(0.05, bh * 0.42, bd * 0.8, '#9fe4ff', { x: sgn * (bw / 2 + 0.03), y: by + bh * 0.08, z: bz }, 0));
      }
      // Steuerrad auf dem Kajütendach
      const wz = C.z + C.d / 2 - 0.6, wy = cabTop + 0.8;
      const wheel = paint(new THREE.TorusGeometry(0.42, 0.05, 5, 14), wood, 0);
      wheel.translate(0, wy, wz);
      parts.push(wheel);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI;
        parts.push(beam(new THREE.Vector3(Math.cos(a) * 0.55, wy + Math.sin(a) * 0.55, wz), new THREE.Vector3(-Math.cos(a) * 0.55, wy - Math.sin(a) * 0.55, wz), 0.025, '#8a6440'));
      }
      parts.push(box(0.12, 0.5, 0.12, '#4a3220', { y: wy - 0.35, z: wz - 0.05 }));
      parts.push(cyl(0.12, 0.12, 0.2, 8, brass, { y: wy, z: wz, rx: Math.PI / 2 }));
      // Reling auf dem Kajütendach
      for (const sgn of [-1, 1]) parts.push(box(0.05, 0.35, C.d + 0.1, dark, { x: sgn * (C.w / 2 + 0.15), y: cabTop + 0.35, z: C.z }));
      parts.push(box(C.w + 0.35, 0.35, 0.05, dark, { y: cabTop + 0.35, z: C.z - C.d / 2 - 0.15 }));
      // Rettungsring an der Kajüte
      if (!iron) for (let k = 0; k < 8; k++) {
        const seg = paint(new THREE.TorusGeometry(0.34, 0.09, 6, 4, Math.PI / 4), k % 2 ? '#f4ede2' : ghost ? '#4ac8b8' : '#d9452f', 0);
        seg.rotateZ((k / 8) * Math.PI * 2);
        seg.rotateY(Math.PI / 2);
        seg.translate(C.w / 2 + 0.03, DY + 0.85, C.z + C.d / 2 - 0.3);
        parts.push(seg);
      }
    }
    // Kamin
    this.chimney = null;
    this.funnelTops = [];
    if (D.chimney === 'small') {
      const cx = 0.75, cz = C.z + 0.6;
      parts.push(cyl(0.16, 0.18, 1.2, 8, '#8b4a2b', { x: cx, y: cabTop + 0.6, z: cz }));
      parts.push(cyl(0.24, 0.2, 0.18, 8, ironC, { x: cx, y: cabTop + 1.25, z: cz }));
      this.chimney = new THREE.Vector3(cx, cabTop + 1.05, cz);
    } else if (D.chimney === 'funnels') {
      // Dampfschlote: schwarz mit Farbring, oben ein dunkler Rand – je Schlot eine eigene Rauchsäule
      for (const f of D.funnels ?? []) {
        const base = DY + 0.4;
        parts.push(cyl(f.r * 0.92, f.r, f.h, 14, '#2a2e33', { y: base + f.h / 2, z: f.z }));
        parts.push(cyl(f.r * 0.95, f.r * 0.95, f.h * 0.14, 14, D.glow ?? '#2e8b88', { y: base + f.h * 0.72, z: f.z }));
        parts.push(cyl(f.r * 1.06, f.r * 0.92, f.h * 0.07, 14, '#14171a', { y: base + f.h, z: f.z }));
        this.funnelTops.push(new THREE.Vector3(0, base + f.h + 0.2, f.z));
      }
      this.chimney = this.funnelTops[0] ?? null;
    } else if (D.chimney === 'big') {
      const cz = C.z + 0.4;
      parts.push(cyl(0.48, 0.52, 3.2, 12, '#3a3f45', { y: cabTop + 1.6, z: cz }));
      parts.push(cyl(0.53, 0.53, 0.35, 12, '#b03a24', { y: cabTop + 2.6, z: cz }));
      parts.push(cyl(0.58, 0.5, 0.2, 12, '#1e2226', { y: cabTop + 3.25, z: cz }));
      for (const sgn of [-1, 1]) parts.push(beam(new THREE.Vector3(0, cabTop + 2.9, cz), new THREE.Vector3(sgn * C.w * 0.5, cabTop + 0.2, cz - 0.6), 0.025, ironC));
      this.chimney = new THREE.Vector3(0, cabTop + 3.3, cz);
    }

    // Decksaufbauten der grossen Schiffe: Lüfter, Rohre, Beiboote, Geschütztürme, Spulen
    this.turrets = [];
    const F = D.funnels ?? [];
    for (const f of F) for (const sgn of [-1, 1]) {
      const vx = sgn * (f.r + 0.5), vz = f.z + f.r + 0.55;
      parts.push(cyl(0.16, 0.18, 1.3, 8, '#cfc8b8', { x: vx, y: DY + 0.65, z: vz }));
      parts.push(place(paint(new THREE.SphereGeometry(0.3, 8, 6), '#cfc8b8', 0), { x: vx, y: DY + 1.4, z: vz }));
      parts.push(cyl(0.24, 0.24, 0.1, 8, '#a8402c', { x: vx, y: DY + 1.42, z: vz + 0.26, rx: Math.PI / 2 }));
    }
    if (F.length) {
      const z0 = C.z + C.d / 2, z1 = F[F.length - 1].z;
      for (const [px, pr, pc] of [[0.42, 0.1, '#b87a3c'], [-0.42, 0.1, '#b87a3c'], [0.68, 0.06, '#6e757c']] as const) parts.push(cyl(pr, pr, z1 - z0, 6, pc, { x: px, y: DY + 0.2, z: (z0 + z1) / 2, rx: Math.PI / 2 }, 0));
      for (const f of F) parts.push(cyl(f.r * 1.16, f.r * 1.26, 0.5, 14, '#4e555c', { y: DY + 0.25, z: f.z }), cyl(0.05, 0.05, f.h * 0.92, 5, '#8a9198', { x: f.r * 0.98, y: DY + 0.4 + f.h * 0.46, z: f.z }, 0));
    }
    for (const bz of D.boats ?? []) for (const sgn of [-1, 1]) {
      const bx = sgn * (W(tOf(bz)) - 1.55), by = DY + 1.0;
      parts.push(place(paint(new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#e8e0d0', 0.03), { x: bx, y: by, z: bz, s: [0.46, 0.5, 1.45] }));
      parts.push(place(paint(new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), look.stripe, 0.04), { x: bx, y: by, z: bz, s: [0.47, 0.16, 1.46] }));
      for (const e of [-0.9, 0.9]) {
        parts.push(beam(new THREE.Vector3(bx + sgn * 0.55, DY, bz + e), new THREE.Vector3(bx + sgn * 0.55, by + 0.75, bz + e), 0.05, '#8a9198'));
        parts.push(beam(new THREE.Vector3(bx + sgn * 0.55, by + 0.75, bz + e), new THREE.Vector3(bx, by + 0.85, bz + e), 0.05, '#8a9198'));
        parts.push(beam(new THREE.Vector3(bx, by + 0.85, bz + e), new THREE.Vector3(bx, by, bz + e), 0.02, '#c8a46e'));
      }
    }
    for (const [tz, k] of D.turrets ?? []) {
      parts.push(cyl(1.2 * k, 1.32 * k, 0.4, 16, '#4e555c', { y: DY + 0.2, z: tz }));
      const g: THREE.BufferGeometry[] = [];
      g.push(cyl(0.86 * k, 1.1 * k, 0.85 * k, 8, iron ? '#767e86' : wood, { y: 0.42 * k, ry: Math.PI / 8 }, 0.03));
      g.push(cyl(0.7 * k, 0.86 * k, 0.12 * k, 8, '#3a3f45', { y: 0.9 * k, ry: Math.PI / 8 }, 0.02));
      g.push(cyl(0.2 * k, 0.24 * k, 0.24 * k, 8, brass, { x: -0.3 * k, y: 1.05 * k, z: -0.2 * k }));
      for (const sgn of [-1, 1]) {
        g.push(cyl(0.13 * k, 0.2 * k, 2.5 * k, 8, '#22262a', { x: sgn * 0.36 * k, y: 0.5 * k, z: 1.75 * k, rx: Math.PI / 2 }, 0));
        g.push(cyl(0.2 * k, 0.2 * k, 0.22 * k, 8, D.glow ?? brass, { x: sgn * 0.36 * k, y: 0.5 * k, z: 2.95 * k, rx: Math.PI / 2 }, 0));
        g.push(box(0.36 * k, 0.4 * k, 0.4 * k, '#3a3f45', { x: sgn * 0.36 * k, y: 0.5 * k, z: 0.85 * k }, 0));
      }
      const tm = new THREE.Mesh(merge(g), flatMat({ metalness: 0.3, roughness: 0.55 }));
      tm.castShadow = tm.receiveShadow = true;
      tm.position.set(0, DY + 0.4, tz);
      M.add(tm);
      this.turrets.push({ mesh: tm, k });
      this.flashMats.push(tm.material as THREE.MeshStandardMaterial);
    }
    if (D.figure === 'drache') {
      // Drachenkopf am Bug: Hals, Schädel, Hörner, Zähne – dazu ein Schuppenkamm und ein Schwanz am Heck
      const y0 = S.sheerMid + 1.1, red = '#8a2c1c', scale = '#b8452a', horn = '#e8d8b0';
      for (let i = 0; i < 6; i++) { const f = i / 5; parts.push(place(paint(new THREE.SphereGeometry(1.0 - f * 0.28, 9, 7), i % 2 ? red : scale, 0.1), { y: y0 + f * 3.4, z: bowZ - 0.6 + Math.sin(f * 2.2) * 2.4, s: [0.72, 1, 1] })); }
      const hy = y0 + 4.0, hz = bowZ + 2.4;
      parts.push(place(paint(new THREE.SphereGeometry(1.05, 10, 8), scale, 0.08), { y: hy, z: hz, s: [0.82, 0.78, 1.15] }));
      parts.push(place(paint(new THREE.ConeGeometry(0.72, 2.2, 7), red, 0.08), { y: hy - 0.02, z: hz + 1.6, rx: Math.PI / 2, s: [1, 1, 0.62] }));
      parts.push(place(paint(new THREE.ConeGeometry(0.55, 1.7, 7), '#5a1a12', 0.08), { y: hy - 0.62, z: hz + 1.1, rx: Math.PI / 2 + 0.28, s: [1, 1, 0.4] }));
      for (const sgn of [-1, 1]) {
        parts.push(place(paint(new THREE.ConeGeometry(0.22, 1.9, 6), horn, 0.05), { x: sgn * 0.55, y: hy + 1.0, z: hz - 0.9, rx: -0.95, rz: -sgn * 0.35 }));
        parts.push(place(paint(new THREE.SphereGeometry(0.17, 7, 6), '#ffd23a', 0), { x: sgn * 0.62, y: hy + 0.34, z: hz + 0.55 }));
        for (let k = 0; k < 4; k++) parts.push(place(paint(new THREE.ConeGeometry(0.08, 0.36, 4), '#f6eed8', 0), { x: sgn * (0.48 - k * 0.08), y: hy - 0.36, z: hz + 1.0 + k * 0.42, rx: Math.PI }));
      }
      for (let i = 0; i < 9; i++) for (const sgn of [-1, 1]) {
        const z = -S.L / 2 + 3 + i * (S.L - 7) / 8;
        parts.push(place(paint(new THREE.CircleGeometry(0.62, 12), i % 2 ? '#b8452a' : '#d8a03a', 0.05), { x: sgn * (W(tOf(z)) + 0.12), y: DY + 0.55, z, ry: sgn * Math.PI / 2 }));
        parts.push(place(paint(new THREE.SphereGeometry(0.17, 7, 5), '#3a3030', 0), { x: sgn * (W(tOf(z)) + 0.16), y: DY + 0.55, z }));
      }
      for (let i = 0; i < 6; i++) { const f = i / 5; parts.push(place(paint(new THREE.ConeGeometry(0.75 - f * 0.45, 1.6, 7), i % 2 ? red : scale, 0.1), { y: y0 + 0.8 + Math.sin(f * 1.7) * 3.0, z: sternZ - 0.2 - f * 2.6, rx: -1.1 + f * 1.4 })); }
    }
    if (D.figure === 'reaktor') {
      // offener Reaktorring mittschiffs: Kugel aus Licht in einem Käfig aus Spulen
      const ry = DY + 3.2, rz = -2.2;
      parts.push(cyl(2.2, 2.9, 1.0, 18, '#3a3f4c', { y: DY + 0.5, z: rz }));
      for (let i = 0; i < 6; i++) { const t = paint(new THREE.TorusGeometry(2.05, 0.13, 6, 30), i % 2 ? '#8a90a8' : '#5a6078', 0); t.rotateY((i / 6) * Math.PI); t.translate(0, ry, rz); parts.push(t); }
      const eq = paint(new THREE.TorusGeometry(2.35, 0.22, 8, 36), '#c8b888', 0); eq.rotateX(Math.PI / 2); eq.translate(0, ry, rz); parts.push(eq);
      const star = new THREE.Mesh(new THREE.IcosahedronGeometry(1.35, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(D.glow ?? '#a89aff').multiplyScalar(2.6) }));
      star.position.set(0, ry, rz); star.name = 'stern';
      M.add(star);
    }
    this.teslaTops = [];
    for (const [tz, th] of D.tesla ?? []) {
      parts.push(cyl(0.7, 0.95, 0.5, 12, '#3a3f45', { y: DY + 0.25, z: tz }));
      parts.push(cyl(0.2, 0.42, th, 10, '#b87a3c', { y: DY + 0.5 + th / 2, z: tz }, 0));
      for (let i = 0; i < 9; i++) { const r = 0.62 - i * 0.03, tor = paint(new THREE.TorusGeometry(r, 0.06, 5, 16), i % 2 ? '#d8904a' : '#a8622c', 0); tor.rotateX(Math.PI / 2); tor.translate(0, DY + 0.7 + i * (th - 0.9) / 8, tz); parts.push(tor); }
      parts.push(place(paint(new THREE.SphereGeometry(0.55, 12, 8), '#cfd6dc', 0), { y: DY + th + 0.8, z: tz }));
      const halo = paint(new THREE.TorusGeometry(0.85, 0.09, 6, 20), brass, 0); halo.rotateX(Math.PI / 2); halo.translate(0, DY + th + 0.65, tz); parts.push(halo);
      this.teslaTops.push(new THREE.Vector3(0, DY + th + 1.3, tz));
    }

    // Masten, Rahen, Mastkörbe
    const mastTop = (m: MastDef) => DY + m.h;
    for (const m of D.masts) {
      const r = m.r ?? 0.16;
      parts.push(cyl(r * 0.65, r, m.h, 8, wood, { y: DY + m.h / 2, z: m.z }));
      if (m.nest) parts.push(cyl(0.55, 0.45, 0.45, 10, wood, { y: m.nest, z: m.z }));
      for (const s of m.square ?? []) parts.push(cyl(0.07, 0.07, s.wTop + 0.5, 6, wood, { y: s.yTop + 0.1, z: m.z + 0.12, rz: Math.PI / 2 }));
      if (m.gaff) {
        const g = m.gaff;
        parts.push(beam(new THREE.Vector3(0, g.yTop, m.z - 0.1), new THREE.Vector3(0, g.yTop + g.slope, m.z - g.len - 0.2), 0.065, wood));
        parts.push(beam(new THREE.Vector3(0, g.yBot - 0.05, m.z - 0.1), new THREE.Vector3(0, g.yBot - 0.05, m.z - g.len - 0.4), 0.08, wood));
      }
    }
    // Bugspriet
    const bsA = new THREE.Vector3(0, DY + 0.75, bowZ - 0.8), bsB = new THREE.Vector3(0, DY + 1.65, bowZ + D.bowsprit - 0.8);
    if (D.bowsprit > 0) parts.push(beam(bsA, bsB, 0.1, wood));
    // Kanonen
    for (const cz of D.cannons) {
      const w = raft ? S.B / 2 - 0.2 : W(tOf(cz));
      for (const sgn of [-1, 1]) {
        parts.push(cyl(0.13, 0.17, 1.25, 8, ironC, { x: sgn * (w - 0.05), y: DY + 0.5, z: cz, rz: Math.PI / 2 }));
        parts.push(cyl(0.19, 0.19, 0.12, 8, brass, { x: sgn * (w + 0.5), y: DY + 0.5, z: cz, rz: Math.PI / 2 }));
        parts.push(box(0.6, 0.32, 0.55, ghost ? '#4a6a66' : '#5a3b22', { x: sgn * (w - 0.55), y: DY + 0.2, z: cz }));
        if (iron) parts.push(box(0.08, 0.75, 1.0, '#4e555c', { x: sgn * (w - 0.95), y: DY + 0.55, z: cz }, 0.03));
      }
    }
    // Ladung
    for (const [bx, bz] of D.barrels) {
      parts.push(cyl(0.32, 0.28, 0.75, 10, ghost ? '#5a7a70' : '#7a5230', { x: bx, y: DY + 0.38, z: bz }));
      parts.push(cyl(0.33, 0.33, 0.06, 10, ironC, { x: bx, y: DY + 0.55, z: bz }));
    }
    for (const [cx, cz] of D.crates) {
      parts.push(box(0.7, 0.6, 0.7, ghost ? '#6a8a80' : '#a07a4a', { x: cx, y: DY + 0.3, z: cz, ry: 0.2 }));
      parts.push(box(0.55, 0.5, 0.55, ghost ? '#5a7a70' : '#8f6a3e', { x: cx, y: DY + 0.85, z: cz + 0.05, ry: -0.3 }));
    }
    for (const [rx, rz] of D.coils) {
      for (let k = 0; k < 3; k++) {
        const ring = paint(new THREE.TorusGeometry(0.28 - k * 0.07, 0.05, 4, 12), '#c8a46e', 0.05);
        ring.rotateX(Math.PI / 2);
        ring.translate(rx, DY + 0.05 + k * 0.06, rz);
        parts.push(ring);
      }
    }
    // Reling bzw. Panzerschanz
    if (!raft) {
      for (let i = 2; i < 22; i++) {
        const t = i / 24, z = -S.L / 2 + t * S.L, w = W(t) * 0.97, y = sheerAt(S, t);
        if (iron) { if (i % 2 === 0) for (const sgn of [-1, 1]) parts.push(box(0.1, 0.55, S.L / 12 + 0.05, '#555c63', { x: sgn * w, y: y + 0.25, z, ry: sgn * 0.0 }, 0.04)); }
        else if (i % 2) for (const sgn of [-1, 1]) parts.push(box(0.08, 0.45, 0.08, dark, { x: sgn * w, y: y + 0.2, z }));
      }
      if (!iron) for (const sgn of [-1, 1]) {
        const pts: THREE.Vector3[] = [];
        for (let i = 2; i < 22; i++) {
          const t = i / 24;
          pts.push(new THREE.Vector3(sgn * W(t) * 0.97, sheerAt(S, t) + 0.44, -S.L / 2 + t * S.L));
        }
        parts.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.06, 5), dark, 0));
      }
    }
    // Laterne am Heck
    const lanY = raft ? DY + 2.2 : cabTop + 1.25;
    this.lanternPos.set(0, lanY, sternZ - (raft ? -0.3 : 0.05));
    parts.push(beam(new THREE.Vector3(0, raft ? DY : cabTop + 0.1, sternZ + (raft ? 0.3 : 0.5)), new THREE.Vector3(0, lanY - 0.25, this.lanternPos.z), 0.06, ironC));
    parts.push(box(0.34, 0.08, 0.34, ironC, { y: lanY - 0.25, z: this.lanternPos.z }));
    parts.push(box(0.36, 0.1, 0.36, ironC, { y: lanY + 0.27, z: this.lanternPos.z }));
    if (!raft) {
      // Ladeluke mit Gitter
      if (D.hatch !== null) {
        parts.push(box(1.3, 0.22, 1.1, '#5a3b22', { y: DY + 0.11, z: D.hatch }));
        for (let k = -2; k <= 2; k++) parts.push(box(0.06, 0.05, 1.0, '#3e2a1a', { x: k * 0.22, y: DY + 0.24, z: D.hatch }));
      }
      // Ankerwinde und Glocke
      const wl = bowZ - 1.5;
      parts.push(cyl(0.3, 0.3, 0.9, 10, '#5a3b22', { y: DY + 0.35, z: wl, rz: Math.PI / 2 }));
      for (const sgn of [-1, 1]) parts.push(cyl(0.34, 0.34, 0.08, 10, ironC, { x: sgn * 0.47, y: DY + 0.35, z: wl, rz: Math.PI / 2 }));
      const mm = D.masts[D.flagMast];
      parts.push(place(paint(new THREE.ConeGeometry(0.16, 0.26, 8), brass, 0), { y: DY + 1.25, z: mm.z + 0.85 }));
      parts.push(beam(new THREE.Vector3(0, DY + 1.45, mm.z + 0.22), new THREE.Vector3(0, DY + 1.45, mm.z + 0.85), 0.03, ironC));
      // Anker am Bug
      {
        const az = bowZ - 1.4, ax = W(tOf(az)) + 0.12, ay = sheerAt(S, tOf(az)) + 0.2;
        parts.push(beam(new THREE.Vector3(ax, ay, az), new THREE.Vector3(ax + 0.05, ay - 1.1, az + 0.1), 0.07, ironC));
        const arm = paint(new THREE.TorusGeometry(0.38, 0.06, 5, 10, Math.PI), ironC, 0);
        arm.rotateZ(Math.PI);
        arm.rotateY(Math.PI / 2);
        arm.translate(ax + 0.05, ay - 0.88, az + 0.1);
        parts.push(arm);
        parts.push(cyl(0.05, 0.05, 0.6, 6, ironC, { x: ax, y: ay - 0.08, z: az, rx: Math.PI / 2 }));
      }
      if (D.ram) {
        // Stahlbug: Rammsporn knapp über der Wasserlinie
        parts.push(place(paint(new THREE.ConeGeometry(0.45, 2.4, 6), '#4a5056', 0.04), { y: 0.25, z: bowZ + 0.6, rx: Math.PI / 2 }));
        parts.push(box(0.12, 1.2, 1.6, '#3a3f45', { y: 0.7, z: bowZ - 0.1 }, 0.03));
      } else {
        // Galionsfigur: vergoldete Welle unter dem Bugspriet
        const fy = sheerAt(S, 1) - 0.35 - (S.sheerMid - 1.0);
        const scroll = paint(new THREE.TorusGeometry(0.32, 0.09, 6, 12, Math.PI * 1.4), ghost ? '#9ff6ea' : '#d8b45e', 0.05);
        scroll.rotateY(Math.PI / 2);
        scroll.translate(0, Math.min(fy, DY + 0.7), bowZ + 0.2);
        parts.push(scroll);
        parts.push(place(paint(new THREE.ConeGeometry(0.16, 0.6, 6), ghost ? '#9ff6ea' : '#d8b45e', 0.05), { y: Math.min(fy, DY + 0.7) + 0.3, z: bowZ + 0.35, rx: 0.9 }));
      }
      // Ruderblatt am Heck
      parts.push(box(0.14, 1.6, 0.8, '#5a3b22', { y: 0.2, z: sternZ - 0.15, rx: 0.12 }));
      parts.push(box(0.08, 0.08, 1.4, '#4a3220', { y: DY + 0.8, z: sternZ + 0.4 }));
    } else {
      // Steuerruder des Flosses
      parts.push(beam(new THREE.Vector3(0.3, DY + 0.9, sternZ + 0.8), new THREE.Vector3(0.1, -0.2, sternZ - 1.0), 0.06, '#6b4a2e'));
      parts.push(box(0.08, 0.8, 0.5, '#6b4a2e', { x: 0.1, y: -0.05, z: sternZ - 0.9, rx: 0.5 }));
    }
    // Heckspiegel: Name und Fenster
    if (!raft) {
      const nameCol = ghost ? '#bff6ee' : '#e8c878';
      const sternTex = canvasTexture(256, 96, (ctx) => {
        ctx.fillStyle = iron ? '#3a3f45' : ghost ? '#1a3a3a' : '#3a2516'; ctx.fillRect(0, 0, 256, 96);
        ctx.fillStyle = iron ? '#8a9198' : '#c9a25a'; ctx.fillRect(0, 0, 256, 5); ctx.fillRect(0, 91, 256, 5);
        for (let k = 0; k < 3; k++) { ctx.fillStyle = iron ? '#8a9198' : '#c9a25a'; ctx.fillRect(40 + k * 64, 12, 48, 36); ctx.fillStyle = '#2a1c10'; ctx.fillRect(44 + k * 64, 16, 40, 28); }
        ctx.fillStyle = nameCol; ctx.font = 'bold 26px serif'; ctx.textAlign = 'center'; ctx.fillText(D.title ?? (ghost ? 'IRRLICHT' : look.name), 128, 82);
      }, false);
      const sternGlow = canvasTexture(256, 96, (ctx) => {
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 256, 96);
        for (let k = 0; k < 3; k++) { ctx.fillStyle = ghost ? '#7fffe0' : '#ffb04a'; ctx.fillRect(44 + k * 64, 16, 40, 28); }
      }, false);
      this.sternMat = new THREE.MeshStandardMaterial({ map: sternTex, emissiveMap: sternGlow, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.7, transparent: ghost, opacity: ghost ? 0.8 : 1 });
      const pw = S.B * 0.61;
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(pw, pw * 0.37), this.sternMat);
      plate.rotation.y = Math.PI;
      plate.rotation.x = -0.08;
      plate.position.set(0, S.sheerMid - 0.05, sternZ - 0.03);
      M.add(plate);
    }

    const details = new THREE.Mesh(merge(parts), ghost ? ghostMat({ vertexColors: true, flatShading: true, opacity: 0.62 }) : flatMat(iron ? { metalness: 0.2, roughness: 0.7 } : {}));
    details.castShadow = !ghost; details.receiveShadow = true;
    if (!ghost) this.flashMats.push(details.material as THREE.MeshStandardMaterial);
    M.add(details);

    // Fenster (leuchten nachts)
    if (!raft) {
      const win: THREE.BufferGeometry[] = [];
      for (const sgn of [-1, 1]) for (const dz of [-0.7, 0.6]) win.push(box(0.06, 0.45, 0.6, '#ffffff', { x: sgn * (C.w / 2 + 0.01), y: DY + C.h * 0.62, z: C.z + dz * (C.d / 3) }, 0));
      win.push(box(0.8, 0.45, 0.06, '#ffffff', { y: DY + C.h * 0.62, z: C.z - C.d / 2 - 0.11 }, 0));
      // Lichterkette an der Schanz: nachts liest man die Form des ganzen Schiffs
      if (F.length) for (let z = -S.L / 2 + 2.5; z < S.L / 2 - 2; z += 1.7) for (const sgn of [-1, 1]) win.push(box(0.12, 0.2, 0.34, '#ffffff', { x: sgn * (W(tOf(z)) * 0.97 + 0.03), y: sheerAt(S, tOf(z)) + 0.3, z }, 0));
      this.windowMat = new THREE.MeshStandardMaterial({ color: '#3b2c1e', emissive: ghost ? '#7fffe0' : '#ffad4a', emissiveIntensity: 0, roughness: 0.3 });
      M.add(new THREE.Mesh(merge(win), this.windowMat));
    } else {
      this.windowMat = new THREE.MeshStandardMaterial();
    }

    // Laterne
    this.lanternCore = new THREE.MeshBasicMaterial({ color: '#ffcf7a' });
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), this.lanternCore);
    core.position.copy(this.lanternPos);
    M.add(core);

    // Segel
    this.sailMats = [];
    const mkSailMat = (emblem: boolean) => {
      const tex = sailTexture(emblem, 5, { ...this.sailLook, emblem: look.sail.emblem } as SailLook, ghost);
      const m = ghost
        ? ghostMat({ map: tex, side: THREE.DoubleSide, alphaTest: 0.4, opacity: 0.78, emissiveIntensity: 0.6 })
        : addWorldFX(new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.92 }));
      if (D.glow && !ghost) { m.emissive = new THREE.Color(D.glow); m.emissiveMap = tex; m.emissiveIntensity = 0.22; }
      this.sailMats.push(m);
      return m;
    };
    const sailMat = mkSailMat(false), emblemMat = mkSailMat(true);
    for (const m of D.masts) {
      for (const s of m.square ?? []) this.addSquareSail(m.z + 0.15, s, s.emblem ? emblemMat : sailMat);
      if (m.gaff) this.addGaffSail(m.z, m.gaff, m.gaff.emblem ? emblemMat : sailMat);
    }
    // Vorsegel (Klüver): von der Fockmast-Spitze zum Bugspriet
    for (const j of D.jibs) {
      const clew = new THREE.Vector3().lerpVectors(bsA, bsB, j.c);
      const jib = new THREE.BufferGeometry();
      jib.setAttribute('position', new THREE.Float32BufferAttribute([0, j.y, j.z, 0.25, DY + 0.85, j.z + 1.05, 0, clew.y - 0.05, clew.z - 0.2], 3));
      jib.setAttribute('uv', new THREE.Float32BufferAttribute([0.5, 1, 0, 0, 1, 0], 2));
      jib.computeVertexNormals();
      const jm = new THREE.Mesh(jib, sailMat);
      jm.castShadow = !ghost;
      M.add(jm);
    }

    // Flagge
    const fm = D.masts[D.flagMast];
    const fg = new THREE.PlaneGeometry(1.4, 0.8, 8, 3);
    fg.translate(0.7, 0, 0);
    fg.rotateY(Math.PI / 2);
    const flag = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ map: flagTexture(look.flag), side: THREE.DoubleSide, roughness: 0.8, transparent: ghost, opacity: ghost ? 0.7 : 1 }));
    flag.position.set(0, mastTop(fm) - 0.3, fm.z);
    M.add(flag);
    this.flag = { mesh: flag, base: (fg.attributes.position.array as Float32Array).slice() };

    // Takelage: Wanten zu den Seiten, Stage zwischen den Masten
    const rig: number[] = [];
    const line = (a: number[], b: number[]) => rig.push(...a, ...b);
    const sideAt = (z: number) => (raft ? S.B / 2 - 0.1 : W(tOf(z)) * 0.96);
    for (const m of D.masts) {
      const top = mastTop(m) - 0.7;
      for (const sgn of [-1, 1]) for (const dz of m.h > 9 ? [-1.0, 0.0, 1.0] : [-0.6, 0.6]) line([0, top, m.z], [sgn * sideAt(m.z + dz), raft ? DY + 0.1 : DY + 0.75, m.z + dz]);
    }
    const ms = [...D.masts].sort((a, b) => a.z - b.z);
    for (let i = 0; i < ms.length - 1; i++) line([0, mastTop(ms[i]) - 0.2, ms[i].z], [0, mastTop(ms[i + 1]) - 0.3, ms[i + 1].z]);
    if (D.bowsprit > 0) line([0, mastTop(ms[ms.length - 1]) - 0.4, ms[ms.length - 1].z], [bsB.x, bsB.y, bsB.z]);
    line([0, mastTop(ms[0]) - 0.2, ms[0].z], [0, raft ? DY + 0.2 : cabTop + 0.4, sternZ + 0.4]);
    const rigGeo = new THREE.BufferGeometry();
    rigGeo.setAttribute('position', new THREE.Float32BufferAttribute(rig, 3));
    M.add(new THREE.LineSegments(rigGeo, new THREE.LineBasicMaterial({ color: ghost ? '#6fe8d8' : '#3a2a1e', transparent: true, opacity: ghost ? 0.5 : 0.8 })));

    if (ghost) M.traverse((o) => { o.renderOrder = 2; });
  }

  /** Rahsegel quer zum Schiff (bläht sich nach vorn) */
  private addSquareSail(z: number, s: SquareSail, mat: THREE.Material) {
    const g = new THREE.PlaneGeometry(1, 1, 10, 8);
    const p = g.attributes.position as THREE.BufferAttribute;
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const weight = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i), v = 1 - uv.getY(i);
      const w = lerp(s.wTop, s.wBot, v);
      p.setXYZ(i, (u - 0.5) * w, lerp(s.yTop, s.yBot, v), 0);
      weight[i] = (1 - (2 * u - 1) ** 2) * Math.sin(Math.PI * Math.min(1, v * 0.95 + 0.05)) * 0.9 + v * 0.25 * (1 - (2 * u - 1) ** 2);
    }
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.z = z;
    mesh.castShadow = this.design.kind !== 'ghost';
    this.model.add(mesh);
    this.sails.push({ mesh, base: (p.array as Float32Array).slice(), weight, axis: 2 });
  }

  /** Gaffelsegel längs zum Schiff (Schoner): Vorliek am Mast, bläht sich zur Seite */
  private addGaffSail(mz: number, s: GaffSail, mat: THREE.Material) {
    const g = new THREE.PlaneGeometry(1, 1, 10, 10);
    const p = g.attributes.position as THREE.BufferAttribute;
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const weight = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i), v = 1 - uv.getY(i);
      const top = s.yTop + s.slope * u;
      p.setXYZ(i, 0, lerp(top, s.yBot, v), mz - 0.15 - u * s.len);
      weight[i] = Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.1)) * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)) * 0.8;
    }
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = this.design.kind !== 'ghost';
    this.model.add(mesh);
    this.sails.push({ mesh, base: (p.array as Float32Array).slice(), weight, axis: 0 });
  }

  setTarget(x: number, z: number) {
    this.target = new THREE.Vector2(clamp(x, -HALF + 20, HALF - 20), clamp(z, -HALF + 20, HALF - 20));
  }

  /** Segel blähen, Flagge flattern lassen (auch für die Vorschau im Logbuch) */
  animateRig(t: number, sf: number) {
    const billow = 0.3 + 0.95 * sf;
    for (const s of this.sails) {
      const p = s.mesh.geometry.attributes.position as THREE.BufferAttribute;
      const arr = p.array as Float32Array;
      const sgn = s.axis === 0 ? 0.7 : 1;
      for (let i = 0; i < p.count; i++) {
        const bx = s.base[i * 3 + (s.axis === 0 ? 2 : 0)], by = s.base[i * 3 + 1];
        const fl = Math.sin(t * 7 + bx * 1.3 + by * 0.9) * 0.06 * (1 - sf * 0.6) * s.weight[i];
        arr[i * 3 + s.axis] = (0.14 + s.weight[i] * billow + fl) * sgn;
      }
      p.needsUpdate = true;
      s.mesh.geometry.computeVertexNormals();
    }
    const p = this.flag.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const arr = p.array as Float32Array;
    for (let i = 0; i < p.count; i++) {
      const along = -this.flag.base[i * 3 + 2];
      arr[i * 3] = this.flag.base[i * 3] + Math.sin(t * 9 - along * 4) * 0.12 * along;
    }
    p.needsUpdate = true;
  }

  /** Laternen und Fenster (0 = Tag, 1 = Nacht) */
  setLamps(lamps: number) {
    const ghost = this.design.kind === 'ghost';
    const l = ghost ? Math.max(lamps, 0.35) : lamps;
    // Laterne, Fensterschein und Glimmer leuchten auf Wasser und Nachbarschiffe
    const sn = Math.sin(this.heading), cs = Math.cos(this.heading), big = this.design.shape.L / 14;
    const at = (lx: number, y: number, lz: number, c: string, i: number, r: number) => LIGHTS.push(this.x + cs * lx + sn * lz, y, this.z - sn * lx + cs * lz, c, i, r);
    if (this.alive) {
      if (this.look.light || ghost) at(0, this.lanternPos.y, this.lanternPos.z - 0.6, ghost ? '#4affc8' : '#ff9e45', l * 2.6 * big, 15 + big * 7);
      if (this.design.kind !== 'raft' && this.look.light) at(0, this.design.deckY + 5, this.design.cabin.z + this.design.cabin.d * 0.5 + 2.5, ghost ? '#4affc8' : '#ffa450', l * 1.5 * big, 12 + big * 7);
      if (this.design.glow) at(0, 2.6, this.design.shape.L * 0.12, this.design.glow, (0.7 + l * 2.2) * big, 14 + big * 9);
    }
    if (ghost) this.lanternCore.color.setRGB(0.45, 1, 0.85).multiplyScalar(0.8 + l * 4);
    else this.lanternCore.color.setRGB(1, 0.75, 0.42).multiplyScalar(0.6 + l * 5);
    this.windowMat.emissiveIntensity = l * 3.2;
    if (this.glowMat) this.glowMat.emissiveIntensity = 1.1 + l * 2.2;
    if (this.design.glow) for (const m of this.sailMats) m.emissiveIntensity = 0.18 + l * 0.35;
    if (this.sternMat) this.sternMat.emissiveIntensity = l * 2.0;
  }

  update(dt: number, t: number, hm: Heightmap, lamps: number, smoke: Particles, spray: Particles) {
    const prevHeading = this.heading;
    const S = this.design.shape;
    if (!this.puppet) {
    let desired = 0;
    const turnRate = 1.55 * this.turnMul * (0.45 + 0.55 * Math.min(1, (this.speed / this.maxSpeed) * 1.5));
    if (!this.alive) {
      this.target = null;
    } else if (this.manual && (this.manual.throttle !== 0 || this.manual.turn !== 0)) {
      // Tastatursteuerung (WASD / Pfeile)
      this.target = null;
      this.heading += this.manual.turn * turnRate * dt;
      desired = this.manual.throttle > 0 ? this.maxSpeed : this.manual.throttle < 0 ? 0 : this.speed * 0.98;
    } else if (this.target) {
      const dx = this.target.x - this.x, dz = this.target.y - this.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 2.8 && !this.holding) {
        this.target = null;
        this.onArrive?.();
      } else {
        const diff = wrap(Math.atan2(dx, dz) - this.heading);
        this.heading += clamp(diff * 2.6, -turnRate, turnRate) * dt;
        const align = 0.35 + 0.65 * Math.max(0, Math.cos(diff));
        // Gedrückt halten: immer volle Fahrt, ausser der Zeiger liegt direkt auf dem Schiff
        const throttle = this.holding ? clamp((dist - 3) / 7, 0, 1) : clamp(dist / 26, 0.16, 1);
        desired = this.maxSpeed * throttle * align;
      }
    }
    const accel = desired > this.speed ? 5.5 : 7;
    this.speed += clamp(desired - this.speed, -accel * dt, accel * dt);

    // Nicht aufs Land fahren
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const look = S.L / 2 + 0.8 + this.speed * 0.25;
    const hBow = hm.heightAt(this.x + fx * look, this.z + fz * look);
    const hMid = hm.heightAt(this.x + fx * 3, this.z + fz * 3);
    if ((hBow > -0.9 || hMid > -0.9) && this.speed > 0) {
      this.speed = Math.max(0, this.speed - 30 * dt);
      if (this.speed < 0.3 && this.target && !this.holding) {
        const dx = this.target.x - this.x, dz = this.target.y - this.z;
        if (Math.abs(wrap(Math.atan2(dx, dz) - this.heading)) < 0.5) { this.target = null; this.onBlocked?.(); }
      }
    }
    this.x = clamp(this.x + fx * this.speed * dt, -HALF + 15, HALF - 15);
    this.z = clamp(this.z + fz * this.speed * dt, -HALF + 15, HALF - 15);
    }
    // (Marionette: Position, Kurs und Fahrt kommen von aussen, z. B. vom Server)
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    this.turnVel = lerp(this.turnVel, wrap(this.heading - prevHeading) / Math.max(dt, 1e-4), 1 - Math.exp(-dt * 3));

    // Schaukeln auf den Wellen (grössere Schiffe liegen ruhiger)
    const hl = S.L * 0.42, hb = S.B * 0.45;
    const damp = depthDamp(-hm.heightAt(this.x, this.z));
    const rx = Math.cos(this.heading), rz = -Math.sin(this.heading);
    const hB = waveHeight(this.x + fx * hl, this.z + fz * hl, t, damp);
    const hS = waveHeight(this.x - fx * hl, this.z - fz * hl, t, damp);
    const hP = waveHeight(this.x + rx * hb, this.z + rz * hb, t, damp);
    const hN = waveHeight(this.x - rx * hb, this.z - rz * hb, t, damp);
    const k = 1 - Math.exp(-dt * 4);
    this.y = lerp(this.y, (hB + hS + hP + hN) / 4, k);
    this.pitch = lerp(this.pitch, -Math.atan2(hB - hS, hl * 2) - this.speed * 0.004, k);
    // Krängung in der Kurve: begrenzt, lange Schiffe liegen steifer (Kutter bis ~20°, Sternenkoloss bis ~7°)
    const lean = clamp(6.5 / S.L, 0.13, 0.5);
    this.roll = lerp(this.roll, Math.atan2(hP - hN, hb * 2) - lean * Math.tanh((this.turnVel * this.speed * 0.02) / lean), k);
    this.kickRoll *= Math.exp(-dt * 5);
    let sinkY = 0, sinkRoll = 0, sinkPitch = 0;
    if (!this.alive) {
      // Untergang: Schlagseite, dann langsam abtauchen
      this.sinkT += dt;
      sinkRoll = Math.min(1, this.sinkT / 2.5) * 0.55;
      sinkPitch = Math.min(1, this.sinkT / 3) * -0.18;
      sinkY = -Math.max(0, this.sinkT - 0.8) * 1.6;
      if (this.sinkT > 0.3 && Math.random() < dt * 25) {
        const a = Math.random() * Math.PI * 2;
        spray.emit({ x: this.x + Math.cos(a) * 3, y: 0.2, z: this.z + Math.sin(a) * 3, vy: 1.5 + Math.random() * 2, vx: Math.cos(a), vz: Math.sin(a),
          grav: 4, drag: 1, max: 0.9, s0: 0.5, s1: 1.4, r: 0.95, g: 1, b: 1, a: 0.7, fadeIn: 0.05 });
      }
      if (this.sinkT > 5 && this.onSunk) { const cb = this.onSunk; this.onSunk = undefined; cb(); }
    }
    this.group.position.set(this.x, this.y - 0.08 + sinkY, this.z);
    this.group.rotation.y = this.heading;
    this.body.rotation.set(this.pitch + sinkPitch, 0, this.roll + this.kickRoll + sinkRoll);
    this.group.visible = this.sinkT < 9;

    const sf = this.speed / this.maxSpeed;
    this.animateRig(t, sf);
    if (this.flashT > 0 || this.flashMats[0]?.emissiveIntensity) {
      this.flashT = Math.max(0, this.flashT - dt);
      const f = this.flashT / 0.16;
      for (const m of this.flashMats) { m.emissive.setRGB(1, 0.85, 0.7); m.emissiveIntensity = f * f * 0.9; }
    }
    this.setLamps(lamps);
    for (const tr of this.turrets) {
      const w = this.aim ? wrap(Math.atan2(this.aim.x - this.x, this.aim.z - this.z) - this.heading) : 0;
      tr.mesh.rotation.y += clamp(wrap(w - tr.mesh.rotation.y), -1.6 * dt, 1.6 * dt);
    }

    // Beschädigt: dunkler Rauch aus dem Deck; brennend: Flammen
    this.dmgSmokeT += dt;
    if (this.alive && (this.hp < this.maxHp * 0.45 || this.burning > 0) && this.dmgSmokeT > 0.09) {
      this.dmgSmokeT = 0;
      const p = this.body.localToWorld(new THREE.Vector3((Math.random() - 0.5) * S.B * 0.45, 1.0, (Math.random() - 0.5) * S.L * 0.5));
      const g = 0.18 + Math.random() * 0.1;
      smoke.emit({ x: p.x, y: p.y, z: p.z, vx: Math.sin(this.heading) * this.speed * 0.5, vy: 2.2, vz: Math.cos(this.heading) * this.speed * 0.5,
        drag: 0.7, max: 2.6, s0: 1.2, s1: 4.5, r: g, g, b: g, a: 0.38, fadeIn: 0.2 });
    }
    if (this.burning > 0) {
      this.burning -= dt;
      for (let k = 0; k < 2; k++) {
        const p = this.body.localToWorld(new THREE.Vector3((Math.random() - 0.5) * S.B * 0.55, 0.9, (Math.random() - 0.5) * S.L * 0.58));
        this.fire?.emit({ x: p.x, y: p.y, z: p.z, vy: 2.5 + Math.random() * 2, vx: Math.sin(this.heading) * this.speed * 0.6, vz: Math.cos(this.heading) * this.speed * 0.6,
          max: 0.5 + Math.random() * 0.3, s0: 1.0, s1: 0.2, r: 2.6, g: 1.0, b: 0.25, a: 1, fadeIn: 0.05, drag: 0.5 });
      }
    }

    // Rauch aus dem Kamin (Geisterschiff: türkiser Dunst)
    this.smokeT += dt;
    const big = this.design.chimney === 'big' || this.design.chimney === 'funnels', ghost = this.design.kind === 'ghost';
    const nf = this.funnelTops.length;
    if (this.smokeT > (nf ? 0.05 / nf : big ? 0.035 : ghost ? 0.12 : 0.05) && (this.chimney || ghost)) {
      this.smokeT = 0;
      const top = nf ? this.funnelTops[this.funnelI++ % nf] : this.chimney;
      const wp = top ? this.body.localToWorld(top.clone()) : this.body.localToWorld(new THREE.Vector3((Math.random() - 0.5) * S.B, 0.6, (Math.random() - 0.5) * S.L));
      const inh = this.speed * 0.55;
      if (ghost) {
        smoke.emit({ x: wp.x, y: wp.y, z: wp.z, vx: Math.sin(this.heading) * inh * 0.5, vy: 0.5, vz: Math.cos(this.heading) * inh * 0.5, drag: 0.8,
          max: 2.2, s0: 1.5, s1: 4, r: 0.5, g: 1.0, b: 0.92, a: 0.12, fadeIn: 0.4 });
      } else {
        const g = big ? 0.32 + Math.random() * 0.1 : 0.55 + Math.random() * 0.15;
        smoke.emit({ x: wp.x + (Math.random() - 0.5) * 0.3, y: wp.y, z: wp.z + (Math.random() - 0.5) * 0.3,
          vx: 0.5 + Math.random() * 0.3 + Math.sin(this.heading) * inh, vy: big ? 2.2 : 1.5, vz: 0.25 + Math.cos(this.heading) * inh, drag: 0.55,
          max: big ? 4.2 : 3.4, s0: big ? 1.8 : 1.1, s1: big ? 7 : 5.2, r: g, g, b: g * 1.02, a: big ? 0.22 : 0.16, fadeIn: 0.35 });
      }
    }
    // Gischt am Bug
    this.sprayT += dt;
    if (sf > 0.35 && this.sprayT > 0.05) {
      this.sprayT = 0;
      for (const sgn of [-1, 1]) {
        const lx = sgn * S.B * 0.25, lz = S.L / 2 - 1.4;
        const wx = this.x + fx * lz + rx * lx, wz = this.z + fz * lz + rz * lx;
        const out = sgn * (1.5 + Math.random() * 1.5) * sf;
        spray.emit({ x: wx, y: this.y + 0.2, z: wz, vx: rx * out + fx * this.speed * 0.6, vy: 1.6 + Math.random() * 1.6 * sf,
          vz: rz * out + fz * this.speed * 0.6, grav: 7, drag: 1.2, max: 0.7, s0: 0.5, s1: 1.1, r: 1, g: 1, b: 1, a: 0.75 * sf, fadeIn: 0.05 });
      }
    }
  }

  /** Mündungen der Geschütztürme (Welt) */
  turretMuzzles() {
    return this.turrets.map(({ mesh, k }) => { mesh.updateWorldMatrix(true, false); return mesh.localToWorld(new THREE.Vector3(0, 0.5 * k, 3.1 * k)); });
  }
  teslaWorld() { return this.teslaTops.map((v) => this.body.localToWorld(v.clone())); }

  lanternWorld() { return this.body.localToWorld(this.lanternPos.clone()); }

  /** Partikelsystem für Flammen (additiv), von aussen gesetzt */
  fire?: Particles;

  /** Weltpunkt → lokale Schiffskoordinaten (x quer, z längs, +z = Bug, +x = Backbord) */
  toLocal(x: number, z: number) {
    const dx = x - this.x, dz = z - this.z;
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    return { lx: dx * c - dz * s, lz: dx * s + dz * c };
  }

  /** Liegt der Punkt im Rumpf (mit Spielraum)? */
  hitTest(x: number, z: number, pad = 0.6) {
    const { lx, lz } = this.toLocal(x, z);
    return (lx / (this.halfB + pad)) ** 2 + ((lz - 0.2) / (this.halfL + pad)) ** 2 <= 1;
  }

  /** Mündungen einer Breitseite in Weltkoordinaten (side +1 = Backbord/lokal +x, -1 = Steuerbord) */
  muzzles(side: number) {
    const S = this.design.shape, raft = this.design.kind === 'raft';
    return this.design.cannons.map((cz) => {
      const t = (cz + S.L / 2) / S.L;
      const w = raft ? S.B / 2 - 0.2 : (S.B / 2) * widthProfile(t);
      return this.body.localToWorld(new THREE.Vector3(side * (w + 0.6), this.design.deckY + 0.5, cz));
    });
  }

  /** neue Segelfarben (Kosmetik) */
  setSails(look: Omit<SailLook, 'emblem'>) {
    this.sailLook = look;
    if (this.design.kind === 'ghost') return; // Geistersegel bleiben, wie sie sind
    const [plain, emblem] = this.sailMats;
    plain.map?.dispose(); emblem.map?.dispose();
    plain.map = sailTexture(false, 5, { ...look, emblem: this.look.sail.emblem });
    emblem.map = sailTexture(true, 5, { ...look, emblem: this.look.sail.emblem });
    if (this.design.glow) { plain.emissiveMap = plain.map; emblem.emissiveMap = emblem.map; }
    plain.needsUpdate = emblem.needsUpdate = true;
  }

  bowTip() {
    const D = this.design;
    if (D.bowsprit <= 0) return this.body.localToWorld(new THREE.Vector3(0, D.deckY + 0.8, D.shape.L / 2 + 0.3));
    return this.body.localToWorld(new THREE.Vector3(0, D.deckY + 1.65, D.shape.L / 2 + D.bowsprit - 0.7));
  }

  hitFlash() { this.flashT = 0.16; }

  /** Rückstoss beim Feuern: Schiff krängt kurz zur anderen Seite */
  kick(side: number) { this.kickRoll += side * 0.07 * (12 / this.design.shape.L); }

  get forwardX() { return Math.sin(this.heading); }
  get forwardZ() { return Math.cos(this.heading); }
  get velX() { return Math.sin(this.heading) * this.speed; }
  get velZ() { return Math.cos(this.heading) * this.speed; }

  /** Schaden nehmen; gibt true zurück, wenn das Schiff dadurch sinkt */
  damage(n: number) {
    if (!this.alive) return false;
    this.hp = Math.max(0, this.hp - n);
    if (this.hp <= 0) {
      this.alive = false;
      this.sinkT = 0;
      this.burning = 0;
      return true;
    }
    return false;
  }

  /** Wieder flott machen (nach dem Untergang) */
  respawn(x: number, z: number, heading: number) {
    this.x = x; this.z = z; this.heading = heading;
    this.speed = 0; this.target = null;
    this.hp = this.maxHp; this.alive = true; this.sinkT = 0; this.burning = 0;
    this.group.visible = true;
  }
}

// Kleines Boot für Hafen und Verkehr
export function smallBoat(color: string, seed = 1, withSail = true) {
  const g = new THREE.Group();
  const shape: HullShape = { L: 5.6, B: 2.1, keel: -0.6, sheerMid: 0.55 };
  const hull = new THREE.Mesh(hullGeometry(shape),
    addWorldFX(new THREE.MeshStandardMaterial({ map: hullTexture(color, seed), vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })));
  hull.castShadow = true;
  g.add(hull);
  const parts: THREE.BufferGeometry[] = [
    box(1.6, 0.06, 4.2, '#b48a5a', { y: 0.3, z: -0.2 }),
    box(0.9, 0.7, 1.1, '#e8dcc4', { y: 0.65, z: -1.3 }),
    box(1.1, 0.1, 1.3, color, { y: 1.02, z: -1.3 }),
  ];
  if (withSail) {
    parts.push(cyl(0.06, 0.08, 4.4, 6, '#6b4a2e', { y: 2.4, z: 0.8 }));
    parts.push(cyl(0.12, 0.12, 2.4, 6, '#efe4c8', { y: 1.1, z: 0.1, rx: Math.PI / 2 - 0.25 }));
  }
  const det = new THREE.Mesh(merge(parts), flatMat());
  det.castShadow = true;
  g.add(det);
  return g;
}

export { place };
