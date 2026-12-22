// Glimmer: leuchtende Kristalle aus den versunkenen Laboren, die auf dem Wasser treiben.
// Gold = häufig, Blau = selten (zählt dreifach). Kommt das Schiff nahe, werden sie angezogen.
import * as THREE from 'three';
import { Heightmap } from './heightmap';
import { waveHeight } from '../gfx/waves';
import { Particles, Billboards } from '../gfx/particles';
import { U, MAX_GLIM } from '../gfx/uniforms';
import { rng } from '../noise';
import { merge, paint } from '../gfx/geo';
import { magnetPull } from './magnet';

interface G {
  x: number; z: number; kind: 0 | 1;
  state: 'alive' | 'pull' | 'gone';
  respawn: number; ph: number; pull: number; fade: number;
  /** gehört zu einem Glimmerschwarm (nur während des Ereignisses da) */
  swarm?: boolean; life?: number;
}
const SWARM = 12;

function crystalGeometry() {
  const R = rng(5);
  const parts: THREE.BufferGeometry[] = [];
  const shard = (h: number, r: number, tilt: number, rot: number, shade: number) => {
    const body = new THREE.CylinderGeometry(r, r * 0.85, h, 6, 1);
    body.translate(0, h / 2, 0);
    const tip = new THREE.ConeGeometry(r, r * 2.2, 6);
    tip.translate(0, h + r * 1.1, 0);
    const g = merge([paint(body, new THREE.Color(1, 1, 1).multiplyScalar(shade), 0.12, Math.floor(R() * 999)), paint(tip, new THREE.Color(1, 1, 1).multiplyScalar(shade * 1.15), 0.1)]);
    g.rotateZ(tilt);
    g.rotateY(rot);
    return g;
  };
  parts.push(shard(1.1, 0.26, 0.0, 0, 1.0));
  parts.push(shard(0.7, 0.2, 0.55, 0.4, 0.85));
  parts.push(shard(0.6, 0.18, 0.6, 2.5, 0.9));
  parts.push(shard(0.45, 0.15, 0.7, 4.4, 0.8));
  const g = merge(parts);
  g.translate(0, -0.3, 0);
  return g;
}

export class Glimmer {
  readonly group = new THREE.Group();
  private items: G[] = [];
  private near: { d: number; g: G }[] = [];
  private meshes: THREE.InstancedMesh[] = [];
  private beams: THREE.InstancedMesh[] = [];
  private glow: Billboards;
  private R = rng(123);
  count = 0;
  /** Anziehungsradius der Magnetspule (wird jedes Bild gesetzt) */
  magnet = 12;
  onCollect?: (kind: number, x: number, y: number, z: number) => void;

  /** laufender Glimmerschwarm (für Seekarte und Hinweise) */
  swarm: { x: number; z: number; left: number } | null = null;

