// Kampfeinheiten: Spielerschiff, Schlammaal, Leuchtqualle, Plünderer.
import * as THREE from 'three';
import { Unit, newId } from './types';
import { Ship, RAIDER_LOOK } from '../world/ship';
import type { ShipKey } from '../game/progress';
import { Heightmap } from '../world/heightmap';
import { Particles } from '../gfx/particles';
import { Wake } from '../gfx/wake';
import { waveHeight } from '../gfx/waves';
import { flatMat, addWorldFX } from '../gfx/materials';
import { LIGHTS } from '../gfx/lights';
import { merge, paint, place, ico } from '../gfx/geo';
import { clamp } from '../config';
import { besidePoint } from '../shared/rules';
import { Mark, BARRAGE, barrageMarks, bossFx } from '../shared/attacks';
import { Rank, RANK_MOD, rankName, LEGENDS, SHINY_TINT, skinOf } from '../shared/collect';
import { zone } from '../world/zones';
import { buildKraken, ARM_ANGLE, ARM_REST, TEN_REST } from './krakenmodel';

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Nachladezustand der beiden Breitseiten */
export class Broadside {
  reload = { port: 0, star: 0 };
  constructor(public reloadTime: number, public range: number, public arcSin = 0.66) {}
  /** Liegt das Ziel in einer Breitseite? side +1 = Backbord (lokal +x), -1 = Steuerbord */
  aim(ship: Ship, tx: number, tz: number) {
    const { lx, lz } = ship.toLocal(tx, tz);
    const dist = Math.hypot(lx, lz);
    const side = lx >= 0 ? 1 : -1;
    const inArc = dist > 0.1 && Math.abs(lz) / dist <= this.arcSin;
    return { side, inArc, inRange: dist <= this.range, dist };
  }
  ready(side: number) { return (side > 0 ? this.reload.port : this.reload.star) <= 0; }
  fired(side: number) { if (side > 0) this.reload.port = this.reloadTime; else this.reload.star = this.reloadTime; }
  progress(side: number) { return 1 - clamp((side > 0 ? this.reload.port : this.reload.star) / this.reloadTime, 0, 1); }
  update(dt: number) { this.reload.port = Math.max(0, this.reload.port - dt); this.reload.star = Math.max(0, this.reload.star - dt); }
}

/** Spielerschiff als Kampfeinheit */
export class PlayerUnit implements Unit {
  readonly id = newId();
  readonly name = 'Flutwerk';
  readonly faction = 'player' as const;
  level = 1;
  radius = 4;
  aimY = 1.3;
  isCreature = false;
  hooked = 0;
  corroded = 0;
  chilled = 0;
  readonly broadside = new Broadside(3.0, 40);
  constructor(readonly ship: Ship) {}
  get x() { return this.ship.x; } set x(v) { this.ship.x = v; }
  get z() { return this.ship.z; } set z(v) { this.ship.z = v; }
  get vx() { return this.ship.velX; } set vx(_v) { /* aus Kurs und Fahrt */ }
  get vz() { return this.ship.velZ; } set vz(_v) { /* aus Kurs und Fahrt */ }
  get hp() { return this.ship.hp; } set hp(v) { this.ship.hp = v; }
  get maxHp() { return this.ship.maxHp; } set maxHp(v) { this.ship.maxHp = v; }
  get alive() { return this.ship.alive; } set alive(v) { this.ship.alive = v; }
  get burning() { return this.ship.burning; } set burning(v) { this.ship.burning = v; }
  get object3d() { return this.ship.group; }
  hitTest(x: number, z: number, pad: number) { return this.ship.hitTest(x, z, pad); }
}

export interface EnemyCtx {
  player: PlayerUnit;
  hm: Heightmap;
  t: number;
  night: number;
  safe: (x: number, z: number) => boolean;
  spray: Particles;
  smoke: Particles;
  sparks: Particles;
  bite: (from: Enemy, dmg: number) => void;
  spit: (from: Enemy, tx: number, tz: number, acid?: boolean) => void;
  broadside: (from: Raider, side: number) => void;
  /** Angriff mit Ansage: Markierung zeigen, beim Einschlag treffen */
  mark: (from: Enemy, m: Mark, dmg: number) => void;
  lamps: number;
}

