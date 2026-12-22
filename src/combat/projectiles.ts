// Geschosse: Kanonenkugeln (ballistisch), Brandkugeln, Harpunen, Nesselkugeln der Quallen.
// Getroffen wird, wo die Kugel ankommt – wer rechtzeitig wendet, weicht aus.
import * as THREE from 'three';
import { LIGHTS } from '../gfx/lights';
import { Unit, Faction, DamageKind } from './types';
import { Particles } from '../gfx/particles';
import { flatMat } from '../gfx/materials';
import { merge, cyl, paint } from '../gfx/geo';

export type ShotKind = 'ball' | 'fire' | 'harpoon' | 'spit';

export interface Shot {
  kind: ShotKind;
  faction: Faction;
  owner: Unit;
  p0: THREE.Vector3;
  p1: THREE.Vector3;
  arc: number;
  t: number;
  dur: number;
  dmg: number;
  burn: number;
  dmgKind: DamageKind;
  trailT: number;
  pos: THREE.Vector3;
  rope?: () => THREE.Vector3;
  tint?: string;
  /** nur Darstellung (Mehrspieler: über Treffer entscheidet der Server) */
  visual?: boolean;
  /** startet erst nach dieser Verzögerung (s) */
  delay?: number;
}

export interface Impact { shot: Shot; hit: Unit | null; x: number; y: number; z: number }

const MAX = 80;