  constructor(private hm: Heightmap, private cx: number, private cz: number, n = 34, private blue = 0.22) {
    const base = n;
    n += SWARM;
    const geo = crystalGeometry();
    const mats = [
      new THREE.MeshStandardMaterial({ color: '#ffe3a0', emissive: '#ff9a1a', emissiveIntensity: 0.9, roughness: 0.18, metalness: 0.15, flatShading: true, vertexColors: true }),
      new THREE.MeshStandardMaterial({ color: '#c8fbff', emissive: '#18c8ff', emissiveIntensity: 1.0, roughness: 0.15, metalness: 0.15, flatShading: true, vertexColors: true }),
    ];
    // Lichtsäule: von weitem sichtbar, nach oben ausblendend
    const beamGeo = new THREE.CylinderGeometry(0.12, 0.5, 6, 10, 1, true);
    beamGeo.translate(0, 3, 0);
    const beamMat = (c: string) => new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(c) }, uTime: U.uTime, uNight: U.uNight },
      vertexShader: /* glsl */ `
        varying float vH; varying vec3 vN; varying vec3 vV;
        void main(){
          vH = position.y / 6.0;
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          vV = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform float uTime; uniform float uNight;
        varying float vH; varying vec3 vN; varying vec3 vV;
        void main(){
          float edge = pow(max(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0), 1.5);
          float a = pow(clamp(1.0 - vH, 0.0, 1.0), 2.2) * (0.25 + edge * 0.75) * (0.75 + 0.25 * sin(uTime * 3.0 + vH * 12.0));
          a *= 0.22 + uNight * 0.25;
          gl_FragColor = vec4(uColor * a, 1.0);
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    for (let k = 0; k < 2; k++) {
      const im = new THREE.InstancedMesh(geo, mats[k], n);
      im.frustumCulled = false;
      this.meshes.push(im);
      this.group.add(im);
      const bm = new THREE.InstancedMesh(beamGeo, beamMat(k ? '#6fe8ff' : '#ffc46a'), n);
      bm.frustumCulled = false;
      bm.renderOrder = 24;
      this.beams.push(bm);
      this.group.add(bm);
    }
    for (let i = 0; i < base; i++) {
      const g: G = { x: 0, z: 0, kind: this.R() < this.blue ? 1 : 0, state: 'alive', respawn: 0, ph: this.R() * 10, pull: 0, fade: 1 };
      this.spawn(g, true);
      this.items.push(g);
    }
    for (let i = 0; i < SWARM; i++) this.items.push({ x: 0, z: -9999, kind: 0, state: 'gone', respawn: Infinity, ph: this.R() * 10, pull: 0, fade: 0, swarm: true, life: 0 });
    this.glow = new Billboards(n * 2, true, 2.4);
    this.glow.mesh.renderOrder = 25;
    this.group.add(this.glow.mesh);
  }

  setScale(_px: number, _fov: number) { /* Billboards nutzen Welteinheiten */ }

  private spawn(g: G, initial = false, avoidX = 0, avoidZ = 0) {
    // die Welt ist gross: Glimmer treibt immer rund um das Schiff an
    const cx = initial ? this.cx : avoidX, cz = initial ? this.cz : avoidZ;
    for (let k = 0; k < 80; k++) {
      const a = this.R() * Math.PI * 2, r = initial ? 12 + Math.sqrt(this.R()) * 170 : 50 + Math.sqrt(this.R()) * 170;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (this.hm.heightAt(x, z) > -1.5) continue;
      if (!initial && Math.hypot(x - avoidX, z - avoidZ) < Math.max(45, this.magnet + 8)) continue;
      g.x = x; g.z = z; g.state = 'alive'; g.pull = 0; g.fade = initial ? 1 : 0;
      return;
    }
  }

  /** Glimmerschwarm an einer Stelle auftauchen lassen (eine Minute lang) */
  startSwarm(x: number, z: number) {
    let n = 0;
    for (const g of this.items) {
      if (!g.swarm) continue;
      for (let k = 0; k < 20; k++) {
        const a = this.R() * Math.PI * 2, r = 2 + Math.sqrt(this.R()) * 11;
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (this.hm.heightAt(px, pz) > -1.5) continue;
        g.x = px; g.z = pz; g.state = 'alive'; g.fade = 0; g.pull = 0; g.life = 60 + this.R() * 5;
        g.kind = this.R() < 0.3 ? 1 : 0;
        n++;
        break;
      }
    }
    this.swarm = n ? { x, z, left: 60 } : null;
    return n;
  }

  update(dt: number, t: number, shipX: number, shipZ: number, night: number, sparks: Particles) {
    if (this.swarm && (this.swarm.left -= dt) <= 0) this.swarm = null;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0), ax = new THREE.Vector3(1, 0, 0), tilt = new THREE.Quaternion();
    const counts = [0, 0];
    let gi = 0;
    this.items.forEach((g, i) => {
      if (g.state === 'gone' && !g.swarm) {
        g.respawn -= dt;
        if (g.respawn <= 0) this.spawn(g, false, shipX, shipZ);
      }
      if (g.swarm && g.state === 'alive') {
        // Schwarm-Glimmer verblassen, wenn die Zeit um ist
        g.life = (g.life ?? 0) - dt;
        if (g.life <= 0) { g.fade -= dt * 0.8; if (g.fade <= 0) { g.state = 'gone'; g.fade = 0; } }
        else g.fade = Math.min(1, g.fade + dt * 1.5);
      } else if (g.state === 'alive') {
        g.fade = Math.min(1, g.fade + dt * 0.8);
        // weit zurückgelassene Glimmer tauchen wieder in der Nähe auf
        if (Math.abs(shipX - g.x) > 330 || Math.abs(shipZ - g.z) > 330) this.spawn(g, false, shipX, shipZ);
      }
      const dx = shipX - g.x, dz = shipZ - g.z;
      const dist = Math.hypot(dx, dz);
      // Magnet: nahe Glimmer treiben zum Schiff
      if (g.state === 'alive' && dist < this.magnet && dist > 0.01) {
        const pullS = Math.min(dist, magnetPull(dist, this.magnet, 11, 9) * dt);
        g.x += (dx / dist) * pullS; g.z += (dz / dist) * pullS;
      }
      if (g.state === 'alive' && dist < 4.5) { g.state = 'pull'; g.pull = 0; }
      let y = waveHeight(g.x, g.z, t) + 0.55 + Math.sin(t * 2 + g.ph) * 0.15;
      let scale = g.fade;
      if (g.state === 'pull') {
        // Einsaugen: hoch zum Deck, schrumpfen
        g.pull += dt / 0.35;
        const k = Math.min(1, g.pull);
        g.x += (shipX - g.x) * Math.min(1, dt * 10);
        g.z += (shipZ - g.z) * Math.min(1, dt * 10);
        y += k * 2.2;
        scale = 1 - k * 0.8;
        if (g.pull >= 1) {
          g.state = 'gone';
          g.respawn = g.swarm ? Infinity : 7 + this.R() * 7;
          this.count += g.kind === 1 ? 3 : 1;
          const c = g.kind ? [0.4, 1.1, 1.3] : [1.3, 0.85, 0.35];
          for (let k2 = 0; k2 < 34; k2++) {
            const a = this.R() * Math.PI * 2, sp = 2 + this.R() * 6;
            sparks.emit({ x: g.x, y, z: g.z, vx: Math.cos(a) * sp, vy: 2 + this.R() * 6, vz: Math.sin(a) * sp, grav: 8, drag: 1.6,
              max: 0.8 + this.R() * 0.7, s0: 0.7, s1: 0.1, r: c[0] * 3, g: c[1] * 3, b: c[2] * 3, a: 1, fadeIn: 0.02 });
          }
          sparks.emit({ x: g.x, y, z: g.z, max: 0.35, s0: 2, s1: 9, r: c[0] * 2, g: c[1] * 2, b: c[2] * 2, a: 1, fadeIn: 0.01 });
          this.onCollect?.(g.kind, g.x, y, g.z);
        }
      }
      // Funkeln rund um den Kristall
      if (g.state === 'alive' && this.R() < dt * (2.5 + night * 2)) {
        const c = g.kind ? [0.5, 1.4, 1.7] : [1.7, 1.2, 0.5];
        const a = this.R() * Math.PI * 2;
        sparks.emit({ x: g.x + Math.cos(a) * 0.9, y: y + this.R() * 1.4, z: g.z + Math.sin(a) * 0.9, vy: 0.7,
          vx: -Math.sin(a) * 0.8, vz: Math.cos(a) * 0.8, max: 0.8, s0: 0.45, s1: 0.05, r: c[0] * 2, g: c[1] * 2, b: c[2] * 2, a: 1, fadeIn: 0.15 });
      }
      const im = this.meshes[g.kind], bm = this.beams[g.kind];
      const idx = counts[g.kind]++;
      const vis = g.state !== 'gone';
      if (vis) {
        q.setFromAxisAngle(up, t * 0.9 + g.ph);
        tilt.setFromAxisAngle(ax, Math.sin(t * 1.3 + g.ph) * 0.12);
        q.multiply(tilt);
        const sc = (g.kind ? 1.95 : 1.6) * scale;
        m.compose(p.set(g.x, y, g.z), q, s.setScalar(sc));
        im.setMatrixAt(idx, m);
        m.compose(p.set(g.x, y - 0.4, g.z), q.identity(), s.set(1, g.state === 'pull' ? 0.01 : (g.kind ? 1.3 : 0.9) * g.fade, 1));
        bm.setMatrixAt(idx, m);
      } else {
        m.compose(p.set(0, -50, 0), q.identity(), s.setScalar(0));
        im.setMatrixAt(idx, m);
        bm.setMatrixAt(idx, m);
      }
      const pulse = 0.85 + 0.15 * Math.sin(t * 3 + g.ph);
      const gl = vis ? (g.kind ? 0.5 + night * 0.45 : 0.4 + night * 0.35) * pulse * scale : 0;
      if (g.kind) this.glow.set(gi++, g.x, y + 0.4, g.z, 0.15, 0.75, 1.0, gl, 4.2);
      else this.glow.set(gi++, g.x, y + 0.4, g.z, 1.0, 0.6, 0.18, gl, 3.6);
      // Licht und Ringe auf dem Wasser (Wasser-Shader)
      if (vis && g.state === 'alive') { const d = (g.x - shipX) ** 2 + (g.z - shipZ) ** 2; if (d < 14400) this.near.push({ d, g }); }
    });
    this.near.sort((a, b) => a.d - b.d);
    const nn = Math.min(MAX_GLIM, this.near.length);
    for (let k = 0; k < nn; k++) { const g = this.near[k].g; U.uGlim.value[k].set(g.x, g.z, g.kind, g.fade * (g.kind ? 1.1 : 0.9)); }
    U.uGlimN.value = nn;
    this.near.length = 0;
    for (let k = 0; k < 2; k++) {
      this.meshes[k].count = counts[k];
      this.meshes[k].instanceMatrix.needsUpdate = true;
      this.beams[k].count = counts[k];
      this.beams[k].instanceMatrix.needsUpdate = true;
    }
    this.glow.commit(gi);
  }
}
