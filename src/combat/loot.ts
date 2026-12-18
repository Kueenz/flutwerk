// Beute: treibende Kisten mit Gold, Brandkugeln und Glimmer. Wird wie Glimmer eingesammelt.
import * as THREE from 'three';
import type { ResKey } from '../game/progress';
import { merge, box, cyl } from '../gfx/geo';
import { flatMat } from '../gfx/materials';
import { waveHeight } from '../gfx/waves';
import { Particles, Billboards } from '../gfx/particles';
import { GRAB_R } from '../shared/pvp';
import { magnetPull } from '../world/magnet';

export interface LootContent { gold: number; fire: number; glimmer: number; res?: Partial<Record<ResKey, number>>; trophy?: string; trophyN?: number; tier?: 'elite' | 'ghost' | 'boss' | 'wreck' | 'gold' }
/** netId: geteilte Kiste vom Server (Wrackgut, Schatztruhe) – wird nicht eingesaugt, der Server entscheidet, wer sie bekommt */
interface Drop { x: number; z: number; vx: number; vz: number; content: LootContent; big: boolean; life: number; pull: number; mesh: THREE.Mesh; ph: number; beam?: THREE.Mesh; netId?: number; touchT?: number }
const BEAM: Record<string, string> = { ghost: '#6fffe0', boss: '#ff7a4a', elite: '#ffd24a', wreck: '#ff4a3a', gold: '#ffc23a' };

export class Loot {
  /** Anziehungsradius der Magnetspule (wird jedes Bild gesetzt); Wrackgut vom Server bleibt beim festen Greifradius */
  magnet = 14;
  readonly group = new THREE.Group();
  private drops: Drop[] = [];
  private crateGeo: THREE.BufferGeometry;
  private chestGeo: THREE.BufferGeometry;
  private mat = flatMat({ emissive: '#ffb347', emissiveIntensity: 0.12 });
  private glow = new Billboards(24, true, 2.2);
  onPickup?: (c: LootContent, x: number, y: number, z: number) => void;
  /** Schiff ist nahe an einer geteilten Kiste (wird wiederholt gemeldet, bis der Server antwortet) */
  onNetTouch?: (id: number) => void;
  // Lichtsäule über wertvoller Beute (Elite, Geist, Boss)
  private beamGeo = new THREE.CylinderGeometry(1.1, 1.8, 26, 16, 1, true).translate(0, 13, 0);
  private beamMat(color: string) {
    return new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uT: { value: 0 } },
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform float uT; varying vec2 vUv;
        void main(){
          float a = pow(1.0 - vUv.y, 1.6) * (0.55 + 0.45 * sin(vUv.y * 18.0 - uT * 4.0)) * (0.6 + 0.4 * sin(vUv.x * 6.2832 * 3.0 + uT));
          gl_FragColor = vec4(uColor * 2.4, clamp(a, 0.0, 1.0) * 0.9);
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
  }

  constructor() {
    this.crateGeo = merge([
      box(1.1, 0.9, 1.1, '#a8804c', {}, 0.08),
      box(1.16, 0.14, 1.16, '#6b4a2e', { y: 0.2 }, 0),
      box(1.16, 0.14, 1.16, '#6b4a2e', { y: -0.2 }, 0),
      box(0.16, 0.16, 0.16, '#d8b45e', { x: 0.58, y: 0.2, z: 0.58 }, 0),
    ]);
    this.chestGeo = merge([
      box(1.7, 0.9, 1.1, '#5a3a24', {}, 0.06),
      cyl(0.55, 0.55, 1.7, 10, '#6b4a2e', { y: 0.45, rz: Math.PI / 2, s: [1, 1, 1] }, 0.05),
      box(1.74, 0.12, 1.14, '#d8b45e', { y: 0.05 }, 0),
      box(0.12, 1.3, 1.14, '#d8b45e', { x: -0.55, y: 0.3 }, 0),
      box(0.12, 1.3, 1.14, '#d8b45e', { x: 0.55, y: 0.3 }, 0),
      box(0.3, 0.35, 0.1, '#e8c878', { y: 0.25, z: 0.58 }, 0),
    ]);
    this.glow.mesh.renderOrder = 25;
    this.group.add(this.glow.mesh);
  }

