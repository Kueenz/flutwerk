// Ankerstadt: Hafen mit Stegen, Häusern, Werft, Labor, Kran und Lichterketten.
import * as THREE from 'three';
import { LIGHTS } from '../gfx/lights';
import { box, cyl, beam, ico, merge, paint } from '../gfx/geo';
import { flatMat } from '../gfx/materials';
import { rng } from '../noise';
import { Heightmap, Obstacle } from './heightmap';
import { HARBOR } from './layout';
import { smallBoat } from './ship';
import { waveHeight, depthDamp } from '../gfx/waves';

const WALLS = ['#ece0c4', '#2f8f8f', '#e0704f', '#e3b13c', '#7fb2c9', '#c96f4a', '#f2e9d6', '#9cc27a'];
const ROOFS = ['#b5523b', '#2f6f6c', '#8a5a3a', '#556870', '#c98a3a'];

export interface Town {
  group: THREE.Group;
  obstacles: Obstacle[];
  exclude: (x: number, z: number) => boolean;
  update: (t: number, lamps: number) => void;
}

export function buildTown(hm: Heightmap): Town {
  const R = rng(99);
  const group = new THREE.Group();
  const parts: THREE.BufferGeometry[] = [];
  const winLit: THREE.BufferGeometry[] = [];
  const winDark: THREE.BufferGeometry[] = [];
  const bulbs: THREE.Vector3[] = [];
  const obstacles: Obstacle[] = [];
  const zones: { x0: number; x1: number; z0: number; z1: number }[] = [];
  const H = (x: number, z: number) => hm.heightAt(x, z);

  // Uferlinie im Westen des Beckens finden
  const shoreX = (z: number) => {
    for (let x = HARBOR.x - 10; x > HARBOR.x - 45; x -= 0.5) if (H(x, z) > 0.35) return x;
    return HARBOR.x - 30;
  };

  // --- Uferpromenade ---
  const DECK = 1.35;
  const wood = '#8a5e3a', woodDark = '#5e3d24', post = '#4a3220';
  const walkZ0 = 2, walkZ1 = 46;
  const walkLine: { x: number; z: number }[] = [];
  for (let z = walkZ0; z <= walkZ1; z += 3) {
    const sx = shoreX(z);
    walkLine.push({ x: sx + 1.0, z });
    parts.push(box(5.2, 0.28, 3.15, R() < 0.5 ? wood : '#93673f', { x: sx + 1.0, y: DECK, z }, 0.08));
    for (const dx of [-2.3, 2.3]) {
      const px = sx + 1.0 + dx;
      parts.push(cyl(0.18, 0.2, DECK + 4, 6, post, { x: px, y: (DECK - 4) / 2, z }));
      if (H(px, z) < -0.3) obstacles.push({ x: px, z, r: 0.6 });
    }
  }
  zones.push({ x0: shoreX(24) - 6, x1: shoreX(24) + 5, z0: walkZ0 - 3, z1: walkZ1 + 3 });

  // --- Stege ins Becken ---
  const piers = [6, 21, 36];
  const pierEnds: THREE.Vector3[] = [];
  for (const pz of piers) {
    const sx = shoreX(pz) + 3.6;
    const len = 18 + R() * 3;
    for (let d = 0; d < len; d += 2.0) {
      parts.push(box(2.15, 0.22, 2.7, R() < 0.5 ? wood : '#97693f', { x: sx + d + 1.0, y: DECK - 0.15, z: pz }, 0.1));
    }
    for (let d = 0; d <= len; d += 3) {
      for (const sgn of [-1, 1]) {
        const px = sx + d, zz = pz + sgn * 1.25;
        parts.push(cyl(0.14, 0.16, 5.4, 6, post, { x: px, y: -1.2, z: zz }));
        obstacles.push({ x: px, z: zz, r: 0.55 });
      }
    }
    const end = new THREE.Vector3(sx + len, DECK, pz);
    pierEnds.push(end);
    parts.push(cyl(0.08, 0.08, 2.6, 6, '#2b2e33', { x: end.x - 0.3, y: DECK + 1.3, z: pz + 1.1 }));
    bulbs.push(new THREE.Vector3(end.x - 0.3, DECK + 2.7, pz + 1.1));
    // Poller und Kisten
    parts.push(cyl(0.18, 0.22, 0.5, 8, '#2b2e33', { x: sx + 4, y: DECK + 0.2, z: pz - 1.0 }));
    parts.push(box(0.8, 0.7, 0.8, '#a07a4a', { x: sx + 9, y: DECK + 0.3, z: pz + 0.6, ry: R() }));
    parts.push(cyl(0.3, 0.27, 0.8, 10, '#7a5230', { x: sx + 12, y: DECK + 0.35, z: pz - 0.7 }));
  }

  // --- Lichterkette entlang der Promenade ---
  const poles: THREE.Vector3[] = [];
  for (let i = 0; i < walkLine.length; i += 2) {
    const w = walkLine[i];
    const p = new THREE.Vector3(w.x + 2.2, DECK + 4.2, w.z);
    poles.push(p);
    parts.push(cyl(0.07, 0.09, 4.2, 6, '#3a2a1e', { x: p.x, y: DECK + 2.1, z: p.z }));
  }
  const wire: number[] = [];
  for (let i = 0; i < poles.length - 1; i++) {
    const a = poles[i], b = poles[i + 1];
    const n = 7;
    let prev = a.clone();
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const p = new THREE.Vector3().lerpVectors(a, b, t);
      p.y -= Math.sin(Math.PI * t) * 0.9;
      wire.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
      if (k < n) bulbs.push(p.clone().setY(p.y - 0.12));
      prev = p;
    }
  }
  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
  group.add(new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: '#2a2018' })));

  // --- Häuser ---
  const houses: { x: number; z: number }[] = [];
  for (let gz = -4; gz <= 54; gz += 7.5) {
    const sx = shoreX(Math.max(walkZ0, Math.min(walkZ1, gz)));
    for (let k = 0; k < 4; k++) {
      const x = sx - 7 - k * 8.5 + (R() - 0.5) * 2.5;
      const z = gz + (R() - 0.5) * 2.5;
      const h = H(x, z);
      if (h < 0.9 || h > 11) continue;
      const slope = Math.abs(H(x + 2, z) - H(x - 2, z)) + Math.abs(H(x, z + 2) - H(x, z - 2));
      if (slope > 3.2 || R() < 0.12) continue;
      houses.push({ x, z });
    }
  }
  for (const hs of houses) {
    const base = Math.max(H(hs.x - 2, hs.z - 2), H(hs.x + 2, hs.z + 2), H(hs.x + 2, hs.z - 2), H(hs.x - 2, hs.z + 2)) + 0.25;
    const w = 3.6 + R() * 1.6, d = 4.2 + R() * 2.2, hh = 2.8 + R() * 0.8;
    const ry = (R() - 0.5) * 0.25;
    const wall = WALLS[Math.floor(R() * WALLS.length)];
    const roof = ROOFS[Math.floor(R() * ROOFS.length)];
    const grp: THREE.BufferGeometry[] = [];
    const wLit: THREE.BufferGeometry[] = [];
    const wDark: THREE.BufferGeometry[] = [];
    grp.push(box(w + 0.4, 2.0, d + 0.4, '#9c9282', { y: base - 0.85 }, 0.08));
    grp.push(box(w, hh, d, wall, { y: base + hh / 2 + 0.15 }, 0.04));
    let top = base + hh + 0.15;
    const flat = R() < 0.3;
    if (flat) {
      grp.push(box(w + 0.2, 0.25, d + 0.2, '#6d6a64', { y: top + 0.1 }));
      grp.push(box(w * 0.5, 0.5, d * 0.4, '#5d8f45', { x: -w * 0.15, y: top + 0.45, z: d * 0.15 }, 0.15));
    } else {
      const r = (w + 0.7) / Math.sqrt(3);
      grp.push(cyl(r, r, d + 0.6, 3, roof, { y: top + 0.5 * r, rx: -Math.PI / 2 }, 0.05));
      if (R() < 0.5) grp.push(box(0.5, 1.4, 0.5, '#8b6e5a', { x: w * 0.2, y: top + 1.0, z: -d * 0.25 }));
    }
    // Tür und Fenster zur Hafenseite (+x)
    grp.push(box(0.08, 1.7, 0.95, '#4a3424', { x: w / 2 + 0.03, y: base + 1.0, z: 0 }));
    for (const wz of [-d * 0.3, d * 0.3]) {
      (R() < 0.75 ? wLit : wDark).push(box(0.08, 0.75, 0.8, '#fff', { x: w / 2 + 0.03, y: base + 1.85, z: wz }, 0));
    }
    for (const sgn of [-1, 1]) {
      (R() < 0.6 ? wLit : wDark).push(box(0.7, 0.7, 0.08, '#fff', { x: 0, y: base + 1.85, z: sgn * (d / 2 + 0.03) }, 0));
    }
    if (R() < 0.55) {
      // Markise
      grp.push(box(1.4, 0.08, 1.8, R() < 0.5 ? '#e0704f' : '#2f8f8f', { x: w / 2 + 0.6, y: base + 2.2, z: 0, rz: -0.35 }));
    }
    bulbs.push(new THREE.Vector3(hs.x + Math.cos(ry) * (w / 2 + 0.25), base + 2.35, hs.z - Math.sin(ry) * (w / 2 + 0.25) + 0.7));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(hs.x, 0, hs.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(1, 1, 1));
    for (const g of grp) parts.push(g.applyMatrix4(m));
    for (const g of wLit) winLit.push(g.applyMatrix4(m));
    for (const g of wDark) winDark.push(g.applyMatrix4(m));
  }
  zones.push({ x0: -130, x1: shoreX(24), z0: -10, z1: 60 });

  // --- Werft mit Schiff im Bau ---
  {
    const wx = HARBOR.x - 16, wz = HARBOR.z - 31;
    const base = Math.max(H(wx, wz), 0.8) + 0.2;
    parts.push(box(15, 2.4, 11, '#9c9282', { x: wx, y: base - 1.1, z: wz }, 0.05));
    parts.push(box(14, 6, 10, '#a8502f', { x: wx, y: base + 3.1, z: wz - 0.4 }, 0.05));
    parts.push(cyl(5.4, 5.4, 10.6, 12, '#4f7f7a', { x: wx, y: base + 6.1, z: wz - 0.4, rx: Math.PI / 2, s: [1.32, 1, 0.55] }, 0.04));
    parts.push(box(8, 5, 0.2, '#2a1e16', { x: wx, y: base + 2.6, z: wz + 4.65 }));
    // Helling ins Wasser
    const slip0 = new THREE.Vector3(wx, base + 0.3, wz + 5);
    const slip1 = new THREE.Vector3(wx, -1.6, wz + 19);
    parts.push(beam(slip0.clone().setX(wx - 1.4), slip1.clone().setX(wx - 1.4), 0.25, woodDark));
    parts.push(beam(slip0.clone().setX(wx + 1.4), slip1.clone().setX(wx + 1.4), 0.25, woodDark));
    for (let k = 0; k < 7; k++) {
      const p = new THREE.Vector3().lerpVectors(slip0, slip1, 0.15 + k * 0.1);
      const rib = paint(new THREE.TorusGeometry(1.7 - Math.abs(k - 3) * 0.12, 0.09, 4, 12, Math.PI), '#b98a58', 0.05);
      rib.rotateZ(Math.PI);
      rib.translate(p.x, p.y + 2.2, p.z);
      parts.push(rib);
    }
    parts.push(beam(new THREE.Vector3().lerpVectors(slip0, slip1, 0.12).setY(base + 0.8), new THREE.Vector3().lerpVectors(slip0, slip1, 0.8).setY(-0.6), 0.16, '#b98a58'));
    zones.push({ x0: wx - 9, x1: wx + 9, z0: wz - 8, z1: wz + 8 });
    bulbs.push(new THREE.Vector3(wx - 4.5, base + 5.2, wz + 4.8), new THREE.Vector3(wx + 4.5, base + 5.2, wz + 4.8));
  }

  // --- Hafenkran ---
  {
    const cx = shoreX(walkZ0) + 1.0, cz = walkZ0 - 6;
    const base = Math.max(H(cx, cz), DECK);
    const col = '#d0622f';
    const top = base + 13;
    const legs = [[-1.3, -1.3], [1.3, -1.3], [1.3, 1.3], [-1.3, 1.3]];
    for (const [lx, lz] of legs) parts.push(beam(new THREE.Vector3(cx + lx, base - 2, cz + lz), new THREE.Vector3(cx + lx * 0.7, top, cz + lz * 0.7), 0.14, col));
    for (let y = base; y < top - 1; y += 2.2) {
      for (let i = 0; i < 4; i++) {
        const [ax, az] = legs[i], [bx, bz] = legs[(i + 1) % 4];
        const s0 = 1 - ((y - base) / (top - base)) * 0.3, s1 = 1 - ((y + 2.2 - base) / (top - base)) * 0.3;
        parts.push(beam(new THREE.Vector3(cx + ax * s0, y, cz + az * s0), new THREE.Vector3(cx + bx * s1, y + 2.2, cz + bz * s1), 0.06, col));
      }
    }
    parts.push(box(2.6, 2.0, 2.6, '#e8dcc4', { x: cx, y: top + 1.0, z: cz }, 0.03));
    parts.push(box(2.9, 0.2, 2.9, col, { x: cx, y: top + 2.1, z: cz }));
    const tip = new THREE.Vector3(cx + 15, top + 6, cz + 6);
    parts.push(beam(new THREE.Vector3(cx + 1, top + 1.2, cz), tip, 0.22, col));
    parts.push(beam(new THREE.Vector3(cx - 1, top + 2, cz), new THREE.Vector3(cx - 5, top + 1.5, cz - 2), 0.22, col));
    parts.push(box(1.6, 1.4, 1.6, '#555b60', { x: cx - 5, y: top + 0.8, z: cz - 2 }));
    const cable = new THREE.BufferGeometry();
    cable.setAttribute('position', new THREE.Float32BufferAttribute([tip.x, tip.y, tip.z, tip.x, DECK + 3, tip.z], 3));
    group.add(new THREE.LineSegments(cable, new THREE.LineBasicMaterial({ color: '#222' })));
    parts.push(box(1.2, 0.9, 1.2, '#e3b13c', { x: tip.x, y: DECK + 2.6, z: tip.z }));
    bulbs.push(new THREE.Vector3(cx, top + 2.5, cz));
  }

  // --- Labor mit Glaskuppel auf dem Hügel ---
  let domeMat: THREE.MeshStandardMaterial;
  {
    let best = { x: -110, z: 44, h: -99 };
    for (let k = 0; k < 40; k++) {
      const x = -118 + R() * 18, z = 36 + R() * 22, h = H(x, z);
      const slope = Math.abs(H(x + 3, z) - H(x - 3, z)) + Math.abs(H(x, z + 3) - H(x, z - 3));
      if (h > best.h && slope < 3 && h < 14) best = { x, z, h };
    }
    const lx = best.x, lz = best.z, base = Math.max(best.h, 1) + 0.2;
    parts.push(box(9, 2.6, 7, '#9c9282', { x: lx, y: base - 1.0, z: lz }, 0.05));
    parts.push(box(8, 3.2, 6, '#ece0c4', { x: lx, y: base + 1.9, z: lz }, 0.03));
    parts.push(box(8.4, 0.3, 6.4, '#556870', { x: lx, y: base + 3.6, z: lz }));
    parts.push(cyl(0.3, 0.35, 4.5, 8, '#c57b45', { x: lx - 3, y: base + 5.5, z: lz - 2 }));
    parts.push(cyl(0.22, 0.22, 3.0, 8, '#c57b45', { x: lx + 3.2, y: base + 5, z: lz - 1.8 }));
    parts.push(beam(new THREE.Vector3(lx - 3, base + 6.5, lz - 2), new THREE.Vector3(lx + 3.2, base + 6.2, lz - 1.8), 0.12, '#c57b45'));
    for (const sgn of [-1, 1]) winLit.push(box(0.08, 1.0, 1.4, '#fff', { x: lx + 4.03, y: base + 1.8, z: lz + sgn * 1.6 }, 0));
    domeMat = new THREE.MeshStandardMaterial({ color: '#8fd6d0', emissive: '#3ff0d8', emissiveIntensity: 0, roughness: 0.12, metalness: 0.3, flatShading: true });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.6, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
    dome.position.set(lx + 0.5, base + 3.75, lz + 0.5);
    dome.castShadow = true;
    group.add(dome);
    const ribs: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) {
      const tor = paint(new THREE.TorusGeometry(2.63, 0.06, 4, 16, Math.PI), '#c9a25a', 0);
      tor.rotateY((i / 6) * Math.PI);
      tor.translate(lx + 0.5, base + 3.75, lz + 0.5);
      ribs.push(tor);
    }
    parts.push(...ribs);
    zones.push({ x0: lx - 7, x1: lx + 7, z0: lz - 6, z1: lz + 6 });
  }

  // --- Boote am Steg ---
  const boats: { g: THREE.Group; x: number; z: number; ph: number; heading: number }[] = [];
  const boatColors = ['#e0704f', '#2f8f8f', '#e3b13c', '#7fb2c9'];
  piers.forEach((pz, i) => {
    for (const side of [-1, 1]) {
      if (R() < 0.3) continue;
      const x = shoreX(pz) + 10 + R() * 8, z = pz + side * 3.6;
      if (H(x, z) > -1.8) continue;
      const b = smallBoat(boatColors[(i * 2 + (side > 0 ? 1 : 0)) % 4], 20 + i * 3 + side, R() < 0.7);
      const heading = Math.PI / 2 + (R() - 0.5) * 0.1;
      b.position.set(x, 0, z);
      b.rotation.y = heading;
      group.add(b);
      boats.push({ g: b, x, z, ph: R() * 10, heading });
    }
  });

  // --- Fahrwassertonnen an der Einfahrt ---
  const buoys: { g: THREE.Group; x: number; z: number; red: boolean }[] = [];
  for (const [bx, bz, red] of [[HARBOR.x + 26, HARBOR.z + 13, true], [HARBOR.x + 26, HARBOR.z - 13, false]] as [number, number, boolean][]) {
    const g = new THREE.Group();
    const c = red ? '#d23a2e' : '#2f9a55';
    const geo = merge([
      cyl(0.7, 0.8, 1.4, 10, c, { y: 0.2 }),
      cyl(0.82, 0.82, 0.2, 10, '#f2ede4', { y: 0.5 }),
      red ? cyl(0.5, 0.5, 1.1, 8, c, { y: 1.4 }) : place2(new THREE.ConeGeometry(0.6, 1.3, 8), c, 1.5),
      cyl(0.05, 0.05, 0.6, 6, '#2b2e33', { y: 2.2 }),
    ]);
    const mesh = new THREE.Mesh(geo, flatMat());
    mesh.castShadow = true;
    g.add(mesh);
    g.position.set(bx, 0, bz);
    group.add(g);
    buoys.push({ g, x: bx, z: bz, red });
    obstacles.push({ x: bx, z: bz, r: 0.9 });
  }
  const buoyLightMat = [new THREE.MeshBasicMaterial({ color: '#ff4a3a' }), new THREE.MeshBasicMaterial({ color: '#4aff7a' })];
  buoys.forEach((b, i) => {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), buoyLightMat[b.red ? 0 : 1]);
    s.position.y = 2.6;
    b.g.add(s);
  });

  // --- Zusammenführen ---
  const town = new THREE.Mesh(merge(parts), flatMat());
  town.castShadow = true;
  town.receiveShadow = true;
  group.add(town);
  const litMat = new THREE.MeshStandardMaterial({ color: '#3b2c1e', emissive: '#ffb04a', emissiveIntensity: 0, roughness: 0.3 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#2a3440', roughness: 0.25, metalness: 0.2 });
  if (winLit.length) group.add(new THREE.Mesh(merge(winLit), litMat));
  if (winDark.length) group.add(new THREE.Mesh(merge(winDark), darkMat));

  const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffd9a0' });
  const bulbMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 8, 6), bulbMat, bulbs.length);
  const m = new THREE.Matrix4();
  bulbs.forEach((b, i) => { m.makeTranslation(b.x, b.y, b.z); bulbMesh.setMatrixAt(i, m); });
  group.add(bulbMesh);

  // Warmes Licht in der Nacht
  LIGHTS.add(shoreX(14) + 3, DECK + 5, 14, '#ff9e48', 5, 34);
  LIGHTS.add(shoreX(34) + 3, DECK + 5, 34, '#ff9e48', 5, 34);
  // Laternen der Stege: jede dritte, damit Platz für andere Lichter bleibt
  bulbs.forEach((b, i) => { if (i % 3 === 0) LIGHTS.add(b.x, b.y + 0.4, b.z, '#ffa550', 1.8, 15); });
  buoys.forEach((b) => LIGHTS.add(b.x, 3, b.z, b.red ? '#ff4030' : '#40ff70', 1.8, 14));

  const exclude = (x: number, z: number) => zones.some((zn) => x > zn.x0 && x < zn.x1 && z > zn.z0 && z < zn.z1);

  const update = (t: number, lamps: number) => {
    const k = 0.6 + lamps * 3.2;
    bulbMat.color.setRGB(1.0 * k, 0.6 * k, 0.26 * k);
    litMat.emissiveIntensity = lamps * 2.2;
    domeMat.emissiveIntensity = 0.05 + lamps * 0.9;
    for (const b of boats) {
      const damp = depthDamp(-H(b.x, b.z));
      b.g.position.y = waveHeight(b.x, b.z, t, damp) - 0.05;
      b.g.rotation.z = Math.sin(t * 1.3 + b.ph) * 0.04;
      b.g.rotation.x = Math.sin(t * 0.9 + b.ph * 2) * 0.025;
    }
    buoys.forEach((b, i) => {
      b.g.position.y = waveHeight(b.x, b.z, t, 1) - 0.1;
      b.g.rotation.z = Math.sin(t * 1.7 + i) * 0.12;
      b.g.rotation.x = Math.cos(t * 1.3 + i * 2) * 0.1;
      const on = Math.sin(t * 2.2 + i * 1.7) > 0.55 ? 1 : 0.15;
      buoyLightMat[b.red ? 0 : 1].color.setRGB(b.red ? 1 : 0.3, b.red ? 0.3 : 1, 0.25).multiplyScalar(0.6 + on * lamps * 6);
    });
  };

  return { group, obstacles, exclude, update };
}

function place2(geo: THREE.BufferGeometry, color: string, y: number) {
  const g = paint(geo, color, 0.05);
  g.translate(0, y, 0);
  return g;
}

export { ico };
