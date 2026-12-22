// Sehenswertes der neuen Seegebiete: Ankerplatz-Bojen, leuchtende Korallen, Wracks, Rost-Türme, Vulkanschlote, Schwefelkristalle.
import * as THREE from 'three';
import { Heightmap } from './heightmap';
import { ZoneDef } from './zones';
import { box, cyl, merge, paint, place } from '../gfx/geo';
import { flatMat, addWorldFX } from '../gfx/materials';
import { hullGeometry, hullTexture } from './hull';
import { Particles } from '../gfx/particles';
import { LIGHTS } from '../gfx/lights';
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
  const crys = zn.palette.crystal ?? ['#f2d22a', '#e8ff6a'];
  const ice: THREE.BufferGeometry[] = [];
  let vortex: THREE.Mesh | null = null;

  // Bojenkreis mit Laternen um einen sicheren Liegeplatz
  const buoys = (cx: number, cz: number, r: number, n: number) => {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (hm.heightAt(x, z) > -1) continue;
      const red = k % 2 === 0;
      solid.push(cyl(0.7, 0.9, 1.4, 10, red ? '#c94a32' : '#f2ede2', { x, y: 0.2, z }, 0.05));
      solid.push(cyl(0.12, 0.12, 2.4, 6, '#3a3a3a', { x, y: 1.6, z }));
      solid.push(place(paint(new THREE.ConeGeometry(0.4, 0.7, 6), red ? '#c94a32' : '#f2ede2', 0), { x, y: 3.0, z }));
      lamps.push(place(new THREE.SphereGeometry(0.22, 8, 6), { x, y: 3.5, z }));
      LIGHTS.add(x, 3.6, z, '#ffb060', 1.7, 14);
    }
  };
  // Ankerplatz: Bojenkreis um den sicheren Bereich
  if (zn.anchorage) {
    buoys(zn.safe.x, zn.safe.z, zn.safe.r, 10);
    // kleiner Steg mit Laterne in der Mitte
    const cx = zn.safe.x, cz = zn.safe.z;
    solid.push(box(7, 0.4, 3, '#7a5a3a', { x: cx, y: 0.35, z: cz }, 0.08));
    for (const dx of [-3, 3]) for (const dz of [-1.2, 1.2]) solid.push(cyl(0.18, 0.18, 2.4, 6, '#4a3220', { x: cx + dx, y: -0.4, z: cz + dz }));
    solid.push(cyl(0.1, 0.1, 3, 6, '#2b2e33', { x: cx + 2.6, y: 2, z: cz }));
    lamps.push(place(new THREE.SphereGeometry(0.35, 10, 8), { x: cx + 2.6, y: 3.6, z: cz }));
    LIGHTS.add(cx + 2.6, 4.2, cz, '#ffb060', 3.4, 22);
    obstacles.push({ x: cx, z: cz, r: 4, foam: 0.45 });
  }
  // Aussenposten: Schwimmponton mit Hütte, Kran und Leuchtmast – Werft, Labor und Kneipe im Kleinen
  for (const o of zn.outposts) {
    buoys(o.x, o.z, o.r, 9);
    const cx = o.x, cz = o.z;
    solid.push(box(10, 0.6, 7, '#6a5038', { x: cx, y: 0.3, z: cz }, 0.1));
    for (const dx of [-4.4, 4.4]) for (const dz of [-3, 3]) solid.push(cyl(0.5, 0.6, 1.6, 8, '#3a3f46', { x: cx + dx, y: -0.2, z: cz + dz }));
    // Hütte mit Dach
    solid.push(box(4, 2.6, 3.2, '#a8743e', { x: cx - 2, y: 1.9, z: cz - 0.8 }, 0.08));
    solid.push(place(paint(new THREE.ConeGeometry(3.1, 1.6, 4), '#7a3a2a', 0.05), { x: cx - 2, y: 4.0, z: cz - 0.8, ry: Math.PI / 4 }));
    glow.push(box(0.8, 0.7, 0.1, '#ffd07a', { x: cx - 2, y: 2.1, z: cz + 0.82 }));
    // Leuchtmast mit Laterne und Wimpel
    solid.push(cyl(0.14, 0.18, 8, 6, '#2b2e33', { x: cx + 3.4, y: 4.3, z: cz + 2.2 }));
    lamps.push(place(new THREE.SphereGeometry(0.5, 10, 8), { x: cx + 3.4, y: 8.6, z: cz + 2.2 }));
    LIGHTS.add(cx + 3.4, 7.5, cz + 2.2, '#ffb868', 6, 36);
    LIGHTS.add(cx - 2, 2.4, cz + 2.4, '#ff9a40', 2.2, 14);
    solid.push(place(paint(new THREE.ConeGeometry(0.6, 2.2, 3), '#2aa86a', 0), { x: cx + 4.4, y: 7.4, z: cz + 2.2, rz: Math.PI / 2 }));
    // kleiner Ladekran
    solid.push(box(0.4, 5, 0.4, '#c9a23a', { x: cx + 3.6, y: 2.8, z: cz - 2.4 }));
    solid.push(box(4, 0.35, 0.35, '#c9a23a', { x: cx + 2.2, y: 5.2, z: cz - 2.4, rz: -0.15 }));
    // Kisten
    solid.push(box(1.2, 1, 1.2, '#8a6a3a', { x: cx + 1, y: 1.1, z: cz + 2.2 }, 0.1), box(1, 0.9, 1, '#7a5a30', { x: cx + 1.2, y: 2.0, z: cz + 2.1, ry: 0.4 }, 0.1));
    obstacles.push({ x: cx, z: cz, r: 6, foam: 0.6 });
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
      LIGHTS.add(m.x + 2 * s, 2.5, m.z, '#4af0ff', 3.4 * s, 24 * s, 0.75);
      LIGHTS.add(m.x - 2.5 * s, 2, m.z + 2 * s, '#ff6ad0', 2.6 * s, 20 * s, 0.75);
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
      LIGHTS.add(m.x, top + 3, m.z, '#ff7a20', 9 * s, 46 * s, 0.5);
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
      LIGHTS.add(fl.x + 0.7 * s, 5.6 + 12 * s, fl.z, '#ff8a30', 8 * s, 44 * s, 0.55);

    } else if (m.kind === 'crystal') {
      // gelbe Schwefelkristalle, die aus dem Wasser ragen
      for (let k = 0; k < 7; k++) {
        const a = R() * Math.PI * 2, r = R() * 4 * s, x = m.x + Math.cos(a) * r, z = m.z + Math.sin(a) * r, h = (2 + R() * 4) * s;
        glow.push(place(paint(new THREE.CylinderGeometry(0.01, 0.5 * s, h, 6), k % 3 ? crys[0] : crys[1], 0.1), { x, y: h / 2 - 0.8, z, rx: (R() - 0.5) * 0.6, rz: (R() - 0.5) * 0.6 }));
      }
      LIGHTS.add(m.x, 3, m.z, crys[0], 3.6 * s, 26 * s, 0.7);
      obstacles.push({ x: m.x, z: m.z, r: 4 * s });
    } else if (m.kind === 'ice') {
      // Packeis: flache Schollen rundherum, in der Mitte ein Eisberg
      const n = 10 + Math.floor(R() * 6);
      for (let k = 0; k < n; k++) {
        const a = R() * Math.PI * 2, r = (6 + R() * 22) * s, x = m.x + Math.cos(a) * r, z = m.z + Math.sin(a) * r;
        if (hm.heightAt(x, z) > -1.5) continue;
        const w = 1.6 + R() * 3.4;
        ice.push(place(paint(new THREE.CylinderGeometry(w, w * 1.08, 0.7, 5 + Math.floor(R() * 4)), R() < 0.5 ? '#f4fbff' : '#dcefff', 0.06, k + 3), { x, y: 0.05, z, ry: R() * 6, s: [1, 1, 0.6 + R() * 0.8] }));
      }
      const h = (7 + R() * 7) * s;
      ice.push(place(paint(new THREE.IcosahedronGeometry(5 * s, 0), '#eef8ff', 0.12, 7), { x: m.x, y: h * 0.25, z: m.z, s: [1.1, h / (5 * s) * 0.6, 0.9], ry: R() * 6 }));
      ice.push(place(paint(new THREE.IcosahedronGeometry(3.2 * s, 0), '#cfe8ff', 0.12, 9), { x: m.x + 2.5 * s, y: h * 0.55, z: m.z - 1 * s, s: [0.9, h / (3.2 * s) * 0.45, 1], ry: R() * 6 }));
      ice.push(place(paint(new THREE.IcosahedronGeometry(6.5 * s, 0), '#9fd4ee', 0.08, 11), { x: m.x, y: -2.2, z: m.z, s: [1, 0.35, 1] }));
      obstacles.push({ x: m.x, z: m.z, r: 6 * s });
    } else if (m.kind === 'vortex') {
      // der Mahlstrom: riesiger Strudel aus Gischt, dreht sich langsam
      const tex = vortexTexture();
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.7 });
      vortex = new THREE.Mesh(new THREE.CircleGeometry(80 * s, 48), mat);
      vortex.rotation.x = -Math.PI / 2;
      vortex.position.set(m.x, 1.1, m.z);
      vortex.renderOrder = 3;
      group.add(vortex);
    }
  }

  if (ice.length) { const mesh = new THREE.Mesh(merge(ice), flatMat({ roughness: 0.35 })); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); }
  if (solid.length) { const mesh = new THREE.Mesh(merge(solid), flatMat()); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); }
  const glowMat = flatMat({ emissive: '#ffffff', emissiveIntensity: 0.55 });
  if (glow.length) { const mesh = new THREE.Mesh(merge(glow), glowMat); mesh.castShadow = true; group.add(mesh); }
  const lampMat = new THREE.MeshBasicMaterial({ color: '#ffcf7a' });
  if (lamps.length) group.add(new THREE.Mesh(merge(lamps.map((g) => paint(g, '#ffffff', 0))), lampMat));

  let steamT = 0;
  const update = (t: number, lampsK: number, fx0 = 0, fz0 = 0) => {
    lampMat.color.setRGB(1, 0.78, 0.45).multiplyScalar(0.6 + lampsK * 4);
    if (vortex) vortex.rotation.z = -t * 0.12;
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

/** Gischt-Spirale des Mahlstroms: weiche, ausfransende Schaumbänder, innen dunkler Sog */
function vortexTexture() {
  const S = 512, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const c = cv.getContext('2d')!;
  const g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(0,4,8,0.9)'); g.addColorStop(0.1, 'rgba(6,14,22,0.6)'); g.addColorStop(0.35, 'rgba(20,36,48,0.18)'); g.addColorStop(1, 'rgba(20,36,48,0)');
  c.fillStyle = g; c.fillRect(0, 0, S, S);
  c.lineCap = 'round';
  c.filter = 'blur(3px)';
  const ARMS = 11;
  for (let arm = 0; arm < ARMS; arm++) {
    const off = arm * (Math.PI * 2 / ARMS) + (arm % 3) * 0.2;
    let px = 0, py = 0;
    for (let k = 0; k <= 120; k++) {
      const f = k / 120, r = 14 + f * (S / 2 - 30), a = off + f * 4.6;
      const x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r;
      if (k) {
        // Bänder werden nach aussen dünner und blasser
        c.strokeStyle = `rgba(226,240,248,${(0.5 * Math.sin(Math.PI * Math.min(1, f * 1.4)) * (0.6 + (arm % 2) * 0.4)).toFixed(3)})`;
        c.lineWidth = 2 + (1 - f) * 7;
        c.beginPath(); c.moveTo(px, py); c.lineTo(x, y); c.stroke();
      }
      px = x; py = y;
    }
  }
  c.filter = 'none';
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
