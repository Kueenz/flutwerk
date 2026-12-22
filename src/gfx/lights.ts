// Gemeinsamer Lichttopf: Laternen, Mündungsfeuer, Explosionen und Blitze beleuchten Wasser UND Modelle.
// Statt teurer Einzellampen wählt der Topf jedes Bild die wichtigsten Lichter rund um die Kamera aus.
import * as THREE from 'three';
import { U, MAX_LIGHTS } from './uniforms';

interface L { x: number; y: number; z: number; r: number; cr: number; cg: number; cb: number; i: number }
interface Static extends L { lamp: number; ph: number }
interface Flash extends L { t: number; dur: number }

const tmp = new THREE.Color();
const CELL = 120;

export class LightField {
  private grid = new Map<string, Static[]>();
  private flashes: Flash[] = [];
  private frame: L[] = [];
  /** wie viele Lichter höchstens (Qualität) */
  max = MAX_LIGHTS;

  /** Festes Licht. lamp 1 = nur bei Dunkelheit, 0 = immer */
  add(x: number, y: number, z: number, color: string, i: number, r: number, lamp = 1) {
    tmp.set(color);
    const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    if (!this.grid.has(k)) this.grid.set(k, []);
    this.grid.get(k)!.push({ x, y, z, r, cr: tmp.r, cg: tmp.g, cb: tmp.b, i, lamp, ph: (x * 1.3 + z * 0.7) % 6.28 });
  }
  /** kurzes Aufleuchten: Mündungsfeuer, Explosion, Blitz */
  flash(x: number, y: number, z: number, color: string, i: number, r: number, dur: number) {
    tmp.set(color);
    if (this.flashes.length > 40) this.flashes.shift();
    this.flashes.push({ x, y, z, r, cr: tmp.r, cg: tmp.g, cb: tmp.b, i, t: 0, dur });
  }
  /** bewegtes Licht, gilt nur für dieses Bild (Schiffslaternen, Geschosse, Gegner) */
  push(x: number, y: number, z: number, color: string, i: number, r: number) {
    if (i <= 0.01) return;
    tmp.set(color);
    this.frame.push({ x, y, z, r, cr: tmp.r, cg: tmp.g, cb: tmp.b, i });
  }

  update(dt: number, t: number, lamps: number, cx: number, cz: number, reach: number) {
    const cand: { l: L; i: number; w: number }[] = [];
    const see = (l: L, i: number, boost = 1) => {
      const d = Math.hypot(l.x - cx, l.z - cz) - l.r * 0.5;
      const f = 1 - Math.max(0, d) / reach;
      if (f <= 0 || i <= 0.01) return;
      // am Rand weich ausblenden, damit nichts aufspringt
      const k = Math.min(1, f * 3);
      cand.push({ l, i: i * k, w: i * k * l.r * boost * (0.3 + f) });
    };
    for (let gx = Math.floor((cx - reach) / CELL); gx <= Math.floor((cx + reach) / CELL); gx++)
      for (let gz = Math.floor((cz - reach) / CELL); gz <= Math.floor((cz + reach) / CELL); gz++)
        for (const s of this.grid.get(`${gx},${gz}`) ?? []) {
          const fl = 0.9 + 0.1 * Math.sin(t * 7 + s.ph) * Math.sin(t * 3.1 + s.ph * 2);
          see(s, s.i * fl * (s.lamp * lamps + (1 - s.lamp)));
        }
    this.flashes = this.flashes.filter((f) => (f.t += dt) < f.dur);
    for (const f of this.flashes) { const k = 1 - f.t / f.dur; see(f, f.i * k * k, 3); }
    for (const f of this.frame) see(f, f.i, 2);
    this.frame.length = 0;
    cand.sort((a, b) => b.w - a.w);
    const n = Math.min(this.max, cand.length);
    for (let k = 0; k < n; k++) {
      const { l, i } = cand[k];
      U.uLgtPos.value[k].set(l.x, l.y, l.z, l.r);
      U.uLgtCol.value[k].set(l.cr * i, l.cg * i, l.cb * i, 1);
    }
    U.uLgtN.value = n;
  }
}

export const LIGHTS = new LightField();

export const LIGHTS_GLSL = /* glsl */ `
uniform vec4 uLgtPos[${MAX_LIGHTS}];
uniform vec4 uLgtCol[${MAX_LIGHTS}];
uniform int uLgtN;
// weicher Abfall bis zum Radius
float lgtAtt(float d2, float r){ float w = clamp(1.0 - d2 / (r * r), 0.0, 1.0); return w * w / (1.0 + d2 * 0.05); }
`;
