// Leben in der Bucht: Möwen am Himmel, Fischerboote auf festen Routen.
import * as THREE from 'three';
import { box, cyl, merge, ico, paint, place } from '../gfx/geo';
import { Particles, Billboards } from '../gfx/particles';
import { rng } from '../noise';
import { WRECK, TOWERS } from './layout';
import { zone } from './zones';
import { flatMat } from '../gfx/materials';
import { smallBoat } from './ship';
import { waveHeight } from '../gfx/waves';
import { Heightmap } from './heightmap';

interface Gull { g: THREE.Group; wl: THREE.Object3D; wr: THREE.Object3D; cx: number; cz: number; r: number; h: number; sp: number; ph: number }
interface Npc { g: THREE.Group; path: THREE.Vector2[]; len: number; pos: number; speed: number; seg: number[] }

export class Life {
  readonly group = new THREE.Group();
  private gulls: Gull[] = [];
  private npcs: Npc[] = [];
  private flies!: Billboards;
  private flyPos: { x: number; y: number; z: number; ph: number; sp: number }[] = [];
  private fish: { m: THREE.Mesh; t: number; dur: number; x0: number; z0: number; dx: number; dz: number; h: number; active: boolean; splashed: boolean }[] = [];
  private fishTimer = 1;
  private debris: { im: THREE.InstancedMesh; items: { x: number; z: number; ph: number; rot: number; s: number }[] }[] = [];
  private R = rng(77);

  private flyAt = { x: 0, z: 0 };
  /** Glühwürmchen über den Inseln rund um einen Punkt verteilen (die Welt ist zu gross für alle) */
  private placeFlies(cx: number, cz: number) {
    this.flyAt = { x: cx, z: cz };
    this.flyPos.length = 0;
    for (let k = 0; k < 5000 && this.flyPos.length < 260; k++) {
      const x = cx - 240 + this.R() * 480, z = cz - 240 + this.R() * 480;
      const h = this.hm.heightAt(x, z);
      if (h < 1.6 || h > 11) continue;
      this.flyPos.push({ x, y: h + 1 + this.R() * 3, z, ph: this.R() * 100, sp: 0.5 + this.R() });
    }
  }