export abstract class Enemy implements Unit {
  readonly id = newId();
  readonly faction = 'enemy' as const;
  abstract name: string;
  abstract readonly kind: 'serpent' | 'jelly' | 'raider' | 'crab' | 'worm' | 'kraken' | 'ray' | 'drake';
  /** Stärke des Seegebiets (Stufen-Aufschlag, Faktoren für Leben, Schaden, Beute) */
  tier = { lvl: 0, hp: 1, dmg: 1, reward: 1 };
  /** weit weg vom Spieler: wird nicht gerechnet */
  asleep = false;
  level = 1;
  /** Elite: stärker, grösser, mehr Beute */
  elite = false;
  /** Seltenheit: normal, Elite, schillernd, Legende */
  rank: Rank = 'normal';
  get shiny() { return this.rank === 'shiny'; }
  get legend() { return this.rank === 'legend'; }
  /** Sichtung schon gemeldet? */
  announced = false;
  /** Material, das für schillernde Varianten und Legenden eingefärbt wird */
  protected tintMat: THREE.MeshStandardMaterial | null = null;
  private baseColor: THREE.Color | null = null;
  private baseEmissive: THREE.Color | null = null;
  /** Geisterschiff (seltene Nachtbegegnung) */
  ghost = false;
  /** Zwischenboss */
  boss = false;
  /** Goldgaleone (Event Goldflotte) */
  galleon = false;
  calledHelp = false;
  noRespawn = false;
  dmgMul = 1;
  /** Warnzeichen vor einem Angriff (>0 = gleich passiert etwas) */
  warn = 0;
  /** Trefferblitz (Sekunden) */
  flashT = 0;
  /** Mehrspieler: vom Server gesteuert (keine eigene KI) */
  puppet = false;
  foeId = 0;
  /** Server-Flags: Aal schnappt zu, Plünderer feuert an Steuerbord */
  netLunge = false;
  netSide = 1;
  hitFlash() { this.flashT = 0.16; }
  protected base = { hp: 100, xp: 40, gold: [10, 20] as [number, number], level: 1, name: '' };
  x: number; z: number;
  vx = 0; vz = 0;
  hp = 100; maxHp = 100;
  alive = true;
  radius = 2.5;
  aimY = 0.6;
  isCreature = true;
  burning = 0;
  hooked = 0;
  corroded = 0;
  chilled = 0;
  heading = Math.random() * Math.PI * 2;
  aggro = false;
  deathT = 0;
  respawnT = 0;
  xp = 40;
  gold: [number, number] = [10, 20];
  readonly object3d = new THREE.Group();
  constructor(readonly spawnX: number, readonly spawnZ: number) { this.x = spawnX; this.z = spawnZ; }
  abstract update(dt: number, ctx: EnemyCtx): void;
  hitTest(x: number, z: number, pad: number) { return Math.hypot(x - this.x, z - this.z) <= this.radius + pad; }
  kill() { this.alive = false; this.deathT = 0; this.aggro = false; this.burning = 0; this.hooked = 0; this.corroded = 0; this.chilled = 0; }
  revive() { this.alive = true; this.hp = this.maxHp; this.x = this.spawnX; this.z = this.spawnZ; this.deathT = 0; this.warn = 0; this.object3d.visible = true; }
  /** Mehrspieler: an der vom Server gemeldeten Stelle wieder auftauchen */
  netRevive(x: number, z: number, h: number) { this.revive(); this.x = x; this.z = z; this.heading = h; }
  /** Grundwerte merken (einmal nach dem Aufbau) */
  protected remember() { this.base = { hp: this.maxHp, xp: this.xp, gold: [...this.gold] as [number, number], level: this.level, name: this.name }; }
  /** Abart des Seegebiets (Frostqualle, Tiefseeassel …): Name und Färbung – vor setRank aufrufen */
  applySkin(zoneId: string) {
    const sk = skinOf(zoneId, this.kind);
    if (!sk) return;
    this.name = sk.name; this.base.name = sk.name;
    const tm = this.tintMat;
    if (tm && !this.baseColor) tm.color.multiply(new THREE.Color(sk.tint));
  }
  /** Elite an- oder abschalten: mehr Leben, mehr Schaden, mehr Beute */
  setElite(on: boolean) { this.setRank(on ? 'elite' : 'normal'); }
  /** Seltenheit setzen: Werte, Name, Grösse und Farbe */
  setRank(r: Rank) {
    this.rank = r;
    this.elite = r === 'elite';
    this.announced = false;
    const b = this.base, t = this.tier, m = RANK_MOD[r];
    this.maxHp = Math.round(b.hp * t.hp * m.hp);
    this.hp = this.maxHp;
    this.xp = Math.round(b.xp * t.reward * m.xp);
    this.gold = [b.gold[0] * t.reward * m.gold, b.gold[1] * t.reward * m.gold];
    this.level = b.level + t.lvl + m.lvl;
    this.dmgMul = t.dmg * m.dmg;
    this.name = r === 'normal' ? b.name : rankName(this.kind, r, zone().id);
    this.applySize(m.size);
    const tm = this.tintMat;
    if (tm) {
      if (!this.baseColor) { this.baseColor = tm.color.clone(); this.baseEmissive = tm.emissive.clone(); }
      tm.color.copy(this.baseColor);
      if (r === 'shiny') tm.color.multiply(new THREE.Color(SHINY_TINT[this.kind] ?? '#ffffff'));
      else if (r === 'legend') tm.color.set(LEGENDS[zone().id]?.tint ?? '#ffffff');
      tm.emissive.copy(this.baseEmissive!);
    }
  }
  /** Schimmern der seltenen Varianten (nach update aufrufen) */
  look(t: number) {
    const tm = this.tintMat;
    if (!tm || !this.alive || (this.rank !== 'shiny' && this.rank !== 'legend')) return;
    if (this.rank === 'shiny') tm.emissive.setHSL((t * 0.25 + this.id * 0.13) % 1, 0.9, 0.55);
    else tm.emissive.set(LEGENDS[zone().id]?.glow ?? '#ffffff');
    tm.emissiveIntensity = Math.max(tm.emissiveIntensity, (this.rank === 'legend' ? 0.45 : 0.35) + Math.sin(t * 3 + this.id) * 0.12);
  }
  protected applySize(_k: number) { /* je Gegnerart */ }

  /** Wahrnehmung: greift an, wenn der Spieler nahe und nicht im Hafen ist */
  protected sense(ctx: EnemyCtx, range: number, leash: number) {
    const p = ctx.player;
    const d = Math.hypot(p.x - this.x, p.z - this.z);
    const home = Math.hypot(this.x - this.spawnX, this.z - this.spawnZ);
    if (!this.aggro) { if (p.alive && d < range && !ctx.safe(p.x, p.z)) this.aggro = true; }
    else if (!p.alive || ctx.safe(p.x, p.z) || d > range * 2.2 || home > leash) this.aggro = false;
    return d;
  }

  /** Lenken mit begrenzter Wenderate; weicht Land aus */
  protected steer(dt: number, tx: number, tz: number, speed: number, turn: number, ctx: EnemyCtx) {
    const want = Math.atan2(tx - this.x, tz - this.z);
    this.heading += clamp(wrap(want - this.heading) * 2.5, -turn, turn) * dt;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    if (ctx.hm.heightAt(this.x + fx * 5, this.z + fz * 5) > -1.4) { this.heading += turn * dt * 1.5; speed *= 0.4; }
    if (this.hooked > 0) speed *= 0.4;
    if (this.chilled > 0) speed *= 0.5;
    this.vx = Math.sin(this.heading) * speed;
    this.vz = Math.cos(this.heading) * speed;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
  }
}

// ---------------------------------------------------------------------------
// Schlammaal: lange Seeschlange, die mit Buckeln durchs Wasser zieht und zubeisst
export class Serpent extends Enemy {
  name = 'Schlammaal';
  readonly kind: 'serpent' | 'worm';
  private segs: THREE.Object3D[] = [];
  private pts: THREE.Vector3[] = [];
  private biteCd = 0;
  private lunge = 0;
  private dash = 0;
  private dashCd = 2;
  private wander = Math.random() * 6;
  private eyes: THREE.MeshStandardMaterial;
  private mat!: THREE.MeshStandardMaterial;

