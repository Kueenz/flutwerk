// Gegner mit Ansage: Sturmrochen (ruft Blitze auf deinen Kurs) und Glutdrache (speit Feuer nach vorn).
import * as THREE from 'three';
import { Enemy, EnemyCtx } from './units';
import { waveHeight } from '../gfx/waves';
import { flatMat, addWorldFX } from '../gfx/materials';
import { LIGHTS } from '../gfx/lights';
import { merge, paint, place, ico } from '../gfx/geo';
import { RAY, DRAKE, rayMarks, drakeMark } from '../shared/attacks';

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// ---------------------------------------------------------------------------
/** Sturmrochen: flach, schnell, elektrisch. Kreist um das Schiff, springt aus dem Wasser und zielt dorthin, wo du gleich sein wirst */
export class Ray extends Enemy {
  name = 'Sturmrochen';
  readonly kind = 'ray' as const;
  private wing: THREE.Mesh;
  private rest: Float32Array;
  private mat: THREE.MeshStandardMaterial;
  private elec: THREE.MeshStandardMaterial;
  private tail: THREE.Object3D[] = [];
  private shotCd = 2 + Math.random() * 2;
  private wind = 0;
  private wander = Math.random() * 6;
  private size = 1;
  private leap = 0;
  private leapCd = 3 + Math.random() * 6;
  private roll = 0;
  private lastH = 0;