  constructor(private hm: Heightmap) {
    const mat = flatMat({ side: THREE.DoubleSide });
    const wingShape = (pts: [number, number][], color: string) => {
      const sh = new THREE.Shape();
      sh.moveTo(pts[0][0], -pts[0][1]);
      for (const [x, z] of pts.slice(1)) sh.lineTo(x, -z);
      const g = new THREE.ShapeGeometry(sh);
      g.rotateX(-Math.PI / 2);
      return paint(g, color, 0);
    };
    const bodyGeo = merge([
      place(paint(new THREE.SphereGeometry(1, 8, 6), '#f5f3ef', 0.04), { s: [0.24, 0.2, 0.62] }),
      place(paint(new THREE.SphereGeometry(0.17, 8, 6), '#f8f7f4', 0.04), { y: 0.07, z: 0.52 }),
      place(paint(new THREE.ConeGeometry(0.05, 0.22, 5), '#f0b23a', 0), { y: 0.05, z: 0.72, rx: Math.PI / 2 }),
      wingShape([[-0.16, -0.5], [0.16, -0.5], [0.0, -0.85]], '#cfd3d8'),
    ]);
    const innerGeo = wingShape([[0, 0.24], [0.85, 0.18], [0.85, -0.24], [0, -0.3]], '#d6dadf');
    const outerGeo = merge([
      wingShape([[0, 0.18], [0.55, 0.1], [0.62, -0.28], [0, -0.24]], '#d6dadf'),
      wingShape([[0.55, 0.1], [1.05, -0.2], [0.62, -0.28]], '#2f3236'),
    ]);
    const spots = [[-40, 10, 22], [-20, -50, 16], [-70, 20, 26], [-30, 40, 30], [60, -60, 26], [100, -100, 30], [10, 0, 34], [-100, 60, 24]];
    spots.forEach(([cx, cz, r], i) => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(bodyGeo, mat));
      const mk = (sgn: number) => {
        const inner = new THREE.Group();
        inner.add(new THREE.Mesh(innerGeo, mat));
        const outer = new THREE.Group();
        outer.position.x = 0.85;
        outer.add(new THREE.Mesh(outerGeo, mat));
        inner.add(outer);
        inner.position.x = sgn * 0.15;
        inner.scale.x = sgn;
        g.add(inner);
        return inner;
      };
      const wl = mk(1), wr = mk(-1);
      g.scale.setScalar(1.25);
      this.group.add(g);
      this.gulls.push({ g, wl, wr, cx, cz, r, h: 13 + (i % 3) * 3, sp: (0.22 + (i % 4) * 0.04) * (i % 2 ? 1 : -1), ph: i * 1.7 });
    });

    // Fischerboote
    const routes = [
      [[-30, 60], [20, 50], [40, 10], [10, -20], [-25, 0]],
      [[60, 40], [100, 70], [150, 62], [95, -10], [50, 0]],
    ];
    // Fischerboote gibt es nur rund um Ankerstadt
    (zone().id === 'bucht' ? routes : []).forEach((r, i) => {
      const g = smallBoat(i ? '#e3b13c' : '#e0704f', 40 + i, true);
      this.group.add(g);
      const path = r.map(([x, z]) => new THREE.Vector2(x, z));
      const seg: number[] = [];
      let len = 0;
      for (let k = 0; k < path.length; k++) { const d = path[k].distanceTo(path[(k + 1) % path.length]); seg.push(d); len += d; }
      this.npcs.push({ g, path, len, pos: i * 40, speed: 4.5 + i, seg });
    });

    // Glühwürmchen über den Inseln (nur nachts)
    this.flies = new Billboards(260, true, 2.0);
    this.flies.mesh.renderOrder = 26;
    this.group.add(this.flies.mesh);
    this.placeFlies(0, 0);

    // Springende Fische
    const fishGeo = merge([
      place(paint(new THREE.SphereGeometry(1, 8, 5), '#9fb8c8', 0.05), { s: [0.12, 0.16, 0.5] }),
      place(paint(new THREE.ConeGeometry(0.16, 0.3, 4), '#7f9aae', 0), { z: -0.55, rx: -Math.PI / 2, s: [0.3, 1, 1] }),
    ]);
    const fishMat = flatMat({ metalness: 0.4, roughness: 0.35 });
    for (let k = 0; k < 4; k++) {
      const m = new THREE.Mesh(fishGeo, fishMat);
      m.visible = false;
      this.group.add(m);
      this.fish.push({ m, t: 0, dur: 1, x0: 0, z0: 0, dx: 0, dz: 0, h: 1, active: false, splashed: false });
    }

    // Treibgut beim Wrack und in den Ruinen
    const barrel = merge([cyl(0.38, 0.38, 1.0, 10, '#7a5230', {}, 0.08), cyl(0.4, 0.4, 0.07, 10, '#2b2e33', { y: 0.3 }, 0), cyl(0.4, 0.4, 0.07, 10, '#2b2e33', { y: -0.3 }, 0)]);
    const plank = box(2.6, 0.14, 0.45, '#8a6a48', {}, 0.1);
    const crate = merge([box(0.9, 0.9, 0.9, '#a07a4a', {}, 0.06), box(0.95, 0.12, 0.95, '#7a5a34', { y: 0.2 }, 0)]);
    const centers = zone().id === 'bucht' ? [{ x: WRECK.x, z: WRECK.z, r: 16, n: 9 }, ...TOWERS.slice(0, 5).map((t) => ({ x: t.x, z: t.z, r: 14, n: 3 })), ...zone().debris] : zone().debris;
    const kinds = [barrel, plank, crate];
    const lists: { x: number; z: number; ph: number; rot: number; s: number }[][] = [[], [], []];
    for (const c of centers) {
      for (let k = 0; k < c.n; k++) {
        const a = this.R() * Math.PI * 2, r = 5 + this.R() * c.r;
        const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
        if (this.hm.heightAt(x, z) > -1.2) continue;
        lists[Math.floor(this.R() * 3)].push({ x, z, ph: this.R() * 10, rot: this.R() * 6.3, s: 0.8 + this.R() * 0.4 });
      }
    }
    kinds.forEach((geo, i) => {
      if (!lists[i].length) return;
      const im = new THREE.InstancedMesh(geo, flatMat(), lists[i].length);
      im.castShadow = true;
      this.group.add(im);
      this.debris.push({ im, items: lists[i] });
    });
  }

  update(dt: number, t: number, night: number, shipX = 0, shipZ = 0, spray?: Particles) {
    // Glühwürmchen
    const fl = Math.max(0, (night - 0.4) / 0.6);
    this.flyPos.forEach((f, i) => {
      const x = f.x + Math.sin(t * 0.4 * f.sp + f.ph) * 1.6;
      const z = f.z + Math.cos(t * 0.33 * f.sp + f.ph * 1.3) * 1.6;
      const y = f.y + Math.sin(t * 0.9 + f.ph) * 0.6;
      const blink = Math.max(0, Math.sin(t * 1.7 * f.sp + f.ph * 3.0));
      this.flies.set(i, x, y, z, 1.0, 0.85, 0.3, fl * blink * 2.6, 0.9);
    });
    this.flies.commit(fl > 0 ? this.flyPos.length : 0);

    // Fische springen ab und zu in der Nähe des Schiffs
    this.fishTimer -= dt;
    if (this.fishTimer <= 0) {
      this.fishTimer = 1.2 + this.R() * 2.5;
      const f = this.fish.find((ff) => !ff.active);
      if (f) {
        const a = this.R() * Math.PI * 2, r = 18 + this.R() * 26;
        const x0 = shipX + Math.cos(a) * r, z0 = shipZ + Math.sin(a) * r;
        if (this.hm.heightAt(x0, z0) < -2.5) {
          const d = this.R() * Math.PI * 2, len = 2.5 + this.R() * 2;
          Object.assign(f, { t: 0, dur: 0.75 + this.R() * 0.3, x0, z0, dx: Math.sin(d) * len, dz: Math.cos(d) * len, h: 1.1 + this.R() * 0.9, active: true, splashed: false });
          f.m.rotation.set(0, d, 0);
          this.splash(spray, x0, waveHeight(x0, z0, t), z0, 6);
        }
      }
    }
    for (const f of this.fish) {
      if (!f.active) { f.m.visible = false; continue; }
      f.t += dt;
      const k = f.t / f.dur;
      if (k >= 1) {
        f.active = false;
        f.m.visible = false;
        const x = f.x0 + f.dx, z = f.z0 + f.dz;
        this.splash(spray, x, waveHeight(x, z, t), z, 9);
        continue;
      }
      const x = f.x0 + f.dx * k, z = f.z0 + f.dz * k;
      f.m.visible = true;
      f.m.position.set(x, waveHeight(x, z, t) + Math.sin(Math.PI * k) * f.h, z);
      f.m.rotation.x = (k - 0.5) * 1.6;
      f.m.rotation.z = Math.sin(t * 30) * 0.15;
    }

    // Treibgut schaukelt
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (const d of this.debris) {
      d.items.forEach((it, i) => {
        const y = waveHeight(it.x, it.z, t) - 0.12;
        e.set(Math.sin(t * 1.1 + it.ph) * 0.12, it.rot + t * 0.03, Math.PI / 2 * (d === this.debris[0] ? 1 : 0) + Math.cos(t * 0.9 + it.ph) * 0.1);
        q.setFromEuler(e);
        m.compose(new THREE.Vector3(it.x, y, it.z), q, new THREE.Vector3(it.s, it.s, it.s));
        d.im.setMatrixAt(i, m);
      });
      d.im.instanceMatrix.needsUpdate = true;
    }

    if (night > 0 && Math.hypot(shipX - this.flyAt.x, shipZ - this.flyAt.z) > 160) this.placeFlies(shipX, shipZ);
    for (const s of this.gulls) {
      // Möwen begleiten das Schiff über die weite See
      if (Math.abs(s.cx - shipX) > 330 || Math.abs(s.cz - shipZ) > 330) {
        const a = this.R() * Math.PI * 2, d = 200 + this.R() * 90;
        s.cx = shipX + Math.cos(a) * d; s.cz = shipZ + Math.sin(a) * d;
      }
      const a = t * s.sp + s.ph;
      const x = s.cx + Math.cos(a) * s.r, z = s.cz + Math.sin(a) * s.r;
      const y = s.h + Math.sin(t * 0.7 + s.ph) * 1.5;
      s.g.position.set(x, y, z);
      s.g.rotation.y = Math.atan2(-Math.sin(a) * Math.sign(s.sp), Math.cos(a) * Math.sign(s.sp)) ;
      s.g.rotation.z = -Math.sign(s.sp) * 0.25;
      // Flügelschlag mit Gleitphasen; die äusseren Flügel schwingen nach
      const glide = Math.max(0, Math.sin(t * 0.6 + s.ph));
      const ph = t * 6.5 + s.ph;
      const flap = Math.sin(ph) * 0.55 * (1 - glide * 0.85) + 0.08;
      const tip = Math.sin(ph - 0.7) * 0.45 * (1 - glide * 0.85) - 0.05;
      s.wl.rotation.z = flap;
      s.wr.rotation.z = -flap;
      (s.wl.children[1] as THREE.Object3D).rotation.z = tip;
      (s.wr.children[1] as THREE.Object3D).rotation.z = tip;
      s.g.visible = night < 0.6;
    }
    for (const n of this.npcs) {
      n.pos = (n.pos + n.speed * dt) % n.len;
      // Position entlang der Route (mit weicher Kurve)
      const at = (d: number) => {
        d = ((d % n.len) + n.len) % n.len;
        let k = 0;
        while (d > n.seg[k]) { d -= n.seg[k]; k++; }
        const a = n.path[k], b = n.path[(k + 1) % n.path.length];
        return new THREE.Vector2().lerpVectors(a, b, d / n.seg[k]);
      };
      const p = new THREE.Vector2();
      for (let k = -4; k <= 4; k++) p.add(at(n.pos + k * 3));
      p.multiplyScalar(1 / 9);
      const ahead = new THREE.Vector2();
      for (let k = -4; k <= 4; k++) ahead.add(at(n.pos + 4 + k * 3));
      ahead.multiplyScalar(1 / 9);
      const heading = Math.atan2(ahead.x - p.x, ahead.y - p.y);
      n.g.position.set(p.x, waveHeight(p.x, p.y, t) - 0.05, p.y);
      n.g.rotation.set(Math.sin(t * 1.1) * 0.03, heading, Math.sin(t * 1.4 + 1) * 0.05, 'YXZ');
    }
  }

  private splash(spray: Particles | undefined, x: number, y: number, z: number, n: number) {
    if (!spray) return;
    for (let k = 0; k < n; k++) {
      const a = this.R() * Math.PI * 2, sp = 0.8 + this.R() * 1.8;
      spray.emit({ x, y: y + 0.1, z, vx: Math.cos(a) * sp, vy: 2.5 + this.R() * 2.5, vz: Math.sin(a) * sp, grav: 9, drag: 0.8,
        max: 0.7, s0: 0.35, s1: 0.7, r: 1, g: 1, b: 1, a: 0.8, fadeIn: 0.03 });
    }
  }
}

export { ico };
