// Sehenswertes der neuen Seegebiete: Ankerplatz-Bojen, leuchtende Korallen, Wracks, Rost-Türme, Vulkanschlote, Schwefelkristalle.
import * as THREE from 'three';
import { Heightmap } from './heightmap';
import { ZoneDef } from './zones';
import { box, cyl, merge, paint, place } from '../gfx/geo';
import { flatMat, addWorldFX } from '../gfx/materials';
import { hullGeometry, hullTexture } from './hull';
import { Particles } from '../gfx/particles';
import { rng } from '../noise';
import type { Obstacle } from './heightmap';

export function buildZoneMarks(hm: Heightmap, zn: ZoneDef, fx: { smoke?: Particles; sparks?: Particles }) {
  const group = new THREE.Group();
  const obstacles: Obstacle[] = [];
  const R = rng(zn.level * 17 + 3);
  const solid: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  const vents: { x: number; y: number; z: number; s: number }[] = [];

  // Ankerplatz: Bojenkreis um den sicheren Bereich
  if (zn.anchorage) {
    const n = 10;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, x = zn.safe.x + Math.cos(a) * zn.safe.r, z = zn.safe.z + Math.sin(a) * zn.safe.r;
      if (hm.heightAt(x, z) > -1) continue;
      const red = k % 2 === 0;
      solid.push(cyl(0.7, 0.9, 1.4, 10, red ? '#c94a32' : '#f2ede2', { x, y: 0.2, z }, 0.05));
      solid.push(cyl(0.12, 0.12, 2.4, 6, '#3a3a3a', { x, y: 1.6, z }));
      solid.push(place(paint(new THREE.ConeGeometry(0.4, 0.7, 6), red ? '#c94a32' : '#f2ede2', 0), { x, y: 3.0, z }));
      lamps.push(place(new THREE.SphereGeometry(0.22, 8, 6), { x, y: 3.5, z }));
    }
    // kleiner Steg mit Laterne in der Mitte
    const cx = zn.safe.x, cz = zn.safe.z;
    solid.push(box(7, 0.4, 3, '#7a5a3a', { x: cx, y: 0.35, z: cz }, 0.08));
    for (const dx of [-3, 3]) for (const dz of [-1.2, 1.2]) solid.push(cyl(0.18, 0.18, 2.4, 6, '#4a3220', { x: cx + dx, y: -0.4, z: cz + dz }));
    solid.push(cyl(0.1, 0.1, 3, 6, '#2b2e33', { x: cx + 2.6, y: 2, z: cz }));
    lamps.push(place(new THREE.SphereGeometry(0.35, 10, 8), { x: cx + 2.6, y: 3.6, z: cz }));
    obstacles.push({ x: cx, z: cz, r: 4 });
  }

  for (const m of zn.marks) {
    const y0 = hm.heightAt(m.x, m.z);
    const s = m.s;
    if (m.kind === 'coral') {
      // leuchtende Korallenstöcke knapp über dem Wasser
      for (let k = 0; k < 9; k++) {
        const a = R() * Math.PI * 2, r = R() * 6 * s, x = m.x + Math.cos(a) * r, z = m.z + Math.sin(a) * r;
        const h = (1.5 + R() * 3.5) * s;
        const col = ['#5ff6ff', '#ff7ad8', '#9affb0', '#c09aff'][k % 4];
        glow.push(place(paint(new THREE.CylinderGeometry(0.12 * s, 0.35 * s, h, 6), col, 0.15), { x, y: h / 2 - 0.6, z, rz: (R() - 0.5) * 0.5, rx: (R() - 0.5) * 0.5 }));
        glow.push(place(paint(new THREE.SphereGeometry(0.4 * s, 7, 5), col, 0.1), { x, y: h - 0.4, z }));
      }
      obstacles.push({ x: m.x, z: m.z, r: 6 * s });
    } else if (m.kind === 'wreck') {
      // halb versunkenes, rostiges Schiff
      const g = new THREE.Mesh(hullGeometry({ L: 16 * s, B: 5 * s, keel: -1.6, sheerMid: 1.1 }),
        addWorldFX(new THREE.MeshStandardMaterial({ map: hullTexture('#6a3a24', 77 + Math.floor(R() * 9), true), vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, color: '#c89070' })));
      g.position.set(m.x, -1.2, m.z);
      g.rotation.set(0.12, m.r ?? 0, 0.35);
      g.castShadow = true;
      group.add(g);
      solid.push(place(cyl(0.18 * s, 0.25 * s, 9 * s, 6, '#4a3424'), { x: m.x + Math.sin(m.r ?? 0) * 2, y: 2.4, z: m.z + Math.cos(m.r ?? 0) * 2, rz: 0.5, rx: 0.2 }));
      obstacles.push({ x: m.x, z: m.z, r: 3.5 * s });
    } else if (m.kind === 'tower') {
      // verrosteter Turm einer versunkenen Fabrik
      const h = (10 + R() * 10) * s, w = 7 * s;
      solid.push(box(w, h, w, '#7a4a30', { x: m.x, y: h / 2 - 3, z: m.z, rx: (R() - 0.5) * 0.08, rz: (R() - 0.5) * 0.08 }, 0.12));
      for (let k = 0; k < 4; k++) solid.push(box(w + 0.3, 0.4, w + 0.3, '#5a3020', { x: m.x, y: 1 + k * (h / 4), z: m.z }, 0.05));
      solid.push(cyl(0.8 * s, 1 * s, 6 * s, 8, '#6a3a24', { x: m.x + w * 0.3, y: h - 0.5, z: m.z }));
      obstacles.push({ x: m.x, z: m.z, r: w * 0.8 });
    } else if (m.kind === 'vent') {
      // Vulkanschlot auf der Insel: dunkler Kegel mit glühendem Krater, Dampf steigt auf
      const top = Math.max(y0, 2) + 6 * s;
      solid.push(place(paint(new THREE.ConeGeometry(6 * s, 9 * s, 9, 1, true), '#2e2a26', 0.12), { x: m.x, y: top - 4.5 * s, z: m.z }));
      glow.push(place(paint(new THREE.CylinderGeometry(1.6 * s, 1.2 * s, 0.4, 10), '#ff8a20', 0), { x: m.x, y: top - 0.4, z: m.z }));
      vents.push({ x: m.x, y: top, z: m.z, s });
    } else if (m.kind === 'platform') {
      // verlassene Bohrinsel: vier Beine, Deck, Kran, Fackel – Rost überall
      const rot = m.r ?? 0, ca = Math.cos(rot), sa = Math.sin(rot);
      const at = (lx: number, lz: number) => ({ x: m.x + lx * ca - lz * sa, z: m.z + lx * sa + lz * ca });
      const L = 7 * s;
      for (const [lx, lz] of [[-L, -L], [L, -L], [-L, L], [L, L]]) {
        const p = at(lx, lz);
        solid.push(cyl(0.7 * s, 0.9 * s, 14, 8, '#6a4a34', { x: p.x, y: -2, z: p.z }, 0.08));
        solid.push(cyl(0.95 * s, 0.95 * s, 0.6, 8, '#c9a23a', { x: p.x, y: 0.4, z: p.z }, 0.05));
        obstacles.push({ x: p.x, z: p.z, r: 1.3 * s });
      }
      // Querstreben
      for (const [lx, lz, len, ry] of [[0, -L, 2 * L, 0], [0, L, 2 * L, 0], [-L, 0, 2 * L, Math.PI / 2], [L, 0, 2 * L, Math.PI / 2]] as const) {
        const p = at(lx, lz);
        solid.push(box(len, 0.35, 0.35, '#5a3a28', { x: p.x, y: 2.2, z: p.z, ry: ry - rot }, 0.06));
      }
      const c = at(0, 0);
      solid.push(box(2 * L + 4 * s, 0.9, 2 * L + 4 * s, '#7a5a40', { x: c.x, y: 5.2, z: c.z, ry: -rot }, 0.1));
      const hut = at(-L * 0.4, -L * 0.3);
      solid.push(box(5 * s, 3.2 * s, 4 * s, '#a8a196', { x: hut.x, y: 5.6 + 1.6 * s, z: hut.z, ry: -rot }, 0.08));
      solid.push(box(5.4 * s, 0.4, 4.4 * s, '#8a3a2a', { x: hut.x, y: 5.8 + 3.2 * s, z: hut.z, ry: -rot }, 0.05));
      // Kranarm
      const cr = at(L * 0.6, L * 0.5);
      solid.push(cyl(0.4, 0.5, 9 * s, 6, '#c9a23a', { x: cr.x, y: 5.6 + 4.5 * s, z: cr.z }, 0.05));
      solid.push(box(12 * s, 0.5, 0.5, '#c9a23a', { x: cr.x - 4 * s * ca, y: 5.6 + 9 * s, z: cr.z - 4 * s * sa, ry: -rot, rz: 0.25 }, 0.05));
      // Fackelturm mit ewiger Flamme
      const fl = at(L + 2 * s, -L - 2 * s);
      solid.push(cyl(0.3, 0.45, 12 * s, 6, '#4a3a30', { x: fl.x, y: 5.6 + 6 * s, z: fl.z, rz: 0.12 }, 0.05));
      glow.push(place(paint(new THREE.ConeGeometry(0.9 * s, 2.6 * s, 7), '#ff9a2a', 0), { x: fl.x + 0.7 * s, y: 5.6 + 12.6 * s, z: fl.z }));
      vents.push({ x: fl.x + 0.7 * s, y: 5.6 + 13 * s, z: fl.z, s: 0.5 });

    } else if (m.kind === 'crystal') {
      // gelbe Schwefelkristalle, die aus dem Wasser ragen
      for (let k = 0; k < 7; k++) {
        const a = R() * Math.PI * 2, r = R() * 4 * s, x = m.x + Math.cos(a) * r, z = m.z + Math.sin(a) * r, h = (2 + R() * 4) * s;
        glow.push(place(paint(new THREE.CylinderGeometry(0.01, 0.5 * s, h, 6), k % 3 ? '#f2d22a' : '#e8ff6a', 0.1), { x, y: h / 2 - 0.8, z, rx: (R() - 0.5) * 0.6, rz: (R() - 0.5) * 0.6 }));
      }
      obstacles.push({ x: m.x, z: m.z, r: 4 * s });
    }
  }

  if (solid.length) { const mesh = new THREE.Mesh(merge(solid), flatMat()); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); }
  const glowMat = flatMat({ emissive: '#ffffff', emissiveIntensity: 0.55 });
  if (glow.length) { const mesh = new THREE.Mesh(merge(glow), glowMat); mesh.castShadow = true; group.add(mesh); }
  const lampMat = new THREE.MeshBasicMaterial({ color: '#ffcf7a' });
  if (lamps.length) group.add(new THREE.Mesh(merge(lamps.map((g) => paint(g, '#ffffff', 0))), lampMat));

  let steamT = 0;
  const update = (t: number, lampsK: number, fx0 = 0, fz0 = 0) => {
    lampMat.color.setRGB(1, 0.78, 0.45).multiplyScalar(0.6 + lampsK * 4);
    glowMat.emissiveIntensity = 0.45 + lampsK * 1.1 + Math.sin(t * 1.3) * 0.05;
    // Dampf und Funken aus den Schloten
    steamT += 1 / 60;
    if (steamT > 0.08 && fx.smoke && fx.sparks) {
      const smoke = fx.smoke, sparks = fx.sparks;
      steamT = 0;
      for (const v of vents) {
        if (Math.abs(v.x - fx0) > 260 || Math.abs(v.z - fz0) > 260) continue;
        smoke.emit({ x: v.x + (Math.random() - 0.5) * 2 * v.s, y: v.y, z: v.z + (Math.random() - 0.5) * 2 * v.s, vx: 0.6, vy: 3 + Math.random() * 2, vz: 0.3, drag: 0.4,
          max: 5, s0: 2.5 * v.s, s1: 9 * v.s, r: 0.85, g: 0.86, b: 0.7, a: 0.28, fadeIn: 0.3 });
        if (Math.random() < 0.3) sparks.emit({ x: v.x, y: v.y, z: v.z, vy: 4 + Math.random() * 3, vx: (Math.random() - 0.5) * 2, vz: (Math.random() - 0.5) * 2, grav: 6, max: 1, s0: 0.6, s1: 0.1, r: 3, g: 1.4, b: 0.3, a: 1, fadeIn: 0.02 });
      }
    }
  };
  return { group, obstacles, update };
}