  /** Säurewurm: hält Abstand und spuckt Säure statt zu sprinten */
  private worm: boolean;
  private spitCd = 2;
  constructor(x: number, z: number, worm = false) {
    super(x, z);
    this.worm = worm;
    this.kind = worm ? 'worm' : 'serpent';
    this.name = worm ? 'Säurewurm' : 'Schlammaal';
    this.level = worm ? 5 : 2;
    this.hp = this.maxHp = worm ? 520 : 420;
    this.radius = 2.4;
    this.xp = worm ? 95 : 60;
    this.gold = worm ? [35, 60] : [25, 45];
    this.remember();
    // Farben: Schlammaal grün mit Orange, Säurewurm giftig gelbgrün mit violetten Stacheln
    const c = worm ? { a: '#9aa82a', b: '#b4c23a', head: '#7a8a1e', spike: '#8a3ab0', eye: '#7fff4a' } : { a: '#4c7356', b: '#557d5e', head: '#3f6148', spike: '#d9752f', eye: '#ffcc33' };
    const mat = flatMat();
    const N = 14;
    for (let i = 0; i < N; i++) {
      const r = i === 0 ? 1.0 : 0.95 - (i / N) * 0.6;
      const parts: THREE.BufferGeometry[] = [];
      if (i === 0) {
        parts.push(place(paint(new THREE.SphereGeometry(1, 8, 6), c.a, 0.08), { s: [0.85, 0.65, 1.45] }));
        parts.push(place(paint(new THREE.ConeGeometry(0.55, 1.1, 6), c.head, 0.08), { z: 1.6, y: -0.05, rx: Math.PI / 2, s: [1, 1, 0.6] }));
        for (const sgn of [-1, 1]) {
          for (let k = 0; k < 3; k++) parts.push(place(paint(new THREE.ConeGeometry(0.07, 0.3, 4), '#f2ead8', 0), { x: sgn * 0.32, y: -0.25, z: 1.2 + k * 0.28, rx: Math.PI }));
          parts.push(place(paint(new THREE.ConeGeometry(0.16, 0.6, 5), c.spike, 0), { x: sgn * 0.6, y: 0.35, z: -0.4, rz: -sgn * 0.9, rx: -0.4 }));
        }
      } else {
        parts.push(place(paint(new THREE.SphereGeometry(1, 8, 6), i % 2 ? c.a : c.b, 0.08), { s: [r, r * 0.8, r * 1.35] }));
        if (i % 2 === 1 && i < N - 2) parts.push(place(paint(new THREE.ConeGeometry(r * 0.35, r * (worm ? 1.6 : 1.2), 5), c.spike, 0.05), { y: r * 0.85, rx: -0.5 }));
      }
      this.mat = mat;
      this.tintMat = mat;
      const seg = new THREE.Mesh(merge(parts), mat);
      seg.castShadow = true;
      this.object3d.add(seg);
      this.segs.push(seg);
      this.pts.push(new THREE.Vector3(x, 0, z - i * 1.15));
    }
    // leuchtende Augen
    this.eyes = new THREE.MeshStandardMaterial({ color: '#ffe680', emissive: '#ffcc33', emissiveIntensity: 1.5 });
    for (const sgn of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), this.eyes);
      e.position.set(sgn * 0.42, 0.32, 0.75);
      this.segs[0].add(e);
    }
  }

  hitTest(x: number, z: number, pad: number) {
    for (let i = 0; i < this.pts.length; i += 2) {
      const r = i === 0 ? 1.3 : 1.15 - (i / this.pts.length) * 0.6;
      if (Math.hypot(x - this.pts[i].x, z - this.pts[i].z) <= r + pad) return true;
    }
    return false;
  }

  revive() {
    super.revive();
    this.windup = 0;
    this.pts.forEach((p, i) => p.set(this.x, 0, this.z - i * 1.15));
  }
  netRevive(x: number, z: number, h: number) { super.netRevive(x, z, h); this.pts.forEach((p, i) => p.set(x - Math.sin(h) * i * 1.15, 0, z - Math.cos(h) * i * 1.15)); }
  private size = 1;
  private windup = 0;
  protected applySize(k: number) { this.size = k; this.segs.forEach((s) => s.scale.setScalar(k)); this.radius = 2.4 * k; }

  update(dt: number, ctx: EnemyCtx) {
    const t = ctx.t;
    this.eyes.emissiveIntensity = 1.2 + ctx.lamps * 2 + this.warn * 4;
    this.eyes.emissive.set(this.warn > 0 ? (this.worm ? '#d0ff20' : '#ff3a1a') : this.worm ? '#7fff4a' : '#ffcc33');
    this.flashT = Math.max(0, this.flashT - dt);
    this.mat.emissive.setRGB(1, 0.9, 0.75); this.mat.emissiveIntensity = (this.flashT / 0.16) ** 2 * 0.9;
    if (!this.alive) {
      this.deathT += dt;
      this.segs.forEach((s, i) => { s.position.y -= dt * (1.2 + i * 0.05); s.rotation.z += dt * 0.6; });
      if (this.deathT > 3.5) this.object3d.visible = false;
      return;
    }
    this.biteCd -= dt;
    this.hooked = Math.max(0, this.hooked - dt);
    this.lunge = Math.max(0, this.lunge - dt);
    if (this.puppet) {
      // Position kommt vom Server; nur Aufbäumen und Zuschnappen darstellen
      this.windup = this.warn > 0 ? 0.3 : 0;
      if (this.netLunge && this.lunge <= 0) this.lunge = 0.5;
    } else {
    const d = this.sense(ctx, 34, 95);
    if (this.aggro) {
      const p = ctx.player;
      if (this.worm) {
        // Säurewurm: Abstand 13–22 m halten, seitlich kreisen, Säure spucken (vorher glüht er auf)
        const ax = p.x - this.x, az = p.z - this.z, l = Math.hypot(ax, az) || 1;
        let tx: number, tz: number;
        if (d < 13) { tx = this.x - (ax / l) * 12; tz = this.z - (az / l) * 12; }
        else if (d > 22) { tx = p.x; tz = p.z; }
        else { tx = this.x - (az / l) * 12; tz = this.z + (ax / l) * 12; }
        this.steer(dt, tx, tz, 8 * (this.elite ? 1.08 : 1), 1.8, ctx);
        this.spitCd -= dt;
        this.warn = this.spitCd < 0.6 && d < 30 ? 1 : 0;
        if (this.spitCd <= 0 && d < 30 && p.alive) { this.spitCd = 2.4 + Math.random() * 0.8; this.lunge = 0.4; ctx.spit(this, p.x, p.z, true); }
        if (this.biteCd <= 0 && p.alive && p.hitTest(this.x, this.z, 2.4)) { this.biteCd = 1.8; this.lunge = 0.5; ctx.bite(this, 40 * this.dmgMul); }
      } else {
      // Sprint: auf kurze Distanz bäumt sich der Aal kurz auf (Warnung) und schiesst dann vor
      this.dashCd -= dt;
      if (this.dashCd <= 0 && this.windup <= 0 && this.dash <= 0 && d < 17 && d > 5) { this.windup = 0.65; this.dashCd = 4.5 + Math.random() * 2; }
      if (this.windup > 0) {
        this.windup -= dt;
        if (this.windup <= 0) this.dash = 1.1;
      }
      this.warn = this.windup > 0 ? 1 : 0;
      this.dash = Math.max(0, this.dash - dt);
      const spd = this.windup > 0 ? 3 : this.dash > 0 ? 21 : 10.5;
      this.steer(dt, p.x + p.vx * 0.4, p.z + p.vz * 0.4, spd * (this.elite ? 1.08 : 1), this.dash > 0 ? 2.6 : this.windup > 0 ? 3.2 : 1.9, ctx);
      if (this.dash > 0 && Math.random() < dt * 30) ctx.spray.emit({ x: this.x, y: 0.3, z: this.z, vy: 2.5, vx: (Math.random() - 0.5) * 3, vz: (Math.random() - 0.5) * 3, grav: 8, max: 0.6, s0: 0.5, s1: 1.1, r: 1, g: 1, b: 1, a: 0.8, fadeIn: 0.03 });
      if (this.biteCd <= 0 && p.alive && p.hitTest(this.x, this.z, 2.4)) {
        this.biteCd = 1.8;
        this.lunge = 0.5;
        ctx.bite(this, 45 * this.dmgMul);
      }
      }
    } else {
      // gemächlich im Kreis um den Heimatort schwimmen
      this.wander += dt * 0.22;
      const home = Math.hypot(this.x - this.spawnX, this.z - this.spawnZ);
      const tx = this.spawnX + Math.cos(this.wander) * 16, tz = this.spawnZ + Math.sin(this.wander) * 16;
      this.steer(dt, tx, tz, home > 40 ? 9 : 5.5, 1.4, ctx);
      if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * 15);
    }
    void d;
    }
    // Körper folgt dem Kopf wie eine Kette
    this.pts[0].set(this.x, 0, this.z);
    for (let i = 1; i < this.pts.length; i++) {
      const a = this.pts[i - 1], b = this.pts[i];
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
      b.x = a.x + (dx / l) * 1.15;
      b.z = a.z + (dz / l) * 1.15;
    }
    for (let i = 0; i < this.segs.length; i++) {
      const p = this.pts[i], s = this.segs[i];
      const prev = i === 0 ? new THREE.Vector3(p.x + Math.sin(this.heading), 0, p.z + Math.cos(this.heading)) : this.pts[i - 1];
      const hump = Math.sin(t * 3.2 - i * 0.75) * 0.55 - 0.3;
      const rear = this.windup > 0 ? 1 : 0;
      const lift = (i === 0 ? 0.35 + this.lunge * 2.2 + rear * 1.6 : i < 3 ? this.lunge * (3 - i) * 0.5 + rear * (3 - i) * 0.45 : 0) * this.size;
      s.position.set(p.x, waveHeight(p.x, p.z, t) + hump + lift, p.z);
      s.rotation.set(i === 0 ? -this.lunge * 1.2 - rear * 0.7 + (rear ? Math.sin(t * 30) * 0.06 : 0) : Math.cos(t * 3.2 - i * 0.75) * 0.35, Math.atan2(prev.x - p.x, prev.z - p.z), 0);
      // Gischt, wo der Körper die Oberfläche durchbricht
      if (Math.random() < dt * 1.2 && hump > 0.05) {
        ctx.spray.emit({ x: p.x, y: 0.2, z: p.z, vy: 1.2, vx: (Math.random() - 0.5), vz: (Math.random() - 0.5), grav: 5, max: 0.6, s0: 0.4, s1: 0.9, r: 1, g: 1, b: 1, a: 0.6, fadeIn: 0.05 });
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Leuchtqualle: treibt an der Oberfläche, hält Abstand und spuckt Nesselkugeln
export class Jelly extends Enemy {
  name = 'Leuchtqualle';
  readonly kind = 'jelly' as const;
  private bell: THREE.Mesh;
  private core: THREE.Mesh;
  private bellMat: THREE.MeshStandardMaterial;
  private shotCd = 1 + Math.random() * 2;
  private ph = Math.random() * 10;

  constructor(x: number, z: number) {
    super(x, z);
    this.level = 1;
    this.hp = this.maxHp = 260;
    this.radius = 2.4;
    this.xp = 40;
    this.gold = [15, 30];
    this.aimY = 0.8;
    this.remember();
    this.bellMat = addWorldFX(new THREE.MeshStandardMaterial({ color: '#f3a6d6', emissive: '#ff4ab0', emissiveIntensity: 0.35, transparent: true, opacity: 0.8, roughness: 0.18, depthWrite: false }), { jelly: true });
    this.tintMat = this.bellMat;
    this.bell = new THREE.Mesh(new THREE.SphereGeometry(2.1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), this.bellMat);
    this.bell.scale.y = 0.75;
    this.object3d.add(this.bell);
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 1), new THREE.MeshStandardMaterial({ color: '#ffe0f4', emissive: '#ff6ac8', emissiveIntensity: 1.2, flatShading: true }));
    this.core.position.y = 0.55;
    this.object3d.add(this.core);
    // Fransen am Rand
    const frills: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      frills.push(place(paint(new THREE.ConeGeometry(0.22, 0.9, 4), k % 2 ? '#e88ac4' : '#f6b8de', 0), { x: Math.cos(a) * 1.95, y: -0.15, z: Math.sin(a) * 1.95, rx: Math.PI, rz: Math.cos(a) * 0.4, ry: -a }));
    }
    frills.push(ico(0.35, '#ffd0ee', { y: 1.45 }, 0, 0));
    const fr = new THREE.Mesh(merge(frills), flatMat({ emissive: '#ff6ac0', emissiveIntensity: 0.3 }));
    this.object3d.add(fr);
  }

  private size = 1;
  protected applySize(k: number) { this.size = k; this.radius = 2.4 * k; }

  update(dt: number, ctx: EnemyCtx) {
    const t = ctx.t;
    this.flashT = Math.max(0, this.flashT - dt);
    this.bellMat.emissiveIntensity = 0.4 + ctx.lamps * 0.75 + (this.flashT / 0.16) ** 2 * 2.5;
    if (!this.alive) {
      this.deathT += dt;
      const k = Math.max(0, 1 - this.deathT / 1.6);
      this.object3d.scale.set(1 + (1 - k) * 0.4, k, 1 + (1 - k) * 0.4);
      this.object3d.position.y -= dt * 0.8;
      if (this.deathT > 2) this.object3d.visible = false;
      return;
    }
    this.object3d.scale.setScalar(this.size);
    this.hooked = Math.max(0, this.hooked - dt);
    this.shotCd -= dt;
    if (!this.puppet) {
    const d = this.sense(ctx, 30, 70);
    const p = ctx.player;
    if (this.aggro) {
      // Abstand halten: zu nah → weg, zu weit → hin, sonst seitlich treiben
      const ax = p.x - this.x, az = p.z - this.z, l = Math.hypot(ax, az) || 1;
      let tx: number, tz: number;
      if (d < 16) { tx = this.x - (ax / l) * 10; tz = this.z - (az / l) * 10; }
      else if (d > 26) { tx = p.x; tz = p.z; }
      else { tx = this.x - (az / l) * 10; tz = this.z + (ax / l) * 10; }
      this.steer(dt, tx, tz, 4.8, 1.5, ctx);
      // kurz vor dem Spucken glüht der Kern auf (Warnung)
      this.warn = this.shotCd < 0.55 && d < 32 && p.alive ? 1 : 0;
      if (this.shotCd <= 0 && d < 32 && p.alive) {
        this.shotCd = (2.6 + Math.random() * 0.8) * (this.elite ? 0.8 : 1);
        ctx.spit(this, p.x, p.z);
      }
    } else {
      this.warn = 0;
      this.ph += dt * 0.15;
      this.steer(dt, this.spawnX + Math.cos(this.ph) * 10, this.spawnZ + Math.sin(this.ph * 1.3) * 10, 2, 0.8, ctx);
      if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * 12);
    }
    }
    // Pulsieren
    const pulse = Math.sin(t * 2.4 + this.ph);
    this.bell.scale.set(1 + pulse * 0.08, 0.75 - pulse * 0.08, 1 + pulse * 0.08);
    this.core.rotation.y += dt * (0.8 + this.warn * 8);
    this.core.scale.setScalar(1 + this.warn * (0.25 + Math.sin(t * 40) * 0.08));
    (this.core.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.9 + ctx.lamps * 0.8 + this.warn * 4;
    LIGHTS.push(this.x, 2.2, this.z, `#${this.bellMat.emissive.getHexString()}`, (0.5 + ctx.lamps * 2.4 + this.warn * 3) * this.size, 15 * this.size);
    this.object3d.position.set(this.x, waveHeight(this.x, this.z, t) - 0.3, this.z);
    this.object3d.rotation.y = this.heading;
  }
}