export class Projectiles {
  readonly group = new THREE.Group();
  readonly list: Shot[] = [];
  private balls: THREE.InstancedMesh;
  private fireballs: THREE.InstancedMesh;
  private spits: THREE.InstancedMesh;
  /** Einschlagsmarken: wo gegnerische Geschosse gleich landen (zum Ausweichen) */
  private marks: THREE.InstancedMesh;
  private markC = new THREE.Color();
  private harpoons: THREE.Mesh[] = [];
  private ropes: THREE.Line[] = [];
  private stuck: { unit: Unit; from: () => THREE.Vector3; until: number; t: number; ox: number; oz: number; dir: THREE.Vector3 }[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3(1, 1, 1);

  constructor(private smoke: Particles, private sparks: Particles) {
    const ballGeo = new THREE.SphereGeometry(0.26, 10, 8);
    this.balls = new THREE.InstancedMesh(ballGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, metalness: 0.5 }), MAX);
    this.balls.setColorAt(0, new THREE.Color('#25282c'));
    this.fireballs = new THREE.InstancedMesh(ballGeo, new THREE.MeshStandardMaterial({ color: '#ffb060', emissive: '#ff6a1a', emissiveIntensity: 3 }), MAX);
    this.spits = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 12, 10), new THREE.MeshStandardMaterial({ color: '#c8fff8', emissive: '#30ffd8', emissiveIntensity: 2.6, transparent: true, opacity: 0.9 }), MAX);
    for (const im of [this.balls, this.fireballs, this.spits]) { im.count = 0; im.frustumCulled = false; this.group.add(im); }
    const mg = new THREE.RingGeometry(0.78, 1.0, 28).rotateX(-Math.PI / 2);
    this.marks = new THREE.InstancedMesh(mg, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -9000 }), MAX);
    this.marks.setColorAt(0, new THREE.Color('#ff4a2a'));
    this.marks.count = 0; this.marks.frustumCulled = false; this.marks.renderOrder = 39;
    this.group.add(this.marks);
    // Harpunen: Schaft + Spitze, mit Seil
    const hGeo = merge([
      cyl(0.06, 0.06, 2.4, 6, '#6b4a2e', { rx: Math.PI / 2 }, 0),
      paint(new THREE.ConeGeometry(0.18, 0.6, 6), '#9aa3aa', 0).rotateX(Math.PI / 2).translate(0, 0, 1.45),
      cyl(0.12, 0.12, 0.2, 6, '#c9a25a', { z: 1.05, rx: Math.PI / 2 }, 0),
    ]);
    const hMat = flatMat({ metalness: 0.3 });
    for (let k = 0; k < 4; k++) {
      const h = new THREE.Mesh(hGeo, hMat);
      h.visible = false;
      this.harpoons.push(h);
      this.group.add(h);
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
      const rope = new THREE.Line(rg, new THREE.LineBasicMaterial({ color: '#d8c49a' }));
      rope.visible = false;
      rope.frustumCulled = false;
      this.ropes.push(rope);
      this.group.add(rope);
    }
  }

  /** Harpune bleibt im Ziel stecken, solange es festgehalten wird */
  stick(unit: Unit, from: () => THREE.Vector3, dur: number, hitX: number, hitZ: number, dir: THREE.Vector3) {
    this.stuck = this.stuck.filter((s) => s.unit !== unit);
    this.stuck.push({ unit, from, until: dur, t: 0, ox: hitX - unit.x, oz: hitZ - unit.z, dir: dir.clone().normalize() });
  }

  private tints: Record<string, THREE.Color> = {
    iron: new THREE.Color('#25282c'), acid: new THREE.Color('#7ad62a'), lime: new THREE.Color('#f4f0e6'), frost: new THREE.Color('#8fe0ff'),
  };
  private tintColor(t?: string) { return this.tints[t ?? 'iron'] ?? this.tints.iron; }

  fire(spec: Omit<Shot, 't' | 'trailT' | 'pos'>) {
    if (this.list.length >= MAX) return;
    this.list.push({ ...spec, t: 0, trailT: 0, pos: spec.p0.clone() });
  }

  update(dt: number, units: Unit[], onImpact: (i: Impact) => void) {
    let nb = 0, nf = 0, ns = 0, nh = 0, nm = 0;
    let w = 0;
    for (let i = 0; i < this.list.length; i++) {
      const s = this.list[i];
      if (s.delay && s.delay > 0) { s.delay -= dt; this.list[w++] = s; continue; }
      s.t += dt;
      const k = Math.min(1, s.t / s.dur);
      s.pos.lerpVectors(s.p0, s.p1, k);
      s.pos.y += s.arc * 4 * k * (1 - k);
      if (k >= 1) {
        // Einschlag: wer steht jetzt (!) an dieser Stelle?
        const pad = s.kind === 'harpoon' ? 0.9 : s.kind === 'spit' ? 0.7 : 0.45;
        let hit: Unit | null = null;
        if (!s.visual) for (const u of units) {
          if (!u.alive || u.faction === s.faction) continue;
          if (u.hitTest(s.p1.x, s.p1.z, pad)) { hit = u; break; }
        }
        onImpact({ shot: s, hit, x: s.p1.x, y: s.p1.y, z: s.p1.z });
        continue;
      }
      this.list[w++] = s;
      // Einschlagsmarke für gegnerische Kugeln und Nesselspucke: schrumpft bis zum Aufprall
      if (s.faction === 'enemy' && s.kind !== 'harpoon') {
        const sc = (s.kind === 'spit' ? 1.6 : 1.2) * (1.9 - k * 1.1);
        this.m.compose(new THREE.Vector3(s.p1.x, 0.42, s.p1.z), this.q, new THREE.Vector3(sc, 1, sc));
        this.marks.setMatrixAt(nm, this.m);
        this.markC.set(s.kind === 'spit' ? '#3affd8' : '#ff4a2a').multiplyScalar(0.25 + 0.75 * k);
        this.marks.setColorAt(nm, this.markC);
        nm++;
      }
      // Spuren
      s.trailT += dt;
      if (s.trailT > 0.035) {
        s.trailT = 0;
        if (s.kind === 'ball' && s.tint && s.tint !== 'iron') {
          const c = this.tintColor(s.tint);
          this.sparks.emit({ x: s.pos.x, y: s.pos.y, z: s.pos.z, max: 0.4, s0: 0.8, s1: 0.2, r: c.r * 2, g: c.g * 2, b: c.b * 2, a: 1, fadeIn: 0.01 });
        } else if (s.kind === 'ball') this.smoke.emit({ x: s.pos.x, y: s.pos.y, z: s.pos.z, max: 0.6, s0: 0.35, s1: 0.9, r: 0.8, g: 0.8, b: 0.8, a: 0.35, fadeIn: 0.02 });
        else if (s.kind === 'fire') this.sparks.emit({ x: s.pos.x, y: s.pos.y, z: s.pos.z, vy: 0.6, max: 0.35, s0: 0.9, s1: 0.2, r: 2.6, g: 1.1, b: 0.3, a: 1, fadeIn: 0.01 });
        else if (s.kind === 'spit') this.sparks.emit({ x: s.pos.x, y: s.pos.y, z: s.pos.z, max: 0.4, s0: 1.0, s1: 0.2, r: 0.4, g: 2.2, b: 2.0, a: 1, fadeIn: 0.01 });
      }
      // glühende Geschosse beleuchten das Wasser unter sich
      if (s.kind === 'fire') LIGHTS.push(s.pos.x, s.pos.y, s.pos.z, '#ff7a28', 4.2, 17);
      else if (s.kind === 'spit') LIGHTS.push(s.pos.x, s.pos.y, s.pos.z, '#2affd0', 3, 14);
      else if (s.tint && s.tint !== 'iron') { const c = this.tintColor(s.tint); LIGHTS.push(s.pos.x, s.pos.y, s.pos.z, `#${c.getHexString()}`, 2, 12); }
      // Darstellung
      if (s.kind === 'harpoon') {
        const h = this.harpoons[nh], rope = this.ropes[nh];
        nh++;
        if (!h) continue;
        h.visible = true;
        h.position.copy(s.pos);
        const dir = new THREE.Vector3().subVectors(s.p1, s.p0).normalize();
        h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
        rope.visible = true;
        const a = s.rope ? s.rope() : s.p0;
        const arr = rope.geometry.attributes.position.array as Float32Array;
        arr.set([a.x, a.y, a.z, s.pos.x, s.pos.y, s.pos.z]);
        rope.geometry.attributes.position.needsUpdate = true;
        continue;
      }
      const im = s.kind === 'ball' ? this.balls : s.kind === 'fire' ? this.fireballs : this.spits;
      const idx = s.kind === 'ball' ? nb++ : s.kind === 'fire' ? nf++ : ns++;
      this.m.compose(s.pos, this.q, this.s);
      im.setMatrixAt(idx, this.m);
      if (s.kind === 'ball') this.balls.setColorAt(idx, this.tintColor(s.tint));
    }
    this.list.length = w;
    this.balls.count = nb; this.fireballs.count = nf; this.spits.count = ns;
    this.marks.count = nm;
    this.marks.instanceMatrix.needsUpdate = true;
    if (this.marks.instanceColor) this.marks.instanceColor.needsUpdate = true;
    for (const im of [this.balls, this.fireballs, this.spits]) im.instanceMatrix.needsUpdate = true;
    if (this.balls.instanceColor) this.balls.instanceColor.needsUpdate = true;
    // steckende Harpunen mit gespanntem Seil
    this.stuck = this.stuck.filter((st) => (st.t += dt) < st.until && st.unit.alive);
    for (const st of this.stuck) {
      const h = this.harpoons[nh], rope = this.ropes[nh];
      nh++;
      if (!h) break;
      const tip = new THREE.Vector3(st.unit.x + st.ox * 0.6, st.unit.aimY + 0.3, st.unit.z + st.oz * 0.6);
      const a = st.from();
      const dir = new THREE.Vector3().subVectors(tip, a).normalize();
      h.visible = true;
      h.position.copy(tip).addScaledVector(dir, -0.6);
      h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      rope.visible = true;
      // Seil hängt leicht durch und zittert
      const arr = rope.geometry.attributes.position.array as Float32Array;
      arr.set([a.x, a.y, a.z, h.position.x, h.position.y, h.position.z]);
      rope.geometry.attributes.position.needsUpdate = true;
    }
    for (let k = nh; k < this.harpoons.length; k++) { this.harpoons[k].visible = false; this.ropes[k].visible = false; }
  }
}

/** Zielpunkt mit Vorhalt: wo wird das Ziel sein, wenn die Kugel ankommt? */
export function leadAim(sx: number, sz: number, target: Unit, speed: number) {
  let tx = target.x, tz = target.z, t = 0;
  for (let i = 0; i < 3; i++) {
    t = Math.hypot(tx - sx, tz - sz) / speed;
    tx = target.x + target.vx * t;
    tz = target.z + target.vz * t;
  }
  return { x: tx, z: tz, t };
}
