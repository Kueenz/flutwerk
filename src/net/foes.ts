// Gegner der gemeinsamen Welt: der Server rechnet, hier werden sie als Marionetten dargestellt (weich interpoliert).
import { Enemy, Serpent, Jelly, Raider, Crab, Kraken } from '../combat/units';
import { Ray, Drake } from '../combat/beasts';
import type { Rank } from '../shared/collect';
import { Particles } from '../gfx/particles';
import { FOE_KIND, DESIGN_LIST, FoeFlag } from '../shared/protocol';
import { Net } from './net';
import { zone } from '../world/zones';

interface Entry { e: Enemy; buf: { t: number; x: number; z: number; h: number; s: number }[]; seen: number; flags: number }

export class NetFoes {
  private map = new Map<number, Entry>();
  /** hat sich die Liste geändert (neue oder entfernte Gegner)? */
  changed = false;
  private lastSnap = 0;
  /** neuer Gegner aufgetaucht (z. B. Goldgaleone: Nebelhorn) */
  onNew?: (e: Enemy) => void;

  constructor(private net: Net, private fx: { sparks: Particles }) {}

  get(id: number) { return this.map.get(id)?.e; }
  list() { return [...this.map.values()].map((x) => x.e); }

  /** Schnappschuss vom Server übernehmen */
  apply(rows: number[][], time: number) {
    this.lastSnap = time;
    for (const r of rows) {
      const [id, kc, x, z, h, s, hp, mhp, flags, level, dc] = r;
      let en = this.map.get(id);
      if (!en) {
        const kind = FOE_KIND[kc] ?? 'jelly', design = DESIGN_LIST[dc] ?? 'kutter';
        const variant = flags & FoeFlag.ghost ? 'ghost' : flags & FoeFlag.galleon ? 'gold' : flags & FoeFlag.boss ? 'boss' : 'normal';
        const e = kind === 'kraken' ? new Kraken(x, z) : kind === 'jelly' ? new Jelly(x, z) : kind === 'serpent' || kind === 'worm' ? new Serpent(x, z, kind === 'worm') : kind === 'crab' ? new Crab(x, z) : kind === 'ray' ? new Ray(x, z) : kind === 'drake' ? new Drake(x, z) : new Raider(x, z, design, variant);
        e.puppet = true; e.foeId = id; e.heading = h; e.x = x; e.z = z;
        if (e instanceof Raider) { e.ship.fire = this.fx.sparks; e.ship.x = x; e.ship.z = z; e.ship.heading = h; }
        if (e instanceof Serpent || e instanceof Drake) e.netRevive(x, z, h);
        const zn = zone();
        if (!(flags & (FoeFlag.ghost | FoeFlag.boss | FoeFlag.galleon | FoeFlag.escort))) e.applySkin(zn.id);
        if (flags & FoeFlag.boss && zn.boss && kind !== 'kraken') e.name = zn.boss.name;
        if (flags & FoeFlag.escort) { e.name = this.escortName(); e.noRespawn = true; }
        en = { e, buf: [], seen: time, flags: -1 };
        this.map.set(id, en);
        this.changed = true;
        if (flags & FoeFlag.alive) this.onNew?.(e);
      }
      const e = en.e;
      en.seen = time;
      en.buf.push({ t: time, x, z, h, s });
      if (en.buf.length > 30) en.buf.splice(0, en.buf.length - 30);
      // Status-Flags
      const RK = FoeFlag.elite | FoeFlag.shiny | FoeFlag.legend;
      if ((en.flags === -1 || (flags & RK) !== (en.flags & RK)) && e.kind !== 'kraken' && !(flags & (FoeFlag.ghost | FoeFlag.boss | FoeFlag.galleon))) {
        const rank: Rank = flags & FoeFlag.legend ? 'legend' : flags & FoeFlag.shiny ? 'shiny' : flags & FoeFlag.elite ? 'elite' : 'normal';
        e.setRank(rank);
      }
      if (flags & FoeFlag.escort && en.flags === -1) e.name = this.escortName();
      e.maxHp = mhp; e.hp = hp; e.level = level;
      e.warn = flags & FoeFlag.warn ? 1 : 0;
      e.netLunge = !!(flags & FoeFlag.lunge);
      e.netSide = flags & FoeFlag.starboard ? -1 : 1;
      e.aggro = e.warn > 0 || hp < mhp;
      const alive = !!(flags & FoeFlag.alive);
      if (e.alive && !alive) e.kill();
      else if (!e.alive && alive) { e.netRevive(x, z, h); en.buf = [{ t: time, x, z, h, s }]; }
      en.flags = flags;
    }
    // vom Server entfernte Gegner (Geist, Maate) nach der Untergangs-Animation wegräumen
    // (ferne Gegner kommen nur einmal pro Sekunde – deshalb grosszügig warten)
    for (const [id, en] of this.map) {
      if (en.seen < time - 3500 && (!en.e.alive ? en.e.deathT > 4 : true)) { this.map.delete(id); this.changed = true; }
    }
  }

  /** Begleitschiffe: der Goldgaleone oder des Zonen-Bosses */
  private escortName() {
    if ([...this.map.values()].some((x) => x.e.galleon && x.e.alive)) return 'Geleitschiff';
    return zone().id === 'bucht' ? 'Rostzahns Maat' : 'Leibwache';
  }

  /** Positionen zum Darstellungszeitpunkt setzen */
  update(dt: number) {
    const t = this.net.serverNow() - 140;
    for (const en of this.map.values()) {
      const b = en.buf;
      if (!b.length || !en.e.alive) continue;
      let s = b[b.length - 1];
      if (t <= b[0].t) s = b[0];
      else for (let i = b.length - 1; i >= 1; i--) {
        if (b[i - 1].t <= t) {
          const a = b[i - 1], c = b[i];
          if (t >= c.t) { const ex = Math.min(0.25, (t - c.t) / 1000); s = { t, x: c.x + Math.sin(c.h) * c.s * ex, z: c.z + Math.cos(c.h) * c.s * ex, h: c.h, s: c.s }; }
          else {
            const k = (t - a.t) / Math.max(1, c.t - a.t), dh = Math.atan2(Math.sin(c.h - a.h), Math.cos(c.h - a.h));
            s = { t, x: a.x + (c.x - a.x) * k, z: a.z + (c.z - a.z) * k, h: a.h + dh * k, s: a.s + (c.s - a.s) * k };
          }
          break;
        }
      }
      const e = en.e;
      e.vx = Math.sin(s.h) * s.s; e.vz = Math.cos(s.h) * s.s;
      e.x = s.x; e.z = s.z; e.heading = s.h;
    }
    void dt;
  }

  clear() { this.map.clear(); this.changed = true; this.lastSnap = 0; }
}
