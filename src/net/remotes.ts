// Andere Spieler: 3D-Schiff als Marionette (Position vom Server, weich interpoliert), Kielwasser, Namensschild.
import * as THREE from 'three';
import { Ship, PLAYER_LOOK } from '../world/ship';
import { Wake } from '../gfx/wake';
import { Particles } from '../gfx/particles';
import { Heightmap } from '../world/heightmap';
import { Unit, newId } from '../combat/types';
import { SAILS } from '../game/progress';
import { inSafe, PVP_MIN_LEVEL } from '../shared/rules';
import { Net, Remote } from './net';
import { RANKS } from '../shared/pvp';

/** Ein anderer Spieler als Kampfeinheit (zum Anvisieren) */
export class RemoteUnit implements Unit {
  readonly id = newId();
  readonly faction = 'rival' as const;
  readonly isCreature = false;
  name = '';
  level = 1;
  x = 0; z = 0; vx = 0; vz = 0;
  hp = 1; maxHp = 1;
  alive = true;
  radius = 4;
  aimY = 1.3;
  burning = 0; hooked = 0; corroded = 0; chilled = 0;
  heading = 0;
  readonly ship: Ship;
  readonly wake = new Wake(60);
  plate!: { el: HTMLElement; bar: HTMLElement; key: string };
  private sail = '';
  constructor(readonly netId: number, design: Remote['info']['ship']) {
    this.ship = new Ship(0, 0, 0, PLAYER_LOOK, design);
    this.ship.puppet = true;
  }
  get object3d() { return this.ship.group; }
  hitTest(x: number, z: number, pad: number) { return this.ship.hitTest(x, z, pad); }
  /** Pvp möglich? (beide ausserhalb des Hafens, beide ab Mindeststufe) */
  protected(myLevel: number) { return inSafe(this.x, this.z) || this.level < PVP_MIN_LEVEL || myLevel < PVP_MIN_LEVEL; }
  applyInfo(r: Remote) {
    this.name = r.info.name;
    this.level = r.info.level;
    if (this.ship.designKey !== r.info.ship) this.ship.setDesign(r.info.ship);
    if (this.sail !== r.info.sail) { this.sail = r.info.sail; this.ship.setSails(SAILS[r.info.sail] ?? SAILS.klassisch); }
  }
}

export class Remotes {
  readonly group = new THREE.Group();
  readonly units = new Map<number, RemoteUnit>();
  private layer: HTMLElement;
  private v = new THREE.Vector3();
  /** PvP-Zustand eines Spielers für das Namensschild: Kopfgeld (gesucht), Rache offen */
  pvpOf?: (netId: number) => { wanted: number; nemesis: boolean };

  constructor(private net: Net, private fx: { smoke: Particles; spray: Particles; sparks: Particles }) {
    this.layer = document.getElementById('plates')!;
  }

  list() { return [...this.units.values()].filter((u) => u.alive); }
  byNet(id: number) { return this.units.get(id); }