  spawn(x: number, z: number, content: LootContent, big: boolean) {
    const mesh = new THREE.Mesh(big ? this.chestGeo : this.crateGeo, this.mat);
    mesh.castShadow = true;
    this.group.add(mesh);
    const a = Math.random() * Math.PI * 2;
    let beam: THREE.Mesh | undefined;
    if (content.tier) {
      beam = new THREE.Mesh(this.beamGeo, this.beamMat(BEAM[content.tier] ?? '#ffd24a'));
      beam.renderOrder = 26;
      this.group.add(beam);
    }
    this.drops.push({ x, z, vx: Math.cos(a) * 2, vz: Math.sin(a) * 2, content, big, life: content.tier ? 180 : 90, pull: 0, mesh, ph: Math.random() * 6, beam });
    return this.drops[this.drops.length - 1];
  }

  /** Mehrspieler: geteilte Kiste (Wrackgut oder Schatztruhe der Goldgaleone) */
  spawnNet(id: number, x: number, z: number, kind: 'wreck' | 'chest') {
    if (this.drops.some((d) => d.netId === id)) return;
    const d = this.spawn(x, z, { gold: 0, fire: 0, glimmer: 0, tier: kind === 'chest' ? 'gold' : 'wreck' }, kind === 'chest');
    Object.assign(d, { vx: 0, vz: 0, life: 1e9, netId: id, touchT: 0 });
  }
  /** geteilte Kiste verschwindet (geborgen oder versunken) */
  removeNet(id: number, burst: boolean, sparks?: Particles) {
    const d = this.drops.find((x) => x.netId === id);
    if (!d) return null;
    if (burst && sparks) for (let k = 0; k < 30; k++) {
      const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 6;
      sparks.emit({ x: d.x, y: 0.8, z: d.z, vx: Math.cos(a) * sp, vy: 3 + Math.random() * 5, vz: Math.sin(a) * sp, grav: 8, drag: 1.4, max: 1, s0: 0.7, s1: 0.1, r: 3, g: 2.2, b: 0.8, a: 1, fadeIn: 0.02 });
    }
    d.life = 0; d.pull = 0;
    return { x: d.x, z: d.z };
  }
  /** geteilte Kisten (für die Seekarte) */
  netCrates() { return this.drops.filter((d) => d.netId !== undefined && d.life > 0).map((d) => ({ x: d.x, z: d.z, chest: d.big })); }
  clearNet() { for (const d of this.drops) if (d.netId !== undefined) d.life = 0; }