// ---------------------------------------------------------------------------
// Rostkrebs: gepanzerter Riesenkrebs der Rostsee – langsam, zäh, kneift zu. Säure zersetzt den Panzer.
export class Crab extends Enemy {
  name = 'Rostkrebs';
  readonly kind = 'crab' as const;
  private legs: THREE.Object3D[] = [];
  private claws: THREE.Object3D[] = [];
  private bodyMat: THREE.MeshStandardMaterial;
  private windup = 0;
  private pinchCd = 0;
  private dashT = 0;
  private dashCd = 2;
  private wander = Math.random() * 6;
  private size = 1;

  constructor(x: number, z: number) {
    super(x, z);
    this.level = 4;
    this.hp = this.maxHp = 900;
    this.radius = 2.8;
    this.xp = 110;
    this.gold = [40, 70];
    this.aimY = 0.9;
    this.remember();
    this.bodyMat = flatMat();
    this.tintMat = this.bodyMat;
    const shell = [
      place(paint(new THREE.SphereGeometry(1.7, 10, 7), '#a8482a', 0.12), { y: 0.55, s: [1.25, 0.55, 1] }),
      place(paint(new THREE.SphereGeometry(1.2, 8, 6), '#c25a32', 0.1), { y: 0.95, s: [1.1, 0.4, 0.8] }),
    ];
    // Rostflecken und Nieten auf dem Panzer
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      shell.push(place(paint(new THREE.SphereGeometry(0.22, 5, 4), k % 2 ? '#6a3a24' : '#d8a070', 0.1), { x: Math.cos(a) * 1.3, y: 0.95, z: Math.sin(a) * 0.9, s: [1, 0.5, 1] }));
    }
    for (const sgn of [-1, 1]) {
      shell.push(place(paint(new THREE.CylinderGeometry(0.07, 0.07, 0.6, 5), '#6a3a24', 0), { x: sgn * 0.45, y: 1.3, z: 1.2 }));
      shell.push(place(paint(new THREE.SphereGeometry(0.16, 6, 5), '#ffd84a', 0), { x: sgn * 0.45, y: 1.62, z: 1.2 }));
    }
    const body = new THREE.Mesh(merge(shell), this.bodyMat);
    body.castShadow = true;
    this.object3d.add(body);
    // Beine (drei pro Seite)
    const legGeo = merge([place(paint(new THREE.CylinderGeometry(0.1, 0.08, 1.6, 5), '#8a3a22', 0.1), { y: -0.8 })]);
    for (const sgn of [-1, 1]) for (let k = 0; k < 3; k++) {
      const leg = new THREE.Mesh(legGeo, this.bodyMat);
      leg.position.set(sgn * 1.6, 0.6, -0.6 + k * 0.6);
      leg.rotation.z = sgn * 1.0;
      this.object3d.add(leg);
      this.legs.push(leg);
    }
    // Scheren
    const clawGeo = merge([
      place(paint(new THREE.CylinderGeometry(0.18, 0.22, 1.2, 6), '#a8482a', 0.1), { z: 0.6, rx: Math.PI / 2 }),
      place(paint(new THREE.SphereGeometry(0.55, 8, 6), '#c25a32', 0.1), { z: 1.35, s: [1, 0.7, 1.3] }),
      place(paint(new THREE.ConeGeometry(0.2, 0.9, 5), '#e8c8a0', 0.05), { z: 2.0, x: 0.18, rx: Math.PI / 2 }),
      place(paint(new THREE.ConeGeometry(0.16, 0.7, 5), '#e8c8a0', 0.05), { z: 1.9, x: -0.2, rx: Math.PI / 2, ry: 0.3 }),
    ]);
    for (const sgn of [-1, 1]) {
      const claw = new THREE.Mesh(clawGeo, this.bodyMat);
      claw.position.set(sgn * 1.2, 0.8, 1.1);
      claw.rotation.y = sgn * 0.35;
      claw.castShadow = true;
      this.object3d.add(claw);
      this.claws.push(claw);
    }
  }
  protected applySize(k: number) { this.size = k; this.radius = 2.8 * k; }

  update(dt: number, ctx: EnemyCtx) {
    const t = ctx.t;
    this.flashT = Math.max(0, this.flashT - dt);
    this.bodyMat.emissive.setRGB(1, 0.85, 0.7); this.bodyMat.emissiveIntensity = (this.flashT / 0.16) ** 2 * 0.9;
    if (!this.alive) {
      this.deathT += dt;
      this.object3d.rotation.z = Math.min(Math.PI, this.deathT * 2);
      this.object3d.position.y -= dt * 1.2;
      if (this.deathT > 2.5) this.object3d.visible = false;
      return;
    }
    this.object3d.rotation.z = 0;
    this.hooked = Math.max(0, this.hooked - dt);
    this.pinchCd -= dt;
    if (!this.puppet) {
      const d = this.sense(ctx, 30, 80);
      const p = ctx.player;
      if (this.aggro) {
        // anpirschen, auf kurze Distanz vorschnellen; nah dran hebt er die Scheren (Warnung) und kneift zu
        this.dashCd -= dt; this.dashT = Math.max(0, this.dashT - dt);
        if (this.dashCd <= 0 && d < 22 && d > 7 && this.windup <= 0) { this.dashT = 0.9; this.dashCd = 4.5; }
        // nah dran: an die Bordwand (seitlich) statt auf das Deck – dort kneift er und ist für Breitseiten erreichbar
        const g = d < 16 ? besidePoint(p.x + p.vx * 0.4, p.z + p.vz * 0.4, p.ship.heading, this.x, this.z, 5) : { x: p.x + p.vx * 0.4, z: p.z + p.vz * 0.4 };
        this.steer(dt, g.x, g.z, (this.windup > 0 ? 2 : this.dashT > 0 ? 19 : 8.5) * (this.elite ? 1.08 : 1), this.dashT > 0 ? 2.2 : 1.3, ctx);
        const close = p.alive && p.hitTest(this.x, this.z, 3.2 * this.size);
        if (this.windup <= 0 && this.pinchCd <= 0 && close) this.windup = 0.5;
        if (this.windup > 0) {
          this.windup -= dt;
          if (this.windup <= 0) { this.pinchCd = 1.6; if (p.alive && p.hitTest(this.x, this.z, 3.4 * this.size)) ctx.bite(this, 55 * this.dmgMul); }
        }
        this.warn = this.windup > 0 ? 1 : 0;
        void d;
      } else {
        this.warn = 0; this.windup = 0;
        this.wander += dt * 0.12;
        this.steer(dt, this.spawnX + Math.cos(this.wander) * 12, this.spawnZ + Math.sin(this.wander * 1.4) * 12, 2.5, 1, ctx);
        if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * 20);
      }
    }
    // Beine trippeln, Scheren schnappen
    const sp = Math.min(1, Math.hypot(this.vx, this.vz) / 4);
    this.legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 12 + i * 1.7) * 0.35 * (0.3 + sp); });
    const raise = this.warn > 0 ? 1 : 0;
    this.claws.forEach((c, i) => { c.rotation.x = -raise * 0.7 + Math.sin(t * 3 + i) * 0.08; c.scale.setScalar(1 + raise * 0.1); });
    this.object3d.scale.setScalar(this.size);
    this.object3d.position.set(this.x, waveHeight(this.x, this.z, t) - 0.45, this.z);
    this.object3d.rotation.y = this.heading;
  }
}