  update(dt: number, t: number, hm: Heightmap, lamps: number, camera: THREE.Camera, myLevel: number, targetId: number | null) {
    // neue Spieler anlegen, gegangene entfernen
    for (const r of this.net.remotes.values()) {
      if (!this.units.has(r.id) && r.buf.length) {
        const u = new RemoteUnit(r.id, r.info.ship);
        u.ship.fire = this.fx.sparks;
        u.applyInfo(r);
        const el = document.createElement('div');
        el.className = 'plate plate-rival';
        el.innerHTML = '<span class="pl-n"></span><span class="pl-bar"><i></i></span>';
        this.layer.appendChild(el);
        u.plate = { el, bar: el.querySelector('i') as HTMLElement, key: '' };
        this.units.set(r.id, u);
        this.group.add(u.ship.group, u.wake.mesh);
      }
    }
    for (const [id, u] of this.units) {
      const r = this.net.remotes.get(id);
      if (!r) { this.remove(id); continue; }
      u.applyInfo(r);
      const s = this.net.sample(r);
      if (s) {
        const px = u.x, pz = u.z;
        u.x = s.x; u.z = s.z; u.heading = s.h;
        u.vx = dt > 0 ? (u.x - px) / dt : 0; u.vz = dt > 0 ? (u.z - pz) / dt : 0;
        if (Math.hypot(u.vx, u.vz) > 40) { u.vx = Math.sin(s.h) * s.s; u.vz = Math.cos(s.h) * s.s; }
        u.ship.x = s.x; u.ship.z = s.z; u.ship.heading = s.h; u.ship.speed = s.s;
        u.ship.maxSpeed = Math.max(12, s.s);
      }
      u.hp = r.hp; u.maxHp = r.mhp;
      // Untergang und Wiederauftauchen
      if (u.alive && !r.alive) { u.alive = false; u.ship.damage(u.ship.hp + 1e6); }
      else if (!u.alive && r.alive) { u.alive = true; u.ship.respawn(u.x, u.z, u.heading); }
      u.ship.hp = Math.max(1, r.hp); u.ship.maxHp = r.mhp;
      u.ship.update(dt, t, hm, lamps, this.fx.smoke, this.fx.spray);
      u.wake.update(dt, u.ship.x, u.ship.z, u.ship.heading, u.alive ? Math.min(1, u.ship.speed / 17) : 0, u.ship.sternOffset);
      this.plate(u, r, camera, myLevel, targetId === u.id);
    }
  }

  private plate(u: RemoteUnit, r: Remote, camera: THREE.Camera, myLevel: number, targeted: boolean) {
    const pl = u.plate;
    const prot = u.protected(myLevel);
    const pv = this.pvpOf?.(u.netId) ?? { wanted: 0, nemesis: false };
    const rank = r.info.rank ?? 0;
    const key = `${r.info.level}|${r.info.name}|${r.info.tag}|${prot}|${rank}|${pv.wanted}|${pv.nemesis}`;
    if (pl.key !== key) {
      pl.key = key;
      const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
      const rk = RANKS[rank];
      (pl.el.querySelector('.pl-n') as HTMLElement).innerHTML = `${prot ? '<i class="pl-shield" title="Geschützt (Hafen oder Neulingsschutz)">⛨</i>' : ''}<b>${r.info.level}</b> ${esc(r.info.name)}${r.info.tag ? ` <em>[${esc(r.info.tag)}]</em>` : ''}`
        + `<span class="pl-sub">${rank > 0 && rk ? `<i class="pl-rank" style="color:${rk.color}">${rk.name}</i>` : ''}${pv.wanted ? `<i class="pl-wanted">GESUCHT · ${pv.wanted} G</i>` : ''}${pv.nemesis ? '<i class="pl-rev">⚔ Rache +50 %</i>' : ''}</span>`;
      pl.el.classList.toggle('wanted', pv.wanted > 0);
      pl.el.classList.toggle('nemesis', pv.nemesis);
    }
    if (!u.alive) { pl.el.hidden = true; return; }
    this.v.set(u.x, 12.5, u.z).project(camera);
    if (this.v.z > 1 || Math.abs(this.v.x) > 1.1 || Math.abs(this.v.y) > 1.1) { pl.el.hidden = true; return; }
    pl.el.hidden = false;
    pl.el.style.transform = `translate(${(this.v.x * 0.5 + 0.5) * innerWidth}px, ${(-this.v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`;
    pl.bar.style.width = `${Math.max(0, u.hp / Math.max(1, u.maxHp)) * 100}%`;
    pl.el.classList.toggle('targeted', targeted);
  }

  remove(id: number) {
    const u = this.units.get(id);
    if (!u) return;
    this.group.remove(u.ship.group, u.wake.mesh);
    u.plate.el.remove();
    this.units.delete(id);
  }
  clear() { for (const id of [...this.units.keys()]) this.remove(id); }
}