  constructor(x: number, z: number) {
    super(x, z);
    this.level = RAY.level; this.hp = this.maxHp = RAY.hp; this.radius = RAY.r;
    this.xp = RAY.xp; this.gold = [...RAY.gold]; this.aimY = 0.8;
    this.remember();
    // Flügelkörper: Raute mit dickem Rücken, Ober- und Unterseite
    const NU = 18, NV = 8, pos: number[] = [], col: number[] = [];
    const top = new THREE.Color('#2f5578'), mid = new THREE.Color('#5f94b4'), belly = new THREE.Color('#dfeaf0'), spot = new THREE.Color('#9fe4ff');
    const P = (iu: number, iv: number, up: number) => {
      const u = (iu / NU) * 2 - 1, v = iv / NV, au = Math.abs(u);
      const front = 2.5 - 2.3 * Math.pow(au, 1.25), back = -2.0 + 1.75 * Math.pow(au, 0.8) - (au > 0.75 ? (au - 0.75) * 2.2 : 0);
      const zz = back + (front - back) * v, th = 0.75 * Math.pow(1 - au, 1.5) * Math.sin(Math.PI * Math.min(1, v * 0.92 + 0.06)) + 0.04;
      return [u * 4.2, up > 0 ? th : -th * 0.45, zz, u, v] as const;
    };
    for (const up of [1, -1]) for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
      const a = P(i, j, up), b = P(i + 1, j, up), c = P(i + 1, j + 1, up), d = P(i, j + 1, up);
      const tri = up > 0 ? [a, d, b, b, d, c] : [a, b, d, b, c, d];
      const cu = (a[3] + c[3]) / 2, cv = (a[4] + c[4]) / 2;
      const C = up < 0 ? belly.clone() : top.clone().lerp(mid, Math.min(1, Math.abs(cu) * 0.8 + (1 - cv) * 0.25));
      if (up > 0 && (i * 7 + j * 5) % 11 === 0 && Math.abs(cu) > 0.12) C.lerp(spot, 0.75);
      const k = 0.94 + ((i * 13 + j * 29) % 10) * 0.012;
      for (const q of tri) { pos.push(q[0], q[1], q[2]); col.push(C.r * k, C.g * k, C.b * k); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
    g.computeVertexNormals();
    this.rest = Float32Array.from(pos);
    this.mat = flatMat({ side: THREE.DoubleSide, roughness: 0.42 });
    this.tintMat = this.mat;
    this.wing = new THREE.Mesh(g, this.mat);
    this.wing.castShadow = true;
    this.wing.frustumCulled = false;
    this.object3d.add(this.wing);
    // elektrische Organe: Leuchtbänder auf dem Rücken, Augen, Kopflappen
    this.elec = addWorldFX(new THREE.MeshStandardMaterial({ color: '#bfe8ff', emissive: '#4ab4ff', emissiveIntensity: 1, roughness: 0.3 }));
    const el: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      for (let k = 0; k < 6; k++) el.push(ico(0.16 - k * 0.012, '#ffffff', { x: s * (0.62 + k * 0.42), y: 0.62 - k * 0.09, z: 0.7 - k * 0.24, s: [1.5, 0.6, 1] }, 1, 0));
      el.push(ico(0.17, '#ffffff', { x: s * 0.72, y: 0.62, z: 1.62 }, 1, 0));
    }
    this.object3d.add(new THREE.Mesh(merge(el), this.elec));
    const horns: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) horns.push(place(paint(new THREE.ConeGeometry(0.26, 1.3, 6), '#3d6a8c', 0.08), { x: s * 0.62, y: 0.12, z: 2.7, rx: Math.PI / 2, ry: -s * 0.25, s: [1, 1, 0.5] }));
    this.object3d.add(new THREE.Mesh(merge(horns), this.mat));
    // Peitschenschwanz
    let parent: THREE.Object3D = this.object3d;
    for (let k = 0; k < 7; k++) {
      const seg = new THREE.Object3D();
      seg.position.z = k ? -0.85 : -1.9;
      const parts = [place(paint(new THREE.CylinderGeometry(0.16 - k * 0.02, 0.18 - k * 0.02, 0.92, 6), k % 2 ? '#2f5578' : '#3d6a8c', 0.05), { z: -0.42, rx: Math.PI / 2 })];
      if (k === 2) parts.push(place(paint(new THREE.ConeGeometry(0.12, 0.9, 5), '#e8f4ff', 0), { y: 0.4, z: -0.5, rx: -0.9 }));
      seg.add(new THREE.Mesh(merge(parts), this.mat));
      parent.add(seg);
      this.tail.push(seg);
      parent = seg;
    }
  }
  protected applySize(k: number) { this.size = k; this.radius = RAY.r * k; }

  update(dt: number, ctx: EnemyCtx) {
    const t = ctx.t;
    this.flashT = Math.max(0, this.flashT - dt);
    this.mat.emissive.setRGB(0.8, 0.95, 1); this.mat.emissiveIntensity = (this.flashT / 0.16) ** 2 * 0.9;
    if (!this.alive) {
      this.deathT += dt;
      this.object3d.rotation.z += dt * 2.4;
      this.object3d.position.y -= dt * 1.1;
      this.elec.emissiveIntensity = Math.random() < 0.3 ? 5 : 0.1;
      if (this.deathT > 2.6) this.object3d.visible = false;
      return;
    }
    this.hooked = Math.max(0, this.hooked - dt);
    if (!this.puppet) {
      const d = this.sense(ctx, RAY.sense[0], RAY.sense[1]), p = ctx.player;
      this.shotCd -= dt; this.wind = Math.max(0, this.wind - dt);
      this.warn = this.wind > 0 ? 1 : 0;
      if (this.aggro) {
        const ax = p.x - this.x, az = p.z - this.z, l = d || 1;
        let tx: number, tz: number;
        if (d < 17) { tx = this.x - (ax / l) * 14; tz = this.z - (az / l) * 14; }
        else if (d > 30) { tx = p.x + p.vx; tz = p.z + p.vz; }
        else { tx = this.x - (az / l) * 14 + ax * 0.15; tz = this.z + (ax / l) * 14 + az * 0.15; }
        this.steer(dt, tx, tz, RAY.speed * (this.elite ? 1.1 : 1), 2.2, ctx);
        if (this.shotCd <= 0 && d < RAY.reach && p.alive) {
          this.shotCd = RAY.cd[0] + Math.random() * RAY.cd[1]; this.wind = RAY.wind;
          for (const m of rayMarks(p, this.rank !== 'normal')) ctx.mark(this, m, RAY.dmg * this.dmgMul);
        }
      } else {
        this.wander += dt * 0.3;
        this.steer(dt, this.spawnX + Math.cos(this.wander) * 20, this.spawnZ + Math.sin(this.wander * 1.3) * 20, 6, 1.4, ctx);
        if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * this.maxHp * 0.03);
      }
    }
    // Flügelschlag: Welle läuft von der Mitte zu den Spitzen
    const sp = Math.hypot(this.vx, this.vz), A = this.wing.geometry.attributes.position as THREE.BufferAttribute, arr = A.array as Float32Array, w = 3 + sp * 0.18;
    for (let i = 0; i < arr.length; i += 3) {
      const u = Math.abs(this.rest[i]) / 4.2;
      arr[i + 1] = this.rest[i + 1] + Math.sin(t * w - u * 1.9 + this.id) * u * Math.sqrt(u) * 1.15 + u * u * 0.25;
    }
    A.needsUpdate = true;
    this.tail.forEach((s, k) => { s.rotation.y = Math.sin(t * 2.6 - k * 0.6 + this.id) * 0.16; s.rotation.x = Math.sin(t * 1.9 - k * 0.5) * 0.06; });
    // ab und zu springt er aus dem Wasser
    this.leapCd -= dt;
    if (this.leapCd <= 0 && this.leap <= 0 && sp > 4 && !this.warn) {
      this.leap = 1.25; this.leapCd = 6 + Math.random() * 9;
      for (let k = 0; k < 14; k++) ctx.spray.emit({ x: this.x + (Math.random() - 0.5) * 4, y: 0.2, z: this.z + (Math.random() - 0.5) * 4, vx: (Math.random() - 0.5) * 3, vy: 4 + Math.random() * 4, vz: (Math.random() - 0.5) * 3, grav: 11, drag: 0.6, max: 1, s0: 0.5, s1: 1.3, r: 1, g: 1, b: 1, a: 0.8, fadeIn: 0.02 });
    }
    let lift = 0, pitch = 0;
    if (this.leap > 0) {
      const k = 1 - this.leap / 1.25;
      this.leap -= dt;
      lift = Math.sin(Math.PI * k) * 3.6; pitch = -Math.cos(Math.PI * k) * 0.6;
      if (this.leap <= 0) for (let q = 0; q < 18; q++) { const a = Math.random() * 6.28; ctx.spray.emit({ x: this.x + Math.cos(a) * 2, y: 0.2, z: this.z + Math.sin(a) * 2, vx: Math.cos(a) * 3, vy: 4 + Math.random() * 5, vz: Math.sin(a) * 3, grav: 11, drag: 0.6, max: 1.1, s0: 0.6, s1: 1.5, r: 1, g: 1, b: 1, a: 0.85, fadeIn: 0.02 }); }
    }
    const dh = wrap(this.heading - this.lastH) / Math.max(dt, 0.001); this.lastH = this.heading;
    this.roll += (Math.max(-0.5, Math.min(0.5, -dh * 0.28)) - this.roll) * Math.min(1, dt * 5);
    // Aufladen: die Organe glühen, Funken springen über
    const glow = 0.7 + ctx.lamps * 1.2 + (0.5 + 0.5 * Math.sin(t * 2.2 + this.id)) * 0.5 + this.warn * (5 + Math.sin(t * 50) * 3);
    this.elec.emissiveIntensity = glow;
    if (this.warn && Math.random() < dt * 40) { const a = Math.random() * 6.28, r = 1 + Math.random() * 2.6; ctx.sparks.emit({ x: this.x + Math.cos(a) * r, y: 1 + Math.random(), z: this.z + Math.sin(a) * r, vx: (Math.random() - 0.5) * 6, vy: 3 + Math.random() * 5, vz: (Math.random() - 0.5) * 6, drag: 2, max: 0.3, s0: 0.55, s1: 0.1, r: 1.6, g: 2.8, b: 4, a: 1, fadeIn: 0.01 }); }
    LIGHTS.push(this.x, 2, this.z, '#58b0ff', (0.25 + ctx.lamps * 1.4 + this.warn * 2.6) * this.size, 18 * this.size);
    this.object3d.scale.setScalar(this.size * RAY.big);
    this.object3d.position.set(this.x, waveHeight(this.x, this.z, t) + 0.3 + lift, this.z);
    this.object3d.rotation.set(pitch, this.heading, this.roll, 'YXZ');
  }
  netRevive(x: number, z: number, h: number) { super.netRevive(x, z, h); this.object3d.rotation.z = 0; }
  revive() { super.revive(); this.wind = 0; this.object3d.rotation.z = 0; }
}

