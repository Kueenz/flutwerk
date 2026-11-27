// Glimmer: leuchtende Dinger, die auf dem Wasser treiben und eingesammelt werden.
import * as THREE from 'three';
import { Heightmap } from './heightmap';
import { waveHeight } from '../gfx/waves';
import { Particles, Billboards } from '../gfx/particles';
import { rng } from '../noise';

interface G { x: number; z: number; kind: 0 | 1; alive: boolean; respawn: number; ph: number }

export class Glimmer {
  readonly group = new THREE.Group();
  private items: G[] = [];
  private meshes: THREE.InstancedMesh[] = [];
  private glow: Billboards;
  private R = rng(123);
  count = 0;
  onCollect?: (kind: number, x: number, z: number) => void;

  constructor(private hm: Heightmap, private cx: number, private cz: number, n = 34) {
    const geo = new THREE.OctahedronGeometry(0.55, 0);
    geo.scale(1, 1.5, 1);
    const mats = [
      new THREE.MeshStandardMaterial({ color: '#ffd77a', emissive: '#ffae2e', emissiveIntensity: 1.3, roughness: 0.25, metalness: 0.4, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: '#9ff7ff', emissive: '#30e8ff', emissiveIntensity: 1.4, roughness: 0.2, metalness: 0.3, flatShading: true }),
    ];
    for (let k = 0; k < 2; k++) {
      const im = new THREE.InstancedMesh(geo, mats[k], n);
      im.frustumCulled = false;
      this.meshes.push(im);
      this.group.add(im);
    }
    for (let i = 0; i < n; i++) {
      const g: G = { x: 0, z: 0, kind: this.R() < 0.25 ? 1 : 0, alive: true, respawn: 0, ph: this.R() * 10 };
      this.spawn(g, true);
      this.items.push(g);
    }
    this.glow = new Billboards(n, true, 2.6);
    this.glow.mesh.renderOrder = 25;
    this.group.add(this.glow.mesh);
  }

  setScale(_px: number, _fov: number) { /* Billboards nutzen Welteinheiten */ }

  private spawn(g: G, initial = false, avoidX = 0, avoidZ = 0) {
    for (let k = 0; k < 60; k++) {
      const a = this.R() * Math.PI * 2, r = 12 + Math.sqrt(this.R()) * 150;
      const x = this.cx + Math.cos(a) * r, z = this.cz + Math.sin(a) * r;
      if (this.hm.heightAt(x, z) > -1.5) continue;
      if (!initial && Math.hypot(x - avoidX, z - avoidZ) < 40) continue;
      g.x = x; g.z = z; g.alive = true;
      return;
    }
  }

  update(dt: number, t: number, shipX: number, shipZ: number, night: number, sparks: Particles) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const counts = [0, 0];
    this.items.forEach((g, i) => {
      if (!g.alive) {
        g.respawn -= dt;
        if (g.respawn <= 0) this.spawn(g, false, shipX, shipZ);
      }
      const y = waveHeight(g.x, g.z, t) + 0.75 + Math.sin(t * 2 + g.ph) * 0.18;
      if (g.alive && Math.hypot(g.x - shipX, g.z - shipZ) < 5) {
        g.alive = false;
        g.respawn = 6 + this.R() * 6;
        this.count += g.kind === 1 ? 3 : 1;
        for (let k = 0; k < 26; k++) {
          const a = this.R() * Math.PI * 2, sp = 2 + this.R() * 5;
          const c = g.kind ? [0.4, 1, 1.1] : [1.2, 0.85, 0.35];
          sparks.emit({ x: g.x, y, z: g.z, vx: Math.cos(a) * sp, vy: 3 + this.R() * 5, vz: Math.sin(a) * sp, grav: 7, drag: 1.5,
            max: 0.9 + this.R() * 0.6, s0: 0.9, s1: 0.2, r: c[0] * 3, g: c[1] * 3, b: c[2] * 3, a: 1, fadeIn: 0.02 });
        }
        this.onCollect?.(g.kind, g.x, g.z);
      }
      // Funkeln
      if (g.alive && this.R() < dt * 2.2) {
        const c = g.kind ? [0.5, 1.4, 1.6] : [1.6, 1.2, 0.5];
        sparks.emit({ x: g.x + (this.R() - 0.5) * 1.4, y: y + (this.R() - 0.2) * 1.2, z: g.z + (this.R() - 0.5) * 1.4, vy: 0.6,
          max: 0.7, s0: 0.5, s1: 0.05, r: c[0] * 2, g: c[1] * 2, b: c[2] * 2, a: 1, fadeIn: 0.15 });
      }
      const im = this.meshes[g.kind];
      const idx = counts[g.kind]++;
      if (g.alive) {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t * 1.6 + g.ph);
        m.compose(p.set(g.x, y, g.z), q, s.setScalar(1));
      } else m.compose(p.set(0, -50, 0), q.identity(), s.setScalar(0));
      im.setMatrixAt(idx, m);
      const gl = g.alive ? (g.kind ? 0.55 + night * 1.3 : 0.45 + night * 0.9) : 0;
      if (g.kind) this.glow.set(i, g.x, y, g.z, 0.3, 0.9, 1.0, gl, 4.2);
      else this.glow.set(i, g.x, y, g.z, 1.0, 0.7, 0.3, gl, 3.6);
    });
    for (let k = 0; k < 2; k++) {
      this.meshes[k].count = counts[k];
      this.meshes[k].instanceMatrix.needsUpdate = true;
    }
    this.glow.commit(this.items.length);
  }
}