// ---------------------------------------------------------------------------
// Plünderer: Schrottschiff mit roten Segeln, umkreist dich und feuert Breitseiten
export class Raider extends Enemy {
  name = 'Plünderer';
  readonly kind = 'raider' as const;
  readonly ship: Ship;
  readonly wake = new Wake(60);
  readonly broadside = new Broadside(3.8, 36);
  private patrol = Math.random() * 6;
  private sunk = false;

  private windup = 0;
  private windSide = 1;
  private fuseT = 0;
  /** Goldgaleone: Kurs (Wegpunkte) */
  route: { x: number; z: number }[] | null = null;
  routeI = 1;
  private stuck = 0;
  /** Begleitschiff: kreist um dieses Schiff statt um den eigenen Startpunkt */
  follow: Enemy | null = null;

  constructor(x: number, z: number, design: ShipKey = 'kutter', variant: 'normal' | 'ghost' | 'boss' | 'gold' = 'normal') {
    const ghost = variant === 'ghost';
    super(x, z);
    this.ship = new Ship(x, z, Math.random() * 6, RAIDER_LOOK, design);
    this.level = 3;
    this.isCreature = false;
    this.radius = 4;
    this.aimY = 1.3;
    this.xp = 120;
    this.gold = [60, 100];
    this.hp = this.maxHp = this.ship.maxHp;
    if (ghost) {
      // Nebelfahrer: seltenes Geisterschiff in der Nacht
      this.ghost = true; this.noRespawn = true;
      this.name = 'Nebelfahrer';
      this.level = 6;
      this.hp = this.maxHp = 2200;
      this.xp = 420;
      this.gold = [180, 260];
      this.dmgMul = 1.3;
      this.broadside.reloadTime = 3.0;
      this.broadside.range = 40;
      this.ship.maxSpeed = 15;
    }
    if (variant === 'boss') {
      // Kapitän Rostzahn: Anführer der Plünderer auf einer erbeuteten Fregatte
      this.boss = true;
      this.name = 'Kapitän Rostzahn';
      this.level = 8;
      this.hp = this.maxHp = 4200;
      this.xp = 900;
      this.gold = [450, 650];
      this.dmgMul = 1.5;
      this.broadside.reloadTime = 2.6;
      this.broadside.range = 42;
      this.ship.maxSpeed = 13;
    }
    if (variant === 'gold') {
      // Goldgaleone: schwer, langsam, voller Gold – fährt einmal rund ums Seegebiet
      this.galleon = true; this.noRespawn = true; this.calledHelp = false;
      this.name = 'Goldgaleone';
      this.level = 10;
      this.hp = this.maxHp = 9000;
      this.xp = 1200;
      this.gold = [600, 900];
      this.dmgMul = 1.4;
      this.broadside.reloadTime = 3.2;
      this.broadside.range = 44;
      this.ship.maxSpeed = 7.5;
      this.ship.setSails({ top: '#fff0b8', bottom: '#e6b43c', stripe: 'rgba(120,60,10,0.85)', patch: ['#ffe490', '#f0c860'] });
    }
    this.object3d.add(this.ship.group);
    this.ship.onSunk = () => { this.sunk = true; };
    this.remember();
  }
  protected applySize(k: number) { this.ship.group.scale.setScalar(k); }

