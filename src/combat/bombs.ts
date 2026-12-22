// Mörser: Bomben fliegen im hohen Bogen, glimmen an der Zündschnur und explodieren je nach Chemie anders.
import * as THREE from 'three';
import { LIGHTS } from '../gfx/lights';
import { Particles } from '../gfx/particles';
import type { BombKey } from '../game/progress';

interface Flight { kind: BombKey; x0: number; z0: number; x1: number; z1: number; t: number; dur: number; h: number; mesh: THREE.Mesh; onBoom: (x: number, z: number) => void }
interface Boom { kind: BombKey; x: number; z: number; r: number; t: number; ring: THREE.Mesh; smokeT: number }

const COLOR: Record<BombKey, string> = { splitter: '#ffb060', thermit: '#fff0b0', natrium: '#ffe060', phosphor: '#ffffff' };
const LEN: Record<BombKey, number> = { splitter: 0.8, thermit: 6, natrium: 1.2, phosphor: 6 };

export class Bombs {
  readonly group = new THREE.Group();
  private flights: Flight[] = [];
  private booms: Boom[] = [];
  private geo = new THREE.SphereGeometry(0.55, 12, 9);
  private mats: Record<BombKey, THREE.MeshStandardMaterial>;
  private ringGeo = new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2);

  constructor(private fx: { sparks: Particles; smoke: Particles; spray: Particles }) {
    const m = (c: string, e = '#000000', ei = 0) => new THREE.MeshStandardMaterial({ color: c, emissive: e, emissiveIntensity: ei, roughness: 0.5, metalness: 0.4 });
    this.mats = { splitter: m('#2b2e33'), thermit: m('#8a4a2a', '#ff5a1a', 0.5), natrium: m('#d8d4c8', '#ffd040', 0.25), phosphor: m('#f4f8e8', '#c8ffb0', 0.4) };
  }

  /** Bombe werfen; onBoom wird beim Aufschlag aufgerufen (Schaden rechnet der Aufrufer) */
  throw(kind: BombKey, x0: number, z0: number, x1: number, z1: number, onBoom: (x: number, z: number) => void, delay = 0) {
    const d = Math.hypot(x1 - x0, z1 - z0);
    const mesh = new THREE.Mesh(this.geo, this.mats[kind]);
    mesh.visible = false;
    this.group.add(mesh);
    this.flights.push({ kind, x0, z0, x1, z1, t: -delay, dur: Bombs.flightTime(d), h: 7 + d * 0.32, mesh, onBoom });
  }
  static flightTime(d: number) { return 0.9 + d / 42; }

  /** nur die Explosion zeigen (Bombe eines anderen Spielers) */
  boom(kind: BombKey, x: number, z: number, r: number) {
    const ring = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: COLOR[kind], transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
    ring.position.set(x, 0.4, z);
    ring.renderOrder = 40;
    this.group.add(ring);
    this.booms.push({ kind, x, z, r, t: 0, ring, smokeT: 0 });
    const { sparks, smoke, spray } = this.fx;
    const n = kind === 'natrium' ? 70 : 55;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, sp = 4 + Math.random() * (kind === 'natrium' ? 16 : 12);
      const [r0, g0, b0] = kind === 'phosphor' ? [3, 3, 2.6] : kind === 'natrium' ? [3, 2.6, 0.6] : kind === 'thermit' ? [3, 2.4, 1.4] : [3, 1.5, 0.4];
      sparks.emit({ x, y: 1, z, vx: Math.cos(a) * sp, vy: 4 + Math.random() * 10, vz: Math.sin(a) * sp, grav: 10, drag: 1.1, max: 0.6 + Math.random() * 0.8, s0: 1.4, s1: 0.2, r: r0, g: g0, b: b0, a: 1, fadeIn: 0.01 });
    }
    for (let k = 0; k < 26; k++) {
      const a = Math.random() * Math.PI * 2, rr = Math.random() * r * 0.6;
      spray.emit({ x: x + Math.cos(a) * rr, y: 0.3, z: z + Math.sin(a) * rr, vy: 5 + Math.random() * 7, grav: 9, max: 1.1, s0: 1, s1: 2.2, r: 1, g: 1, b: 1, a: 0.8, fadeIn: 0.02 });
    }
    const grey = kind === 'phosphor' ? 1 : kind === 'natrium' ? 0.95 : 0.4;
    for (let k = 0; k < (kind === 'phosphor' ? 40 : 16); k++) {
      const a = Math.random() * Math.PI * 2, rr = Math.random() * r * 0.7;
      smoke.emit({ x: x + Math.cos(a) * rr, y: 1 + Math.random() * 2, z: z + Math.sin(a) * rr, vx: Math.cos(a) * 1.5, vy: 1.5 + Math.random() * 2, vz: Math.sin(a) * 1.5, max: 3 + Math.random() * 2, s0: 3, s1: 9, r: grey, g: grey, b: grey * 0.98, a: 0.65, fadeIn: 0.1 });
    }
    LIGHTS.flash(x, 5, z, `#${new THREE.Color(COLOR[kind]).getHexString()}`, 40, r * 2.6 + 18, 0.8);
  }

  get flying() { return this.flights.length; }

  update(dt: number) {
    for (const f of [...this.flights]) {
      f.t += dt;
      if (f.t < 0) continue;
      const k = Math.min(1, f.t / f.dur);
      const x = f.x0 + (f.x1 - f.x0) * k, z = f.z0 + (f.z1 - f.z0) * k, y = 2 + f.h * 4 * k * (1 - k);
      f.mesh.visible = true;
      f.mesh.position.set(x, y, z);
      LIGHTS.push(x, y, z, '#ffb050', 2.2, 16);
      f.mesh.rotation.x += dt * 6;
      // Zündschnur sprüht Funken
      this.fx.sparks.emit({ x, y: y + 0.5, z, vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random(), vz: (Math.random() - 0.5) * 2, grav: 4, max: 0.35, s0: 0.5, s1: 0.1, r: 3, g: 2, b: 0.6, a: 1, fadeIn: 0.01 });
      if (k >= 1) {
        this.flights.splice(this.flights.indexOf(f), 1);
        this.group.remove(f.mesh);
        f.onBoom(f.x1, f.z1);
      }
    }
    for (const b of [...this.booms]) {
      b.t += dt;
      const k = Math.min(1, b.t / 0.45);
      b.ring.scale.setScalar(0.5 + b.r * (1 - (1 - k) ** 2));
      (b.ring.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k) + (LEN[b.kind] > 2 ? 0.25 * Math.max(0, 1 - b.t / LEN[b.kind]) : 0);
      // Thermit glüht nach, Phosphor qualmt weiter
      b.smokeT -= dt;
      if (b.kind === 'thermit' && b.t < LEN[b.kind]) LIGHTS.push(b.x, 2.5, b.z, '#ff7a28', 6 * (1 - b.t / LEN[b.kind]), b.r * 2.4);
      if (b.t < LEN[b.kind] && b.smokeT <= 0 && b.t > 0.4) {
        b.smokeT = b.kind === 'phosphor' ? 0.12 : 0.08;
        const a = Math.random() * Math.PI * 2, rr = Math.random() * b.r * 0.7;
        if (b.kind === 'thermit') this.fx.sparks.emit({ x: b.x + Math.cos(a) * rr, y: 0.5, z: b.z + Math.sin(a) * rr, vy: 3 + Math.random() * 3, grav: 6, max: 0.6, s0: 1, s1: 0.2, r: 3, g: 2.2, b: 1.2, a: 1, fadeIn: 0.01 });
        else if (b.kind === 'phosphor') this.fx.smoke.emit({ x: b.x + Math.cos(a) * rr, y: 1, z: b.z + Math.sin(a) * rr, vy: 1.2, max: 3.5, s0: 4, s1: 10, r: 1, g: 1, b: 0.97, a: 0.5, fadeIn: 0.2 });
      }
      if (b.t > Math.max(0.5, LEN[b.kind])) { this.booms.splice(this.booms.indexOf(b), 1); this.group.remove(b.ring); (b.ring.material as THREE.Material).dispose(); }
    }
  }
}