  update(dt: number, t: number, shipX: number, shipZ: number, shipAlive: boolean, sparks: Particles) {
    let gi = 0;
    this.drops = this.drops.filter((d) => {
      d.life -= dt;
      if (d.netId !== undefined) return this.updateNet(d, dt, t, shipX, shipZ, shipAlive, sparks, gi++);
      d.x += d.vx * dt; d.z += d.vz * dt;
      d.vx *= Math.exp(-dt * 1.2); d.vz *= Math.exp(-dt * 1.2);
      const dx = shipX - d.x, dz = shipZ - d.z, dist = Math.hypot(dx, dz);
      if (shipAlive && dist < this.magnet && dist > 0.01) {
        const k = Math.min(dist, magnetPull(dist, this.magnet, 14, 12) * dt);
        d.x += (dx / dist) * k; d.z += (dz / dist) * k;
      }
      let y = waveHeight(d.x, d.z, t) + 0.15;
      if (shipAlive && dist < 5) d.pull += dt / 0.3;
      if (d.pull > 0) y += d.pull * 2;
      d.mesh.position.set(d.x, y, d.z);
      d.mesh.rotation.set(Math.sin(t * 1.3 + d.ph) * 0.15, t * 0.4 + d.ph, Math.cos(t * 1.1 + d.ph) * 0.12);
      d.mesh.scale.setScalar(Math.max(0.05, 1 - d.pull * 0.8) * (d.big ? 1.15 : 1));
      if (d.beam) {
        d.beam.position.set(d.x, y - 0.2, d.z);
        (d.beam.material as THREE.ShaderMaterial).uniforms.uT.value = t;
        d.beam.scale.set(1, Math.max(0.01, 1 - d.pull), 1);
      }
      if (gi < 24) this.glow.set(gi++, d.x, y + 0.6, d.z, 1.0, 0.75, 0.3, 0.35 + 0.15 * Math.sin(t * 3 + d.ph), d.big ? 5 : 3.8);
      if (Math.random() < dt * 3) {
        sparks.emit({ x: d.x + (Math.random() - 0.5) * 1.6, y: y + 0.6 + Math.random(), z: d.z + (Math.random() - 0.5) * 1.6, vy: 0.8, max: 0.7, s0: 0.4, s1: 0.05, r: 2.2, g: 1.6, b: 0.6, a: 1, fadeIn: 0.1 });
      }
      if (d.pull >= 1 || d.life <= 0) {
        if (d.pull >= 1) {
          for (let k = 0; k < 24; k++) {
            const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 5;
            sparks.emit({ x: d.x, y, z: d.z, vx: Math.cos(a) * sp, vy: 3 + Math.random() * 4, vz: Math.sin(a) * sp, grav: 8, drag: 1.4, max: 0.9, s0: 0.6, s1: 0.1, r: 3, g: 2.2, b: 0.8, a: 1, fadeIn: 0.02 });
          }
          this.onPickup?.(d.content, d.x, y, d.z);
        }
        this.group.remove(d.mesh);
        if (d.beam) { this.group.remove(d.beam); (d.beam.material as THREE.Material).dispose(); }
        return false;
      }
      return true;
    });
    this.glow.commit(Math.min(gi, 24));
  }

  private updateNet(d: Drop, dt: number, t: number, shipX: number, shipZ: number, shipAlive: boolean, sparks: Particles, gi: number) {
    const y = waveHeight(d.x, d.z, t) + 0.15;
    if (d.life <= 0) {
      this.group.remove(d.mesh);
      if (d.beam) { this.group.remove(d.beam); (d.beam.material as THREE.Material).dispose(); }
      return false;
    }
    d.mesh.position.set(d.x, y, d.z);
    d.mesh.rotation.set(Math.sin(t * 1.3 + d.ph) * 0.15, t * 0.4 + d.ph, Math.cos(t * 1.1 + d.ph) * 0.12);
    d.mesh.scale.setScalar((d.big ? 1.5 : 1.25) * (1 + 0.06 * Math.sin(t * 4 + d.ph)));
    if (d.beam) { d.beam.position.set(d.x, y - 0.2, d.z); (d.beam.material as THREE.ShaderMaterial).uniforms.uT.value = t; }
    const gold = d.big;
    if (gi < 24) this.glow.set(gi, d.x, y + 0.6, d.z, gold ? 1.0 : 1.0, gold ? 0.8 : 0.4, gold ? 0.3 : 0.25, 0.45 + 0.2 * Math.sin(t * 3 + d.ph), gold ? 6 : 4.6);
    if (Math.random() < dt * 4) sparks.emit({ x: d.x + (Math.random() - 0.5) * 2, y: y + 0.6 + Math.random(), z: d.z + (Math.random() - 0.5) * 2, vy: 1, max: 0.8, s0: 0.5, s1: 0.05, r: 3, g: gold ? 2 : 1.1, b: 0.5, a: 1, fadeIn: 0.1 });
    // nahe genug: dem Server melden (wiederholt, falls das Paket verloren geht)
    if (shipAlive && Math.hypot(shipX - d.x, shipZ - d.z) < GRAB_R) {
      d.touchT = (d.touchT ?? 0) - dt;
      if (d.touchT <= 0) { d.touchT = 0.6; this.onNetTouch?.(d.netId!); }
    }
    return true;
  }

  get count() { return this.drops.length; }
}