  private barrageCd = 4;
  /** Bosse: Sperrfeuer auf deinen Kurs, unter halbem Rumpf dichter und öfter */
  private barrage(dt: number, ctx: EnemyCtx) {
    const p = ctx.player;
    if (!this.aggro) { this.barrageCd = 4; return; }
    this.barrageCd -= dt;
    if (this.barrageCd > 0 || !p.alive || Math.hypot(p.x - this.x, p.z - this.z) > BARRAGE.reach) return;
    const rage = this.hp < this.maxHp * 0.5;
    this.barrageCd = BARRAGE.cd * (rage ? 0.7 : 1) + Math.random() * 2;
    for (const m of barrageMarks(p, Math.random, rage, bossFx(zone().id))) ctx.mark(this, m, BARRAGE.dmg * this.dmgMul);
  }

  /** Wahrnehmung ohne Heimatleine (Goldgaleone, Begleitschiffe) */
  private senseFree(ctx: EnemyCtx, range: number, drop: number) {
    const p = ctx.player, d = Math.hypot(p.x - this.x, p.z - this.z);
    if (!this.aggro) { if (p.alive && d < range && !ctx.safe(p.x, p.z)) this.aggro = true; }
    else if (!p.alive || ctx.safe(p.x, p.z) || d > drop) this.aggro = false;
    return d;
  }

  /** Goldgaleone: fährt stur ihren Kurs und feuert Breitseiten auf alle, die ihr zu nahe kommen */
  private cruise(dt: number, ctx: EnemyCtx) {
    const s = this.ship, p = ctx.player, route = this.route!;
    const w = route[this.routeI];
    s.holding = false;
    if (w) {
      if (Math.hypot(w.x - s.x, w.z - s.z) < 20) this.routeI++;
      s.setTarget(w.x, w.z);
    }
    this.senseFree(ctx, 46, 90);
    if (this.aggro) {
      if (this.windup > 0) {
        this.windup -= dt;
        if ((this.fuseT += dt) > 0.05) {
          this.fuseT = 0;
          for (const m of s.muzzles(this.windSide)) ctx.sparks.emit({ x: m.x, y: m.y + 0.2, z: m.z, vy: 1.5, vx: (Math.random() - 0.5), vz: (Math.random() - 0.5), max: 0.35, s0: 0.9, s1: 0.2, r: 3, g: 1.2, b: 0.3, a: 1, fadeIn: 0.02 });
        }
        if (this.windup <= 0) {
          const again = this.broadside.aim(s, p.x, p.z);
          if (p.alive && again.side === this.windSide && again.inArc && again.inRange) ctx.broadside(this, this.windSide);
          this.broadside.fired(this.windSide);
        }
      } else {
        const aim = this.broadside.aim(s, p.x, p.z);
        if (p.alive && aim.inArc && aim.inRange && this.broadside.ready(aim.side)) { this.windup = 0.8; this.windSide = aim.side; }
      }
    } else this.windup = 0;
    this.warn = this.windup > 0 ? 1 : 0;
    if (this.hooked > 0) s.speed = Math.min(s.speed, s.maxSpeed * 0.45);
    if (this.chilled > 0) s.speed = Math.min(s.speed, s.maxSpeed * 0.5);
    // festgefahren? Weiter zum nächsten Wegpunkt
    if (s.speed < 1) { if ((this.stuck += dt) > 5) { this.stuck = 0; this.routeI++; } } else this.stuck = 0;
  }
  /** Kurs zu Ende gefahren: die Galeone entkommt */
  get escaped() { return !!this.route && this.routeI >= this.route.length; }

  hitTest(x: number, z: number, pad: number) { return this.ship.hitTest(x, z, pad); }
  hitFlash() { this.ship.hitFlash(); }
  kill() { super.kill(); this.ship.damage(this.ship.hp + 1); this.sunk = false; this.ship.onSunk = () => { this.sunk = true; }; }
  revive() {
    super.revive();
    this.windup = 0;
    this.calledHelp = false;
    this.ship.respawn(this.spawnX, this.spawnZ, Math.random() * 6);
    this.ship.onSunk = () => { this.sunk = true; };
  }
  netRevive(x: number, z: number, h: number) { super.netRevive(x, z, h); this.ship.respawn(x, z, h); }

