// Geometrie-Helfer: einfärben, platzieren, zusammenführen.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const tmpC = new THREE.Color();

export function paint(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, vary = 0, seed = 1): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv) g.deleteAttribute('uv');
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  tmpC.set(color);
  let s = seed;
  for (let i = 0; i < n; i += 3) {
    let k = 1;
    if (vary > 0) {
      s = (s * 16807) % 2147483647;
      k = 1 + ((s / 2147483647) - 0.5) * vary;
    }
    for (let j = 0; j < 3 && i + j < n; j++) {
      arr[(i + j) * 3] = tmpC.r * k;
      arr[(i + j) * 3 + 1] = tmpC.g * k;
      arr[(i + j) * 3 + 2] = tmpC.b * k;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

export interface Place { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; s?: number | [number, number, number] }

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const v = new THREE.Vector3();
const sc = new THREE.Vector3();

export function place(g: THREE.BufferGeometry, p: Place) {
  e.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0, 'YXZ');
  q.setFromEuler(e);
  v.set(p.x ?? 0, p.y ?? 0, p.z ?? 0);
  if (Array.isArray(p.s)) sc.set(p.s[0], p.s[1], p.s[2]);
  else sc.setScalar(p.s ?? 1);
  m4.compose(v, q, sc);
  g.applyMatrix4(m4);
  return g;
}

export const box = (w: number, h: number, d: number, color: THREE.ColorRepresentation, p: Place = {}, vary = 0.06) =>
  place(paint(new THREE.BoxGeometry(w, h, d), color, vary), p);

export const cyl = (rt: number, rb: number, h: number, seg: number, color: THREE.ColorRepresentation, p: Place = {}, vary = 0.05) =>
  place(paint(new THREE.CylinderGeometry(rt, rb, h, seg), color, vary), p);

export const ico = (r: number, color: THREE.ColorRepresentation, p: Place = {}, detail = 0, vary = 0.12) =>
  place(paint(new THREE.IcosahedronGeometry(r, detail), color, vary), p);

// Zylinder zwischen zwei Punkten (für Masten, Stangen, Gitter)
export function beam(a: THREE.Vector3, b: THREE.Vector3, r: number, color: THREE.ColorRepresentation, seg = 6) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const g = paint(new THREE.CylinderGeometry(r, r, len, seg), color, 0.05);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  g.applyMatrix4(new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1)));
  return g;
}

export function merge(list: THREE.BufferGeometry[]) {
  const clean = list.map((g) => {
    const out = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(out.attributes)) if (!['position', 'normal', 'color'].includes(k)) out.deleteAttribute(k);
    if (!out.attributes.normal) out.computeVertexNormals();
    return out;
  });
  const m = mergeGeometries(clean, false);
  if (!m) throw new Error('merge failed');
  return m;
}

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = true) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d')!;
  draw(ctx);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}