// ---------------------------------------------------------------------------
/** Glutdrache: gehörnter Seedrache. Bäumt sich auf (Kegel auf dem Wasser), dann kommt das Feuer – hinter ihm bist du sicher */
export class Drake extends Enemy {
  name = 'Glutdrache';
  readonly kind = 'drake' as const;
  private segs: THREE.Object3D[] = [];
  private pts: THREE.Vector3[] = [];
  private jaw: THREE.Object3D;
  private fins: THREE.Object3D[] = [];
  private mat: THREE.MeshStandardMaterial;
  private hot: THREE.MeshStandardMaterial;
  private shotCd = 2.5 + Math.random() * 2;
  private wind = 0;
  private wander = Math.random() * 6;
  private size = 1;
  private rear = 0;
  private open = 0;
  private readonly mouthV = new THREE.Vector3();

  constructor(x: number, z: number) {
    super(x, z);
    this.level = DRAKE.level; this.hp = this.maxHp = DRAKE.hp; this.radius = DRAKE.r;
    this.xp = DRAKE.xp; this.gold = [...DRAKE.gold]; this.aimY = 1.4;
    this.remember();
    const mat = this.mat = flatMat({ roughness: 0.62 });
    this.tintMat = mat;
    // Glut zwischen den Schuppen
    const hot = this.hot = addWorldFX(new THREE.MeshStandardMaterial({ color: '#ff9a4a', emissive: '#ff4a10', emissiveIntensity: 1.4, roughness: 0.5, flatShading: true }));
    const A = '#7a2a22', B = '#96382a', bone = '#e8d6b0', dark = '#3a1a1a';
    const N = DRAKE.chain;
    for (let i = 0; i < N; i++) {
      const parts: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [];
      const f = i / (N - 1), r = i === 0 ? 1.35 : i < 3 ? 1.15 + i * 0.12 : 1.55 - (f - 0.25) * 1.55;
      if (i === 0) {
        parts.push(place(paint(new THREE.SphereGeometry(1.3, 10, 8), B, 0.1), { s: [0.95, 0.78, 1.15] }));
        parts.push(place(paint(new THREE.CylinderGeometry(0.5, 0.95, 2.2, 8), A, 0.1), { y: 0.08, z: 1.75, rx: Math.PI / 2, s: [1, 1, 0.55] }));
        parts.push(place(paint(new THREE.SphereGeometry(0.52, 8, 6), B, 0.1), { y: 0.1, z: 2.8, s: [1, 0.6, 0.8] }));
        for (const s of [-1, 1]) {
          parts.push(place(paint(new THREE.ConeGeometry(0.28, 2.6, 7), bone, 0.06), { x: s * 0.75, y: 1.15, z: -1.0, rx: -1.05, rz: -s * 0.35 }));
          parts.push(place(paint(new THREE.ConeGeometry(0.16, 1.2, 6), bone, 0.06), { x: s * 1.05, y: 0.35, z: -0.7, rx: -1.3, rz: -s * 0.9 }));
          parts.push(place(paint(new THREE.SphereGeometry(0.34, 7, 5), dark, 0), { x: s * 0.66, y: 0.55, z: 0.75, s: [0.8, 0.7, 1.2] }));
          parts.push(ico(0.12, dark, { x: s * 0.28, y: 0.4, z: 3.05 }, 0, 0));
          for (let k = 0; k < 5; k++) parts.push(place(paint(new THREE.ConeGeometry(0.09, 0.42, 4), '#f6ecd4', 0), { x: s * (0.62 - k * 0.07), y: -0.26, z: 1.15 + k * 0.4, rx: Math.PI }));
          glow.push(ico(0.17, '#ffd040', { x: s * 0.82, y: 0.6, z: 0.95 }, 1, 0));
        }
        for (let k = 0; k < 3; k++) parts.push(place(paint(new THREE.ConeGeometry(0.2, 0.9 - k * 0.15, 5), '#c8542e', 0.05), { y: 1.0, z: 0.4 - k * 0.6, rx: -0.5 }));
      } else {
        parts.push(place(paint(new THREE.SphereGeometry(1, 9, 7), i % 2 ? A : B, 0.12), { s: [r * 0.92, r * 0.85, r * 1.15] }));
        parts.push(place(paint(new THREE.SphereGeometry(1, 8, 5), '#c89a6a', 0.08), { y: -r * 0.2, s: [r * 0.78, r * 0.75, r * 1.05] }));
        if (i < N - 1) parts.push(place(paint(new THREE.ConeGeometry(r * 0.3, r * 1.35, 5), '#c8542e', 0.06), { y: r * 1.05, z: -0.1, rx: -0.55, s: [0.45, 1, 1] }));
        for (const s of [-1, 1]) glow.push(place(paint(new THREE.SphereGeometry(r * 0.32, 6, 4), '#ffb060', 0), { x: s * r * 0.8, y: r * 0.22, z: r * 0.5, s: [0.35, 0.5, 1.5] }));
        if (i === N - 1) for (const s of [-1, 1]) parts.push(place(paint(new THREE.ConeGeometry(0.7, 2.4, 5), '#c8542e', 0.05), { x: s * 0.7, z: -1.2, y: 0.2, rx: -Math.PI / 2, ry: s * 0.6, s: [1, 1, 0.18] }));
      }
      const seg = new THREE.Object3D(), m = new THREE.Mesh(merge(parts), mat);
      m.castShadow = true;
      seg.add(m, new THREE.Mesh(merge(glow), hot));
      seg.scale.setScalar(DRAKE.big);
      this.object3d.add(seg);
      this.segs.push(seg);
      this.pts.push(new THREE.Vector3(x, 0, z - i * DRAKE.gap));
    }
    // Unterkiefer
    this.jaw = new THREE.Object3D();
    this.jaw.position.set(0, -0.35, 0.55);
    const jp = [place(paint(new THREE.CylinderGeometry(0.36, 0.72, 2.2, 7), A, 0.1), { z: 1.1, rx: Math.PI / 2, s: [1, 1, 0.34] })];
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) jp.push(place(paint(new THREE.ConeGeometry(0.08, 0.36, 4), '#f6ecd4', 0), { x: s * (0.5 - k * 0.06), y: 0.26, z: 0.7 + k * 0.42 }));
    this.jaw.add(new THREE.Mesh(merge(jp), mat));
    const th = new THREE.Mesh(merge([ico(0.42, '#ffd080', { y: 0.1, z: 0.4, s: [1, 0.6, 1.4] }, 1, 0)]), hot);
    this.jaw.add(th);
    this.segs[0].add(this.jaw);
    // Flossen wie Schwingen am dritten Glied
    for (const s of [-1, 1]) {
      const g: THREE.BufferGeometry[] = [], sh = new THREE.Shape();
      sh.moveTo(0, 0.8); sh.lineTo(4.6, 1.5); sh.lineTo(3.9, 0.3); sh.lineTo(3.5, -0.8); sh.lineTo(2.5, -0.6); sh.lineTo(1.9, -1.7); sh.lineTo(1.1, -0.9); sh.lineTo(0, -1.3); sh.closePath();
      const sg = new THREE.ShapeGeometry(sh); sg.rotateX(-Math.PI / 2);
      g.push(place(paint(sg, '#b84a30', 0.12), {}));
      for (const [x2, z2] of [[4.6, 1.5], [3.5, -0.8], [1.9, -1.7]]) g.push(place(paint(new THREE.CylinderGeometry(0.04, 0.11, Math.hypot(x2, z2), 5), bone, 0.05), { x: x2 / 2, y: 0.03, z: -z2 / 2, rz: -Math.PI / 2, ry: Math.atan2(z2, x2) }));
      const fin = new THREE.Mesh(merge(g), this.finMat ??= flatMat({ side: THREE.DoubleSide, roughness: 0.7 }));
      const o = new THREE.Object3D(); o.scale.x = s; o.position.set(s * 1.1, 0.4, 0); o.add(fin); fin.castShadow = true;
      this.segs[3].add(o); this.fins.push(o);
    }
  }
  private finMat?: THREE.MeshStandardMaterial;

  hitTest(x: number, z: number, pad: number) {
    for (let i = 0; i < this.pts.length; i += 2) {
      const r = (i === 0 ? 1.3 : 1.15 - (i / this.pts.length) * 0.6) * this.size * 1.75 * DRAKE.big;
      if (Math.hypot(x - this.pts[i].x, z - this.pts[i].z) <= r + pad) return true;
    }
    return false;
  }
  protected applySize(k: number) { this.size = k; this.segs.forEach((s) => s.scale.setScalar(k * DRAKE.big)); this.radius = DRAKE.r * k; }
  private lay(x: number, z: number, h: number) { this.pts.forEach((p, i) => p.set(x - Math.sin(h) * i * DRAKE.gap, 0, z - Math.cos(h) * i * DRAKE.gap)); this.segs.forEach((s) => { s.rotation.z = 0; }); }
  revive() { super.revive(); this.wind = 0; this.lay(this.x, this.z, this.heading); }
  netRevive(x: number, z: number, h: number) { super.netRevive(x, z, h); this.lay(x, z, h); }
  /** Maul in der Welt (Ursprung des Feuers) */
  mouth() { return this.segs[0].localToWorld(this.mouthV.set(0, -0.15, 3.2)); }

  update(dt: number, ctx: EnemyCtx) {
    const t = ctx.t;
    this.flashT = Math.max(0, this.flashT - dt);
    this.mat.emissive.setRGB(1, 0.85, 0.7); this.mat.emissiveIntensity = (this.flashT / 0.16) ** 2 * 0.9;
    if (!this.alive) {
      this.deathT += dt;
      this.hot.emissiveIntensity = Math.max(0, 1.5 - this.deathT);
      this.segs.forEach((s, i) => { s.position.y -= dt * (1.1 + i * 0.06); s.rotation.z += dt * 0.5; });
      if (Math.random() < dt * 14) ctx.smoke.emit({ x: this.x + (Math.random() - 0.5) * 4, y: 0.6, z: this.z + (Math.random() - 0.5) * 4, vy: 3, drag: 0.6, max: 2, s0: 1, s1: 4.5, r: 0.85, g: 0.86, b: 0.88, a: 0.4, fadeIn: 0.1 });
      if (this.deathT > 3.6) this.object3d.visible = false;
      return;
    }
    this.hooked = Math.max(0, this.hooked - dt);
    let breathing = false;
    if (this.puppet) breathing = this.netLunge;
    else {
      const d = this.sense(ctx, DRAKE.sense[0], DRAKE.sense[1]), p = ctx.player;
      this.shotCd -= dt;
      const busy = this.wind > 0;
      if (busy) { this.wind -= dt; this.vx = this.vz = 0; }
      this.warn = this.wind > DRAKE.breath ? 1 : 0;
      breathing = this.wind > 0 && this.wind <= DRAKE.breath;
      if (this.aggro && !busy) {
        const g = d < 17 ? { x: this.x * 2 - p.x, z: this.z * 2 - p.z } : { x: p.x + p.vx * 0.5, z: p.z + p.vz * 0.5 };
        this.steer(dt, g.x, g.z, DRAKE.speed * (d > 22 ? 1.35 : 0.8) * (this.elite ? 1.1 : 1), 1.7, ctx);
        const want = Math.atan2(p.x + p.vx * 0.5 - this.x, p.z + p.vz * 0.5 - this.z);
        if (this.shotCd <= 0 && p.alive && d < DRAKE.reach && Math.abs(wrap(want - this.heading)) < 0.5) {
          this.heading = want;
          this.shotCd = DRAKE.cd[0] + Math.random() * DRAKE.cd[1]; this.wind = DRAKE.wind + DRAKE.breath;
          ctx.mark(this, drakeMark(this.x, this.z, this.heading), DRAKE.dmg * this.dmgMul);
        }
      } else if (!this.aggro) {
        this.wander += dt * 0.16;
        this.steer(dt, this.spawnX + Math.cos(this.wander) * 18, this.spawnZ + Math.sin(this.wander) * 18, 5, 1.1, ctx);
        if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * this.maxHp * 0.03);
      }
    }
    const ease = (v: number, to: number, k: number) => v + (to - v) * Math.min(1, dt * k);
    this.rear = ease(this.rear, this.warn ? 1 : breathing ? 0.45 : 0, breathing ? 9 : 4);
    this.open = ease(this.open, breathing ? 1 : this.warn ? 0.35 : 0.06, 9);
    // Körper folgt dem Kopf
    this.pts[0].set(this.x, 0, this.z);
    const gap = DRAKE.gap * this.size;
    for (let i = 1; i < this.pts.length; i++) {
      const a = this.pts[i - 1], b = this.pts[i], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
      b.x = a.x + (dx / l) * gap; b.z = a.z + (dz / l) * gap;
    }
    for (let i = 0; i < this.segs.length; i++) {
      const p = this.pts[i], s = this.segs[i], prev = i ? this.pts[i - 1] : null;
      const hump = Math.sin(t * 2.4 - i * 0.7) * 0.7 - 0.45;
      // Hals als Bogen: der Kopf steht immer über dem Wasser, beim Aufbäumen hoch oben
      const neck = i < 4 ? [2.3, 1.7, 0.8, 0.1][i] + this.rear * [2.6, 1.9, 1.0, 0.3][i] : 0;
      s.position.set(p.x, waveHeight(p.x, p.z, t) + ((i < 4 ? hump * 0.3 : hump) + neck) * this.size * DRAKE.big, p.z);
      if (i === 0) s.position.addScaledVector(this.fwd(), this.rear * (breathing ? 1.2 : -1.6) * this.size * DRAKE.big);
      const yaw = prev ? Math.atan2(prev.x - p.x, prev.z - p.z) : this.heading;
      s.rotation.set(i === 0 ? (breathing ? 0.3 : -0.35 * this.rear) + (this.warn ? Math.sin(t * 34) * 0.03 : 0) : i < 4 ? -0.55 - this.rear * 0.35 : Math.cos(t * 2.4 - i * 0.7) * 0.32, yaw, 0, 'YXZ');
      if (Math.random() < dt * 1.4 && i > 3 && hump > 0) ctx.spray.emit({ x: p.x, y: 0.2, z: p.z, vy: 1.6, vx: (Math.random() - 0.5), vz: (Math.random() - 0.5), grav: 5, max: 0.7, s0: 0.5, s1: 1.2, r: 1, g: 1, b: 1, a: 0.6, fadeIn: 0.05 });
    }
    this.jaw.rotation.x = this.open * 0.75;
    this.fins.forEach((o, i) => { const s = i ? 1 : -1; o.rotation.z = s * (0.25 + Math.sin(t * 2.6) * 0.28 + this.rear * 0.75); });
    this.hot.emissiveIntensity = 1.0 + ctx.lamps * 0.8 + Math.sin(t * 3 + this.id) * 0.25 + this.warn * (3 + Math.sin(t * 26)) + (breathing ? 4 : 0);
    LIGHTS.push(this.x, 3.5, this.z, '#ff6a24', (0.7 + ctx.lamps * 1.8 + this.warn * 2.4 + (breathing ? 2.5 : 0)) * this.size, 20 * this.size);
    // Rauch aus den Nüstern
    if (Math.random() < dt * (this.warn ? 22 : 4)) { const m = this.mouth(); ctx.smoke.emit({ x: m.x, y: m.y + 0.5, z: m.z, vy: 1.6, vx: (Math.random() - 0.5), vz: (Math.random() - 0.5), drag: 1, max: 1.5, s0: 0.5, s1: 2.2, r: 0.3, g: 0.27, b: 0.26, a: 0.5, fadeIn: 0.06 }); }
  }
  private fv = new THREE.Vector3();
  private fwd() { return this.fv.set(Math.sin(this.heading), 0, Math.cos(this.heading)); }
}