  update(dt: number, ctx: EnemyCtx) {
    const s = this.ship;
    this.broadside.update(dt);
    this.hooked = Math.max(0, this.hooked - dt);
    s.burning = this.burning;
    s.puppet = this.puppet;
    if (this.puppet) {
      // Position vom Server: aufs Schiff übertragen; Lunten glimmen, wenn gleich gefeuert wird
      s.x = this.x; s.z = this.z; s.heading = this.heading; s.speed = Math.hypot(this.vx, this.vz);
      s.maxSpeed = Math.max(12.5, s.speed);
      if (this.alive && this.warn > 0 && (this.fuseT += dt) > 0.05) {
        this.fuseT = 0;
        for (const m of s.muzzles(this.netSide)) ctx.sparks.emit({ x: m.x, y: m.y + 0.2, z: m.z, vy: 1.5, vx: (Math.random() - 0.5), vz: (Math.random() - 0.5), max: 0.35, s0: 0.9, s1: 0.2, r: 3, g: 1.2, b: 0.3, a: 1, fadeIn: 0.02 });
      }
    } else if (this.alive && this.route) {
      this.cruise(dt, ctx);
    } else if (this.alive) {
      // Begleitschiff weit zurück (Insel im Weg) und ausser Sicht: hinter der Galeone wieder einreihen
      const g = this.follow;
      if (g?.alive && !this.aggro && Math.hypot(g.x - s.x, g.z - s.z) > 160 && Math.hypot(ctx.player.x - s.x, ctx.player.z - s.z) > 180 && Math.hypot(ctx.player.x - g.x, ctx.player.z - g.z) > 180) {
        s.respawn(g.x - Math.sin(g.heading) * 34, g.z - Math.cos(g.heading) * 34, g.heading);
      }
      const d = this.follow ? this.senseFree(ctx, 46, 100) : this.sense(ctx, this.boss ? 62 : 46, this.boss ? 150 : 110);
      if (this.boss && this.level >= BARRAGE.level) this.barrage(dt, ctx);
      const p = ctx.player;
      s.holding = true;
      if (this.aggro) {
        // Gefechtskurs: anfahren, dann quer zum Gegner halten (Breitseite zeigen)
        const ax = p.x - s.x, az = p.z - s.z, l = Math.hypot(ax, az) || 1;
        let dx: number, dz: number;
        if (d > 30) { dx = ax / l; dz = az / l; }
        else {
          // senkrecht zur Verbindungslinie – die Richtung, die näher am aktuellen Kurs liegt
          let px = -az / l, pz = ax / l;
          if (px * s.forwardX + pz * s.forwardZ < 0) { px = -px; pz = -pz; }
          const corr = d < 18 ? -0.6 : d > 26 ? 0.5 : 0;
          dx = px + (ax / l) * corr; dz = pz + (az / l) * corr;
        }
        s.setTarget(s.x + dx * 25, s.z + dz * 25);
        // Breitseite mit Vorwarnung: Lunten glimmen, dann feuern – wer rechtzeitig wendet, entkommt
        const aim = this.broadside.aim(s, p.x, p.z);
        if (this.windup > 0) {
          this.windup -= dt;
          this.fuseT += dt;
          if (this.fuseT > 0.05) {
            this.fuseT = 0;
            for (const m of s.muzzles(this.windSide)) ctx.sparks.emit({ x: m.x, y: m.y + 0.2, z: m.z, vy: 1.5, vx: (Math.random() - 0.5), vz: (Math.random() - 0.5), max: 0.35, s0: 0.9, s1: 0.2, r: 3, g: 1.2, b: 0.3, a: 1, fadeIn: 0.02 });
          }
          if (this.windup <= 0) {
            const again = this.broadside.aim(s, p.x, p.z);
            if (p.alive && again.side === this.windSide && again.inArc && again.inRange) ctx.broadside(this, this.windSide);
            this.broadside.fired(this.windSide);
          }
        } else if (p.alive && aim.inArc && aim.inRange && this.broadside.ready(aim.side)) {
          this.windup = this.ghost ? 0.5 : 0.7;
          this.windSide = aim.side;
        }
        this.warn = this.windup > 0 ? 1 : 0;
      } else {
        this.warn = 0; this.windup = 0;
        this.patrol += dt * (this.follow ? 0.25 : 0.05);
        const f = this.follow?.alive ? this.follow : null;
        s.setTarget((f ? f.x : this.spawnX) + Math.cos(this.patrol) * (f ? 24 : 40), (f ? f.z : this.spawnZ) + Math.sin(this.patrol) * (f ? 24 : 40));
        s.holding = false;
        if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * 20);
      }
      if (this.hooked > 0) s.speed = Math.min(s.speed, s.maxSpeed * 0.45);
      if (this.chilled > 0) s.speed = Math.min(s.speed, s.maxSpeed * 0.5);
    }
    s.hp = this.hp;
    s.maxHp = this.maxHp;
    s.update(dt, ctx.t, ctx.hm, ctx.lamps, ctx.smoke, ctx.spray);
    if (!this.puppet) { this.x = s.x; this.z = s.z; this.vx = s.velX; this.vz = s.velZ; this.heading = s.heading; }
    this.wake.update(dt, s.x, s.z, s.heading, this.alive ? s.speed / s.maxSpeed : 0, s.sternOffset);
    if (!this.alive) {
      this.deathT += dt;
      if (this.sunk) this.object3d.visible = false;
    }
  }
}

// ---------------------------------------------------------------------------
// Tiefenkalmar: Weltboss der Events. Bleibt an seinem Platz, spuckt Tinte und schlägt mit den Armen auf alles in der Nähe.
export class Kraken extends Enemy {
  name = 'Tiefenkalmar';
  readonly kind = 'kraken' as const;
  private m = buildKraken();
  private inkCd = 2;
  private slamCd = 4;
  private windup = 0;
  private ph = Math.random() * 10;
  private size = 1;
  /** Ausholen (0–1) und Zeit seit dem Schlag */
  private lift = 0;
  private slamT = 9;
  private lead = 0;
  constructor(x: number, z: number) {
    super(x, z);
    this.boss = true; this.noRespawn = true; this.calledHelp = true;
    this.level = 14;
    this.hp = this.maxHp = 22000;
    this.radius = 6.5;
    this.aimY = 2;
    this.xp = 3200;
    this.gold = [1400, 2000];
    this.dmgMul = 1.4;
    this.remember();
    this.tintMat = this.m.skin;
    this.object3d.add(this.m.root);
    this.pose(0);
  }
  protected applySize(k: number) { this.size = k; this.radius = 6.5 * k; }
  hitTest(x: number, z: number, pad: number) { return Math.hypot(x - this.x, z - this.z) <= this.radius + pad; }

