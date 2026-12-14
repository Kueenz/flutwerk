import * as THREE from 'three';
import { WORLD, HALF, HM_RES, DEEP, smoothstep, lerp, clamp } from '../config';
import { fbm, noise2 } from '../noise';
import { zone, ZoneDef } from './zones';
import type { Island, Sandbar } from './layout';

export interface Obstacle { x: number; z: number; r: number; /** Schaumstärke im Wasser (Stege auf Pfählen schäumen kaum) */ foam?: number }

// Insel-Querschnitt: d = normierter Abstand (1 = Küste)
function profile(d: number, peak: number, r: number) {
  if (d < 1) return 0.7 + (peak - 0.7) * (1 - smoothstep(0.12, 1.0, d));
  const c = (d - 1) * r; // Meter seewärts der Küste
  if (c < 3.5) return lerp(0.7, -1.0, smoothstep(0, 3.5, c)); // Strand
  if (c < 13) return lerp(-1.0, -3.0, smoothstep(3.5, 13, c)); // Lagune
  if (c < 32) return lerp(-3.0, DEEP, smoothstep(13, 32, c)); // Abbruch
  return DEEP;
}

function segDist(px: number, pz: number, x1: number, z1: number, x2: number, z2: number) {
  const dx = x2 - x1, dz = z2 - z1;
  const t = clamp(((px - x1) * dx + (pz - z1) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(px - (x1 + dx * t), pz - (z1 + dz * t));
}

// Räumlicher Index: welche Inseln und Sandbänke reichen in welches 100-m-Feld?
const BK = 100, NB = Math.ceil(WORLD / BK);
interface Index { isl: Island[][]; sb: Sandbar[][] }
const INDEX = new WeakMap<ZoneDef, Index>();
const bk = (v: number) => clamp(Math.floor((v + HALF) / BK), 0, NB - 1);
function indexOf(zn: ZoneDef) {
  let ix = INDEX.get(zn);
  if (ix) return ix;
  ix = { isl: Array.from({ length: NB * NB }, () => []), sb: Array.from({ length: NB * NB }, () => []) };
  const put = <T,>(arr: T[][], o: T, x0: number, z0: number, x1: number, z1: number) => {
    for (let j = bk(z0); j <= bk(z1); j++) for (let i = bk(x0); i <= bk(x1); i++) arr[j * NB + i].push(o);
  };
  for (const is of zn.islands) { const e = is.r * 1.7 + 60; put(ix.isl, is, is.x - e, is.z - e, is.x + e, is.z + e); }
  for (const s of zn.sandbars) { const e = s.w * 1.3 + 26; put(ix.sb, s, Math.min(s.x1, s.x2) - e, Math.min(s.z1, s.z2) - e, Math.max(s.x1, s.x2) + e, Math.max(s.z1, s.z2) + e); }
  INDEX.set(zn, ix);
  return ix;
}

export function rawHeight(x: number, z: number, zn: ZoneDef = zone()) {
  let h = DEEP + fbm(x * 0.012, z * 0.012, 3, 7) * 2.5;
  const ix = indexOf(zn), cellK = bk(z) * NB + bk(x);
  for (const is of ix.isl[cellK]) {
    const dist = Math.hypot(x - is.x, z - is.z);
    if (dist > is.r * 1.7 + 60) continue;
    const warp = 1 + 0.32 * fbm(x * 0.021 + is.seed * 13.1, z * 0.021 - is.seed * 7.7, 4, 3);
    const d = dist / (is.r * warp);
    let ih = profile(d, is.peak, is.r);
    if (d < 1) {
      const land = 1 - smoothstep(0.5, 1.0, d);
      ih += land * (fbm(x * 0.05, z * 0.05, 4, 11) * 0.5 + 0.3) * is.peak * 0.5;
    }
    h = Math.max(h, ih);
  }
  for (const s of ix.sb[cellK]) {
    const ds = segDist(x, z, s.x1, s.z1, s.x2, s.z2);
    if (ds > s.w * 1.3 + 26) continue;
    const sh = ds < s.w * 1.3
      ? lerp(s.top, -3.2, smoothstep(0, s.w * 1.3, ds)) + noise2(x * 0.15, z * 0.15, 5) * 0.4 * (1 - ds / (s.w * 1.3))
      : lerp(-3.2, DEEP, smoothstep(s.w * 1.3, s.w * 1.3 + 24, ds));
    h = Math.max(h, sh);
  }
  // Hafenbecken
  const H = zn.harbor;
  const e = H ? Math.hypot(x - H.x, z - H.z) / H.r : 9;
  if (H && e < 1.4) {
    const ch = lerp(H.depth, 30, smoothstep(0.7, 1.4, e)) + noise2(x * 0.2, z * 0.2, 9) * 0.25;
    h = Math.min(h, ch);
  }
  return h;
}

export class Heightmap {
  readonly res = HM_RES;
  readonly cell = WORLD / HM_RES;
  readonly h = new Float32Array(HM_RES * HM_RES);
  readonly foam = new Float32Array(HM_RES * HM_RES);
  texture!: THREE.DataTexture;

  constructor(readonly zn: ZoneDef = zone()) {
    const n = this.res;
    for (let j = 0; j < n; j++) {
      const z = -HALF + (j + 0.5) * this.cell;
      for (let i = 0; i < n; i++) {
        const x = -HALF + (i + 0.5) * this.cell;
        this.h[j * n + i] = rawHeight(x, z, zn);
      }
    }
  }

  heightAt(x: number, z: number) {
    const n = this.res;
    const fx = (x + HALF) / this.cell - 0.5;
    const fz = (z + HALF) / this.cell - 0.5;
    if (fx < 0 || fz < 0 || fx > n - 1 || fz > n - 1) return DEEP;
    const ix = Math.floor(fx), iz = Math.floor(fz);
    const tx = fx - ix, tz = fz - iz;
    const i1 = Math.min(ix + 1, n - 1), j1 = Math.min(iz + 1, n - 1);
    const a = this.h[iz * n + ix], b = this.h[iz * n + i1];
    const c = this.h[j1 * n + ix], d = this.h[j1 * n + i1];
    return lerp(lerp(a, b, tx), lerp(c, d, tx), tz);
  }

  // Schaumringe um Hindernisse im Wasser (Ruinen, Pfähle, Wrack)
  stamp(obstacles: Obstacle[]) {
    const n = this.res;
    for (const o of obstacles) {
      const reach = o.r * 1.4 + 3;
      const i0 = Math.max(0, Math.floor((o.x - reach + HALF) / this.cell));
      const i1 = Math.min(n - 1, Math.ceil((o.x + reach + HALF) / this.cell));
      const j0 = Math.max(0, Math.floor((o.z - reach + HALF) / this.cell));
      const j1 = Math.min(n - 1, Math.ceil((o.z + reach + HALF) / this.cell));
      for (let j = j0; j <= j1; j++) {
        const z = -HALF + (j + 0.5) * this.cell;
        for (let i = i0; i <= i1; i++) {
          const x = -HALF + (i + 0.5) * this.cell;
          const d = Math.hypot(x - o.x, z - o.z);
          const v = (1 - smoothstep(o.r * 0.85, o.r * 1.3 + 2.4, d)) * (o.foam ?? 1);
          const k = j * n + i;
          if (v > this.foam[k]) this.foam[k] = v;
        }
      }
    }
  }

  buildTexture() {
    const n = this.res;
    const data = new Uint16Array(n * n * 4);
    for (let k = 0; k < n * n; k++) {
      data[k * 4] = THREE.DataUtils.toHalfFloat(this.h[k]);
      data[k * 4 + 1] = THREE.DataUtils.toHalfFloat(this.foam[k]);
      data[k * 4 + 2] = 0;
      data[k * 4 + 3] = THREE.DataUtils.toHalfFloat(1);
    }
    const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    this.texture = tex;
    return tex;
  }
}
