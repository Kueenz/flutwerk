// Palmen, Laubbäume, Büsche und Felsen – als Instanzen, damit es viele sein können.
import * as THREE from 'three';
import { rng, fbm } from '../noise';
import { Heightmap } from './heightmap';
import { zone } from './zones';
import { paint, place, merge, cyl, ico } from '../gfx/geo';
import { flatMat } from '../gfx/materials';

function frond(len: number, color: string, angle: number, droop: number, seed: number) {
  const pos: number[] = [];
  const segs = 6;
  const pts: THREE.Vector3[] = [];
  const dir = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
  const side = new THREE.Vector3(-dir.z, 0, dir.x);
  for (let k = 0; k <= segs; k++) {
    const t = k / segs;
    pts.push(new THREE.Vector3().addScaledVector(dir, t * len).setY(0.35 * t - droop * t * t * len * 0.35));
  }
  for (let k = 0; k < segs; k++) {
    const t0 = k / segs, t1 = (k + 1) / segs;
    const w0 = Math.sin(Math.PI * Math.min(1, t0 * 1.15)) * 0.55 + 0.04;
    const w1 = Math.sin(Math.PI * Math.min(1, t1 * 1.15)) * 0.55 + 0.04;
    const p0 = pts[k], p1 = pts[k + 1];
    const l0 = p0.clone().addScaledVector(side, w0).setY(p0.y - w0 * 0.35);
    const r0 = p0.clone().addScaledVector(side, -w0).setY(p0.y - w0 * 0.35);
    const l1 = p1.clone().addScaledVector(side, w1).setY(p1.y - w1 * 0.35);
    const r1 = p1.clone().addScaledVector(side, -w1).setY(p1.y - w1 * 0.35);
    for (const v of [p0, l0, p1, p1, l0, l1, p0, p1, r0, r0, p1, r1]) pos.push(v.x, v.y, v.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return paint(g, color, 0.1, seed);
}

function palmGeometry(seed: number) {
  const R = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const H = 5.6 + R() * 1.2;
  const bend = 0.8 + R() * 0.8;
  const segs = 7;
  let prev = new THREE.Vector3(0, 0, 0);
  let top = prev;
  for (let k = 1; k <= segs; k++) {
    const t = k / segs;
    const p = new THREE.Vector3(bend * t * t, H * t, 0);
    const r = 0.26 - t * 0.1;
    const dir = new THREE.Vector3().subVectors(p, prev);
    const g = paint(new THREE.CylinderGeometry(r * 0.92, r, dir.length() * 1.02, 6), k % 2 ? '#8a6a48' : '#76593b', 0.05);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    g.applyMatrix4(new THREE.Matrix4().compose(prev.clone().add(p).multiplyScalar(0.5), quat, new THREE.Vector3(1, 1, 1)));
    parts.push(g);
    prev = p;
    top = p;
  }
  const nF = 8;
  for (let i = 0; i < nF; i++) {
    const ang = (i / nF) * Math.PI * 2 + R() * 0.4;
    const f = frond(2.8 + R() * 0.8, i % 2 ? '#4f9a3e' : '#5eaa45', ang, 1.1 + R() * 0.5, seed * 10 + i);
    f.translate(top.x, top.y, top.z);
    parts.push(f);
  }
  for (let i = 0; i < 3; i++) parts.push(ico(0.2, '#6b4a2a', { x: top.x + Math.cos(i * 2.1) * 0.25, y: top.y - 0.25, z: Math.sin(i * 2.1) * 0.25 }));
  return merge(parts);
}

function treeGeometry(seed: number) {
  const R = rng(seed);
  const parts = [cyl(0.2, 0.3, 2.6, 6, '#6e5236', { y: 1.3 })];
  const greens = ['#5e9b45', '#6aa94d', '#4f8a3c', '#77b356'];
  for (let i = 0; i < 4; i++) {
    const r = 1.3 + R() * 0.7;
    parts.push(ico(r, greens[i % 4], { x: (R() - 0.5) * 1.6, y: 3.0 + R() * 1.6 + (i === 0 ? 0.6 : 0), z: (R() - 0.5) * 1.6, ry: R() * 3 }, 0, 0.16));
  }
  return merge(parts);
}

function bushGeometry() {
  return merge([
    ico(0.9, '#5a9842', { y: 0.5, s: [1.2, 0.8, 1.1] }),
    ico(0.7, '#6aa84b', { x: 0.7, y: 0.4, z: 0.3, s: [1, 0.8, 1] }),
    ico(0.6, '#4f8a3c', { x: -0.6, y: 0.35, z: -0.2 }),
  ]);
}

function rockGeometry(seed: number) {
  const R = rng(seed);
  const g = new THREE.DodecahedronGeometry(1, 0);
  const p = g.attributes.position;
  const map = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!map.has(key)) map.set(key, 0.75 + R() * 0.5);
    const k = map.get(key)!;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.7, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return paint(g, '#9d9484', 0.14, seed);
}

interface Spot { x: number; y: number; z: number; s: number; r: number }

export function buildVegetation(hm: Heightmap, exclude: (x: number, z: number) => boolean) {
  const R = rng(7);
  const palms: Spot[] = [], trees: Spot[] = [], bushes: Spot[] = [], rocks: Spot[] = [];
  const slopeAt = (x: number, z: number) => {
    const e = 1.2;
    const dx = hm.heightAt(x + e, z) - hm.heightAt(x - e, z);
    const dz = hm.heightAt(x, z + e) - hm.heightAt(x, z - e);
    return Math.hypot(dx, dz) / (2 * e);
  };
  const zn = zone();
  const frost = zn.veg === 'eis';
  const karg = zn.veg === 'karg' || frost;
  for (const is of zn.islands) {
    const tries = Math.floor(is.r * is.r * (karg ? 0.12 : 0.32));
    for (let n = 0; n < tries; n++) {
      const ang = R() * Math.PI * 2, rad = Math.sqrt(R()) * is.r * 1.25;
      const x = is.x + Math.cos(ang) * rad, z = is.z + Math.sin(ang) * rad;
      const h = hm.heightAt(x, z);
      if (h < 1.3 || exclude(x, z)) continue;
      const sl = slopeAt(x, z);
      const grove = fbm(x * 0.03, z * 0.03, 3, 21);
      const spot = { x, y: h - 0.1, z, s: 0.8 + R() * 0.45, r: R() * Math.PI * 2 };
      if (sl > 0.75) { if (R() < 0.35) rocks.push({ ...spot, s: 0.8 + R() * 1.6 }); continue; }
      // karge Inseln (Rostsee, Schwefelgraben): nur Felsen und dürres Gebüsch
      if (karg) { if (R() < 0.5) rocks.push({ ...spot, s: 0.7 + R() * 1.8 }); else if (!frost && R() < 0.5) bushes.push(spot); continue; }
      if (h < 3.2) { if (R() < 0.55 + grove * 0.4) palms.push(spot); else if (R() < 0.25) bushes.push(spot); }
      else if (grove > -0.05) { if (R() < 0.7) trees.push(spot); else if (R() < 0.5) palms.push(spot); }
      else if (R() < 0.3) bushes.push(spot);
      else if (R() < 0.12) rocks.push({ ...spot, s: 0.6 + R() * 1.2 });
    }
    // Felsen an der Küstenlinie
    for (let n = 0; n < is.r * 0.5; n++) {
      const ang = R() * Math.PI * 2;
      const x = is.x + Math.cos(ang) * is.r * (0.95 + R() * 0.2), z = is.z + Math.sin(ang) * is.r * (0.95 + R() * 0.2);
      const h = hm.heightAt(x, z);
      if (h > -1.2 && h < 2.5 && !exclude(x, z)) rocks.push({ x, y: h - 0.3, z, s: 0.7 + R() * 1.5, r: R() * 6 });
    }
  }
  const group = new THREE.Group();
  // in 250-m-Felder aufteilen: nur sichtbare Felder werden gezeichnet
  const CH = 250;
  const chunks = (list: Spot[]) => {
    const m = new Map<number, Spot[]>();
    for (const s of list) { const k = Math.floor((s.x + 5000) / CH) * 1000 + Math.floor((s.z + 5000) / CH); (m.get(k) ?? m.set(k, []).get(k)!).push(s); }
    return [...m.values()];
  };
  const mk = (geos: THREE.BufferGeometry[], spots: Spot[], sway: number, shadow = true) => {
    const mat = flatMat({ side: THREE.DoubleSide }, sway);
    geos.forEach((geo, gi) => {
      for (const sub of chunks(spots.filter((_, i) => i % geos.length === gi))) {
      const im = new THREE.InstancedMesh(geo, mat, sub.length);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
      sub.forEach((s, i) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.r);
        m.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(s.s, s.s, s.s));
        im.setMatrixAt(i, m);
        c.setHSL(0, 0, 0.9 + R() * 0.2);
        im.setColorAt(i, c);
      });
      im.castShadow = shadow;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      group.add(im);
      }
    });
  };
  mk([palmGeometry(1), palmGeometry(2), palmGeometry(3)], palms, 1);
  mk([treeGeometry(4), treeGeometry(5)], trees, 0.5);
  mk([bushGeometry()], bushes, 0.3);
  mk([rockGeometry(6), rockGeometry(7), rockGeometry(8)], rocks, 0);
  return group;
}

// Einzelne Palme für den Hafen
export const makePalm = palmGeometry;
export { place };
export const harborExclude = (x: number, z: number) => {
  const H = zone().harbor;
  return !!H && x > -128 && x < -40 && z > -22 && z < 62 && Math.hypot(x - H.x, z - H.z) < 70;
};