  update(dt: number, ctx: EnemyCtx) {
    const t = ctx.t, m = this.m;
    this.flashT = Math.max(0, this.flashT - dt);
    m.skin.emissive.setRGB(1, 0.85, 1); m.skin.emissiveIntensity = (this.flashT / 0.16) ** 2 * 0.6;
    if (!this.alive) {
      // Arme erschlaffen, Licht geht aus, der Mantel kippt und versinkt
      this.deathT += dt; this.warn = 0; this.lift = Math.max(0, this.lift - dt);
      const k = Math.min(1, this.deathT / 1.6);
      m.glow.color.setScalar(Math.max(0, 1 - k) * (0.6 + 0.4 * Math.sin(t * 40))); m.eye.emissiveIntensity = 1.2 * (1 - k);
      this.object3d.position.y -= dt * (1 + this.deathT * 1.4);
      this.object3d.rotation.x = Math.min(0.5, this.deathT * 0.16); this.object3d.rotation.z = Math.min(0.5, this.deathT * 0.2);
      this.pose(t, k);
      if (this.deathT > 5.5) this.object3d.visible = false;
      return;
    }
    this.object3d.scale.setScalar(this.size);
    this.inkCd -= dt; this.slamCd -= dt;
    const p = ctx.player;
    const d = Math.hypot(p.x - this.x, p.z - this.z);
    if (!this.puppet) {
      this.sense(ctx, 52, 140);
      if (this.aggro && p.alive) {
        // langsam zum Spieler drehen, kaum fahren
        this.steer(dt, p.x, p.z, d > 30 ? 2.5 : 0.4, 0.6, ctx);
        if (this.windup > 0) {
          this.windup -= dt;
          if (this.windup <= 0) {
            this.warn = 0;
            if (Math.hypot(p.x - this.x, p.z - this.z) < 20 * this.size) ctx.bite(this, Math.round(95 * this.dmgMul));
          }
        } else if (this.slamCd <= 0 && d < 22) { this.windup = 1.0; this.warn = 1; this.slamCd = 5 + Math.random() * 2; }
        if (this.inkCd <= 0 && d < 48) {
          this.inkCd = 2.2 + Math.random() * 0.8;
          for (let k = 0; k < 3; k++) ctx.spit(this, p.x, p.z);
        }
      } else {
        this.warn = 0; this.windup = 0;
        this.ph += dt * 0.1;
        this.steer(dt, this.spawnX + Math.cos(this.ph) * 6, this.spawnZ + Math.sin(this.ph) * 6, 1, 0.4, ctx);
        if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * 60);
      }
    }
    // Schlag: alle Arme gehen hoch, dann klatschen sie auf das Wasser (auch wenn der Server steuert)
    const warn = this.warn > 0;
    if (warn && !this.warned) this.lead = Math.atan2(p.x - this.x, p.z - this.z) - this.heading;
    if (!warn && this.warned && this.lift > 0.5) { this.slamT = 0; this.splash(ctx); }
    this.warned = warn;
    this.lift = clamp(this.lift + dt * (warn ? 1.5 : this.slamT < 9 ? -9 : -1.5), 0, 1);
    this.slamT += dt;
    const beat = 0.5 + 0.5 * Math.sin(t * 1.7 + this.ph), hot = this.lift;
    m.glow.color.setRGB(1 + beat * 0.45 + hot * 2, (0.8 + beat * 0.35) * (1 - hot * 0.75), (0.85 + beat * 0.4) * (1 - hot * 0.75)).multiplyScalar(0.8 + ctx.night * 0.35);
    m.eye.emissiveIntensity = 0.35 + ctx.lamps * 1.2 + hot * 3;
    m.eye.emissive.set(warn ? '#ff3a1a' : '#ffb400');
    this.pose(t);
    this.object3d.position.set(this.x, waveHeight(this.x, this.z, t) - 0.6 + Math.sin(t * 0.9 + this.ph) * 0.18, this.z);
    this.object3d.rotation.y = this.heading;
  }
  private warned = false;
  /** Gischt, wo die Arme aufschlagen */
  private splash(ctx: EnemyCtx) {
    const w = this.size;
    for (const ang of ARM_ANGLE) for (let k = 0; k < 7; k++) {
      const h = this.heading + ang + (Math.random() - 0.5) * 0.3, r = (5 + Math.random() * 12) * w;
      ctx.spray.emit({ x: this.x + Math.sin(h) * r, y: 0.3, z: this.z + Math.cos(h) * r, vx: Math.sin(h) * 3, vz: Math.cos(h) * 3, vy: 4 + Math.random() * 6, grav: 9, max: 0.8 + Math.random() * 0.3, s0: 0.8, s1: 1.9, r: 1, g: 1, b: 1, a: 0.8, fadeIn: 0.02 });
    }
  }
  /** Haltung: Wellen durch die Arme, Atmen des Mantels, Ausholen und Schlag; limp = erschlafft (0–1) */
  private pose(t: number, limp = 0) {
    const m = this.m, live = 1 - limp, up = this.lift * this.lift * (3 - 2 * this.lift);
    // nach dem Schlag liegen die Arme kurz gestreckt auf dem Wasser und rollen sich wieder ein
    const flat = this.slamT < 9 ? Math.min(1, this.slamT / 0.13) * (1 - clamp((this.slamT - 0.55) / 1.3, 0, 1)) : 0;
    m.arms.forEach((chain, a) => {
      const near = 0.8 + 0.2 * Math.cos(ARM_ANGLE[a] - this.lead), u = Math.min(1, up * (0.9 + near * 0.3));
      chain.forEach((b, i) => {
        const wave = Math.sin(t * 1.5 + a * 0.9 - i * 0.55) * (0.05 + i * 0.012) * live;
        // ausgeholt: steil nach oben, Spitze nach hinten gebogen
        const high = i === 0 ? -0.62 : i < 4 ? -0.13 : 0.05 + i * 0.03;
        let x = ARM_REST[i] * (1 - limp * 0.85) + wave;
        x += (high - x) * u;
        x += ((i === 0 ? 0.03 : 0.001) - x) * flat;
        b.rotation.x = x;
        b.rotation.y = (i === 0 ? ARM_ANGLE[a] : 0) + Math.sin(t * 0.9 + a * 1.7 + i * 0.5) * (i ? 0.05 : 0.07) * live * (1 - flat);
      });
    });
    m.tents.forEach((chain, a) => {
      const sd = a ? -1 : 1;
      chain.forEach((b, i) => {
        const wave = Math.sin(t * 1.2 + a * 2.2 - i * 0.6);
        b.rotation.x = TEN_REST[i] * live + wave * 0.035 * live - up * (i < 2 ? 0.34 : 0.1) + flat * (i === 0 ? 0.03 : 0);
        b.rotation.y = (i === 0 ? sd * 0.36 : sd * (i < 4 ? 0.05 : -0.06)) + Math.sin(t * 0.8 + a * 1.4 - i * 0.5) * 0.06 * live;
      });
    });
    // Mantel: atmet durch den Trichter, schwankt träge, holt mit aus
    const breath = Math.sin(t * 1.7 + this.ph);
    m.spine.forEach((b, i) => {
      if (!i) return;
      b.rotation.x = Math.sin(t * 0.7 + this.ph - i * 0.5) * 0.03 * live - up * 0.07 + flat * 0.11 - limp * 0.12;
      b.rotation.z = Math.sin(t * 0.55 + this.ph * 1.3 - i * 0.6) * 0.035 * live - 0.02;
    });
    m.spine[1].scale.set(1 + breath * 0.022 * live, 1, 1 + breath * 0.022 * live);
    m.fins.forEach((b, i) => { const s = i ? -1 : 1; b.rotation.z = s * (Math.sin(t * 1.9 + this.ph) * 0.12 * live - limp * 0.5); b.rotation.x = Math.sin(t * 1.9 + this.ph - 0.8) * 0.1 * live; });
  }
}
