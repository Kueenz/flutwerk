// Gemeinsame Welt auf dem Server: Gegner mit KI, Tageszeit, Sturm, Nebelfahrer, Zwischenboss.
// Gleiches Verhalten wie im Einzelspieler (src/combat/units.ts), aber ohne Grafik.
import { Heightmap } from '../src/world/heightmap';
import { ZoneDef, tierAt } from '../src/world/zones';
import { HALF } from '../src/config';
import { ShipKind, SHIP_DIMS, CANNONS, inSafe, hullHit, lead, toLocal, broadsideAim, BALL_SPEED, besidePoint } from '../src/shared/rules';
import { FoeKind, FOE_CODE, FoeFlag } from '../src/shared/protocol';
import { Mark, RAY, DRAKE, BARRAGE, rayMarks, drakeMark, barrageMarks, markHits, bossFx, escortDesign } from '../src/shared/attacks';
import { ZAP } from '../src/game/progress';
import { Rank, RANK_MOD, rollRank, rankName } from '../src/shared/collect';
import { EventMods, NO_MODS, eventMods, krakenSpotFor, galleonRoute, SLOT, EVENTS, EventId } from '../src/shared/events';
import { cellOf } from '../src/world/grid';
import { ringOf } from '../src/world/zones';

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const R = Math.random;

/** Was die Welt über einen Spieler wissen muss */
export interface Sailor { id: number; x: number; z: number; h: number; vx: number; vz: number; alive: boolean; level: number; ship: ShipKind }

/** Ereignisse, die der Raum an die Spieler weitergibt */
export interface WorldEvents {
  shot(from: number, kind: 'ball' | 'spit', p0: [number, number, number], p1: [number, number, number], dur: number, delay: number, target: number): void;
  hitPlayer(from: number, to: number, dmg: number, ammo: 'iron' | 'spit' | 'bite' | 'acid' | 'blitz' | 'glut' | 'moerser', x: number, z: number): void;
  /** Angriff mit Ansage: Markierung auf dem Wasser */
  mark(from: number, m: Mark): void;
  hitFoe(id: number, from: number, dmg: number, crit: boolean, x: number, z: number, bomb?: boolean): void;
  killFoe(f: Foe, by: number[], killer: number): void;
  say(text: string): void;
}

export interface Foe {
  id: number; kind: FoeKind; design: ShipKind;
  x: number; z: number; h: number; speed: number; maxSpeed: number;
  hp: number; maxHp: number; alive: boolean; level: number;
  elite: boolean; ghost: boolean; boss: boolean; escort: boolean; rank: Rank;
  spawnX: number; spawnZ: number; respawnT: number; deathT: number;
  aggro: boolean; tgt: number | null; dmgMul: number; size: number;
  xp: number; gold: [number, number];
  burn: number; burnBy: number; burnTick: number; burnDps: number; corroded: number; chilled: number; hooked: number;
  warn: number; lunge: number; dash: number; dashCd: number; windup: number; windSide: number;
  shotCd: number; biteCd: number; reload: { [side: number]: number }; reloadTime: number; range: number;
  wander: number; calledHelp: boolean;
  /** Kette des Schlammaals (für Treffer am ganzen Körper) */
  pts: { x: number; z: number }[];
  /** wer hat wann Schaden gemacht (für Beute an alle Beteiligten) */
  dmgBy: Map<number, number>;
  target?: { x: number; z: number } | null;
  /** Stärke an der Heimatstelle (weiter draussen stärker) */
  tier: { lvl: number; hp: number; dmg: number; reward: number };
  /** Goldgaleone (Event Goldflotte): fährt ihren Kurs ab, Begleitschiffe folgen ihr */
  galleon: boolean; route: { x: number; z: number }[] | null; routeI: number; stuck: number; follow: number;
}

const BASE: Record<FoeKind, { hp: number; xp: number; gold: [number, number]; level: number; r: number }> = {
  jelly: { hp: 260, xp: 40, gold: [15, 30], level: 1, r: 2.4 },
  serpent: { hp: 420, xp: 60, gold: [25, 45], level: 2, r: 2.4 },
  raider: { hp: 700, xp: 120, gold: [60, 100], level: 3, r: 4 },
  crab: { hp: 900, xp: 110, gold: [40, 70], level: 4, r: 2.8 },
  worm: { hp: 520, xp: 95, gold: [35, 60], level: 5, r: 2.4 },
  kraken: { hp: 22000, xp: 3200, gold: [1400, 2000], level: 14, r: 6.5 },
  ray: RAY,
  drake: DRAKE,
};
/** Körperkette (Aal, Wurm, Drache): Gliederabstand und Dicke */
const CHAIN: Partial<Record<FoeKind, { gap: number; k: number }>> = { serpent: { gap: 1.15, k: 1 }, worm: { gap: 1.15, k: 1 }, drake: { gap: DRAKE.gap, k: 1.75 * DRAKE.big } };

// Gegner und Boss kommen aus der Zone (src/world/zones.ts)

export class World {
  readonly hm: Heightmap;
  foes: Foe[] = [];
  private nextId = 1;
  /** Tageszeit in Spielstunden; 1 Tag = 24 Minuten */
  hour = 16;
  storm = 0;
  private stormLeft = 0;
  private stormNext = 300 + R() * 240;
  private ghostT = 60;
  /** Welt-Events (aus der Uhrzeit) */
  mods: EventMods = { ...NO_MODS };
  private modsT = 0;
  private krakenDone = -1;

  constructor(private ev: WorldEvents, readonly zn: ZoneDef) {
    this.hm = new Heightmap(zn);
    for (const s of zn.foes) {
      const p = this.deepNear(s.x, s.z);
      const f = this.make(s.kind, p.x, p.z, s.design ?? 'kutter');
      this.rollElite(f);
    }
    if (zn.boss) {
      const B = zn.boss, bp = this.deepNear(B.x, B.z);
      const b = this.make('raider', bp.x, bp.z, B.design, 'boss');
      Object.assign(b, { level: B.level, hp: B.hp, maxHp: B.hp, xp: B.xp, gold: [...B.gold], dmgMul: B.dmgMul });
    }
  }
  private safe(x: number, z: number) { return inSafe(x, z, this.zn); }

  get night() { const h = this.hour; return h < 5 || h > 20.5 ? 1 : h < 6.5 ? (6.5 - h) / 1.5 : h > 19.2 ? (h - 19.2) / 1.3 : 0; }

  private deepNear(x: number, z: number) {
    for (let r = 0; r < 70; r += 3) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (this.hm.heightAt(px, pz) < -6 && !this.safe(px, pz)) return { x: px, z: pz };
      }
    }
    return { x, z };
  }

  make(kind: FoeKind, x: number, z: number, design: ShipKind, variant: 'normal' | 'ghost' | 'boss' | 'escort' = 'normal') {
    const b = BASE[kind];
    const T = tierAt(this.zn, x, z);
    const f: Foe = {
      id: this.nextId++, kind, design, x, z, h: R() * 6, speed: 0, maxSpeed: 12.5,
      hp: b.hp, maxHp: b.hp, alive: true, level: b.level, elite: false, ghost: false, boss: false, escort: variant === 'escort', rank: 'normal',
      spawnX: x, spawnZ: z, respawnT: 0, deathT: 0, aggro: false, tgt: null, dmgMul: 1, size: 1, xp: b.xp, gold: [...b.gold],
      burn: 0, burnBy: 0, burnTick: 0, burnDps: 0, corroded: 0, chilled: 0, hooked: 0, warn: 0, lunge: 0, dash: 0, dashCd: 2, windup: 0, windSide: 1,
      shotCd: 1 + R() * 2, biteCd: 0, reload: { 1: 0, [-1]: 0 }, reloadTime: 3.8, range: 36, wander: R() * 6, calledHelp: false,
      pts: Array.from({ length: kind === 'drake' ? DRAKE.chain : 14 }, (_, i) => ({ x, z: z - i * (CHAIN[kind]?.gap ?? 1.15) })), dmgBy: new Map(), tier: T,
      galleon: false, route: null, routeI: 0, stuck: 0, follow: 0,
    };
    // Stärke des Seegebiets
    Object.assign(f, { hp: Math.round(b.hp * T.hp), maxHp: Math.round(b.hp * T.hp), level: b.level + T.lvl, xp: Math.round(b.xp * T.reward), gold: [b.gold[0] * T.reward, b.gold[1] * T.reward], dmgMul: T.dmg });
    if (variant === 'escort') Object.assign(f, { hp: Math.round(BASE.raider.hp * T.hp), maxHp: Math.round(BASE.raider.hp * T.hp) });
    if (variant === 'ghost') Object.assign(f, { ghost: true, level: 6 + T.lvl, hp: Math.round(2200 * T.hp), maxHp: Math.round(2200 * T.hp), xp: Math.round(420 * T.reward), gold: [180 * T.reward, 260 * T.reward], dmgMul: 1.3 * T.dmg, reloadTime: 3.0, range: 40, maxSpeed: 15, design: 'irrlicht' });
    if (variant === 'boss') Object.assign(f, { boss: true, level: 8, hp: 4200, maxHp: 4200, xp: 900, gold: [450, 650], dmgMul: 1.5, reloadTime: 2.6, range: 42, maxSpeed: 13 });
    this.foes.push(f);
    return f;
  }

  private rollElite(f: Foe) {
    if (f.ghost || f.boss || f.escort || f.galleon || f.kind === 'kraken') return;
    const M = this.mods;
    const r = rollRank(R, { kind: f.kind, zone: this.zn.id, ring: ringOf(f.spawnX, f.spawnZ), night: this.night, storm: this.storm,
      legendAlive: this.foes.some((x) => x !== f && x.rank === 'legend' && x.alive), shinyMul: M.shiny, legendMul: M.legend,
      eliteAdd: M.eliteAdd * (f.kind === 'raider' || M.raiderLoot === 1 ? 1 : 0.3) });
    const b = BASE[f.kind], T = f.tier, m = RANK_MOD[r];
    f.rank = r;
    f.elite = r === 'elite';
    f.maxHp = f.hp = Math.round(b.hp * T.hp * m.hp);
    f.xp = Math.round(b.xp * T.reward * m.xp);
    f.gold = [b.gold[0] * T.reward * m.gold, b.gold[1] * T.reward * m.gold];
    f.level = b.level + T.lvl + m.lvl;
    f.dmgMul = T.dmg * m.dmg;
    f.size = m.size;
    if (r === 'legend') this.ev.say(`Gerücht im Hafen: ${this.name(f)} wurde in Feld ${cellOf(f.x, f.z)} gesichtet!`);
  }

  name(f: Foe) {
    if (f.boss) return this.zn.boss?.name ?? 'Boss';
    if (f.galleon) return 'Goldgaleone';
    if (f.ghost) return 'Nebelfahrer';
    if (f.escort) return this.zn.id === 'bucht' ? 'Rostzahns Maat' : 'Leibwache';
    return rankName(f.kind, f.rank, this.zn.id);
  }

  // ------------------------------------------------------------------ Treffer
  /** Trifft ein Punkt diesen Gegner? */
  hits(f: Foe, x: number, z: number, pad: number) {
    if (!f.alive) return false;
    if (f.kind === 'raider') {
      const d = SHIP_DIMS[f.design];
      const { lx, lz } = toLocal(f.x, f.z, f.h, x, z);
      return (lx / (d.hb * f.size + pad)) ** 2 + ((lz - 0.2) / (d.hl * f.size + 0.3 + pad)) ** 2 <= 1;
    }
    if (f.kind === 'crab') return Math.hypot(x - f.x, z - f.z) <= BASE.crab.r * f.size + pad;
    if (f.kind === 'kraken') return Math.hypot(x - f.x, z - f.z) <= BASE.kraken.r * f.size + pad;
    const ch = CHAIN[f.kind];
    if (ch) {
      for (let i = 0; i < f.pts.length; i += 2) {
        const r = (i === 0 ? 1.3 : 1.15 - (i / f.pts.length) * 0.6) * f.size * ch.k;
        if (Math.hypot(x - f.pts[i].x, z - f.pts[i].z) <= r + pad) return true;
      }
      return false;
    }
    return Math.hypot(x - f.x, z - f.z) <= BASE[f.kind].r * f.size + pad;
  }

  /** Schaden eines Spielers an einem Gegner (Munitionseffekte, Volltreffer, Aggro) */
  damage(f: Foe, from: number, dmg: number, ammo: string, x: number, z: number, burnTime = 0, hold = 0, critChance = 0.1, critMul = 1.6) {
    if (!f.alive) return;
    let n = dmg;
    if (f.corroded > 0) n *= 1.25;
    if (ammo === 'lime' && f.kind !== 'raider') n *= 1.8;
    if (ammo === 'chain' && f.kind === 'raider') n *= 1.4;
    if (ammo === 'natrium' && f.kind !== 'raider') n *= 1.3;
    if (f.kind === 'crab') n *= ammo === 'acid' ? 1.6 : ammo === 'burn' ? 1 : 0.6;
    // Rochen leiten Blitze ab, Drachen lachen über Feuer und fürchten Frost
    if (f.kind === 'ray' && ammo === 'zap') n *= 0.35;
    if (f.kind === 'drake') n *= ammo === 'frost' ? 1.7 : ammo === 'fire' || ammo === 'thermit' || ammo === 'burn' ? 0.4 : 1;
    const crit = ammo !== 'burn' && ammo !== 'zap' && R() < critChance;
    if (crit) n *= critMul;
    n = Math.max(1, Math.round(n));
    f.hp -= n;
    f.dmgBy.set(from, Date.now());
    if (from > 0) { f.aggro = true; f.tgt = from; }
    if (ammo === 'fire') { f.burn = Math.max(f.burn, burnTime || 6); f.burnBy = from; }
    if (ammo === 'acid') f.corroded = 6;
    if (ammo === 'frost') f.chilled = 3;
    if (ammo === 'chain' && f.kind === 'raider') f.chilled = 4;
    if (ammo === 'thermit') { f.burn = Math.max(f.burn, 8); f.burnBy = from; f.burnDps = Math.max(10, dmg / 7); }
    if (ammo === 'phosphor') { f.chilled = 6; f.corroded = 6; if (!f.boss) { f.aggro = false; f.tgt = null; f.warn = 0; } }
    if (ammo === 'harpoon') f.hooked = hold || 3;
    this.ev.hitFoe(f.id, from, n, crit, x, z, ['splitter', 'thermit', 'natrium', 'phosphor'].includes(ammo));
    if (f.hp <= 0) this.kill(f, from);
  }

  private kill(f: Foe, killer: number) {
    f.alive = false; f.deathT = 0; f.aggro = false; f.tgt = null; f.burn = 0; f.warn = 0;
    f.respawnT = f.boss ? 300 + R() * 120 : f.kind === 'serpent' ? 110 + R() * 60 : 35 + R() * 20;
    if (f.kind === 'kraken') { this.krakenDone = Math.floor(Date.now() / SLOT); this.ev.say('Der Tiefenkalmar ist besiegt! Alle, die mitgekämpft haben, bekommen Kalmartinte.'); }
    if (f.rank === 'legend') this.ev.say(`Legende besiegt: ${this.name(f)}!`);
    const now = Date.now();
    const by = [...f.dmgBy].filter(([, t]) => now - t < 30000).map(([id]) => id).filter((id) => id > 0);
    f.dmgBy.clear();
    this.ev.killFoe(f, by, killer);
    if (f.boss) this.ev.say(`${this.name(f)} ist versenkt!`);
    if (f.galleon) { this.galleonNext = this.clock + 300; this.ev.say(`Die Goldgaleone sinkt! Ihre Schatztruhe treibt in Feld ${cellOf(f.x, f.z)} – wer holt sie sich?`); }
    if (f.ghost) this.ev.say('Der Nebelfahrer zerfällt zu Nebel …');
  }

  // ------------------------------------------------------------------ Simulation
  update(dt: number, players: Sailor[]) {
    // Uhr und Wetter
    this.hour = (this.hour + dt / 60) % 24;
    if (this.stormLeft > 0) this.stormLeft -= dt;
    else if ((this.stormNext -= dt) <= 0) {
      this.stormLeft = 100 + R() * 60; this.stormNext = 420 + R() * 300;
      this.ev.say('Der Himmel verdunkelt sich – ein Sturm zieht auf!');
    }
    // Welt-Events
    if ((this.modsT -= dt) <= 0) {
      this.modsT = 1; this.mods = eventMods(Date.now());
      // Testhilfe: FW_EVENT=kalmar erzwingt ein Event dauerhaft
      const forced = process.env.FW_EVENT as EventId | undefined;
      if (forced && EVENTS[forced]) Object.assign(this.mods, EVENTS[forced].mods);
      this.krakenTick();
      this.galleonTick();
    }
    const goal = Math.max(this.zn.stormMin ?? 0, this.stormLeft > 0 || this.mods.storm ? 1 : 0);
    this.storm += Math.sign(goal - this.storm) * Math.min(Math.abs(goal - this.storm), dt / 14);
    // Nebelfahrer: nachts gelegentlich in der Nähe eines Spielers
    if ((this.night > 0.6 || this.mods.ghosts) && players.length) {
      this.ghostT -= dt;
      if (this.ghostT <= 0) {
        this.ghostT = this.mods.ghosts ? 70 + R() * 50 : 150 + R() * 120;
        if (!this.foes.some((f) => f.ghost && f.alive)) {
          const p = players[Math.floor(R() * players.length)];
          for (let k = 0; k < 24; k++) {
            const a = R() * Math.PI * 2, r = 90 + R() * 60, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
            if (Math.abs(x) < HALF - 40 && Math.abs(z) < HALF - 40 && this.hm.heightAt(x, z) < -6 && !this.safe(x, z)) {
              const g = this.make('raider', x, z, 'irrlicht', 'ghost');
              g.design = 'irrlicht';
              this.ev.say('Nebel zieht auf … ein Geisterschiff gleitet durch die Nacht: der Nebelfahrer!');
              break;
            }
          }
        }
      }
    }

    for (const f of [...this.foes]) {
      if (!f.alive) {
        f.deathT += dt;
        if ((f.ghost || f.escort || f.galleon || f.kind === 'kraken') && f.deathT > 8) { this.foes.splice(this.foes.indexOf(f), 1); continue; }
        if (f.ghost || f.escort || f.galleon || f.kind === 'kraken') continue;
        f.respawnT -= dt;
        if (f.respawnT <= 0 && !players.some((p) => Math.hypot(p.x - f.spawnX, p.z - f.spawnZ) < 60)) {
          Object.assign(f, { alive: true, x: f.spawnX, z: f.spawnZ, deathT: 0, warn: 0, windup: 0, dash: 0, calledHelp: false, corroded: 0, chilled: 0, hooked: 0, speed: 0 });
          f.pts.forEach((pt, i) => { pt.x = f.x; pt.z = f.z - i * (CHAIN[f.kind]?.gap ?? 1.15); });
          this.rollElite(f);
          f.hp = f.maxHp;
        }
        continue;
      }
      // Zustände
      f.corroded = Math.max(0, f.corroded - dt); f.chilled = Math.max(0, f.chilled - dt); f.hooked = Math.max(0, f.hooked - dt);
      if (f.burn > 0) {
        f.burn -= dt; f.burnTick += dt;
        if (f.burnTick >= 1) { f.burnTick = 0; this.damage(f, f.burnBy, f.burnDps || 6, 'burn', f.x, f.z); if (!f.alive) continue; }
      }
      // Nebelfahrer verschwindet bei Tag
      if (f.ghost && this.night < 0.15 && !f.aggro && !this.mods.ghosts) { this.foes.splice(this.foes.indexOf(f), 1); this.ev.say('Der Morgen vertreibt den Nebelfahrer'); continue; }
      // Begleitschiffe kreisen um die Goldgaleone
      if (f.follow) {
        const g = this.foes.find((x) => x.id === f.follow && x.alive);
        if (g) {
          f.spawnX = g.x; f.spawnZ = g.z;
          // an einer Insel hängen geblieben oder weit zurück: unbeobachtet hinter der Galeone wieder einreihen
          const far = Math.hypot(g.x - f.x, g.z - f.z) > 160;
          if ((f.speed < 1 || far) && !f.aggro) f.stuck += dt; else f.stuck = 0;
          if (f.stuck > 4 && !players.some((p) => Math.hypot(p.x - f.x, p.z - f.z) < 180 || Math.hypot(p.x - g.x, p.z - g.z) < 180)) {
            const pos = this.deepNear(g.x - Math.sin(g.h) * 34, g.z - Math.cos(g.h) * 34);
            Object.assign(f, { x: pos.x, z: pos.z, h: g.h, speed: 0, stuck: 0 });
          }
        } else f.follow = 0;
      }
      const p = this.sense(f, players);
      if (f.galleon) { if (this.galleonAI(f, dt, p)) continue; }
      else if (f.kind === 'kraken') this.kraken(f, dt, p, players);
      else if (f.kind === 'jelly') this.jelly(f, dt, p);
      else if (f.kind === 'serpent') this.serpent(f, dt, p);
      else if (f.kind === 'worm') this.worm(f, dt, p);
      else if (f.kind === 'crab') this.crab(f, dt, p);
      else if (f.kind === 'ray') this.ray(f, dt, p, players);
      else if (f.kind === 'drake') this.drake(f, dt, p, players);
      else this.raider(f, dt, p);
      if (f.boss && f.kind === 'raider' && f.level >= BARRAGE.level) this.barrage(f, dt, p, players);
      // Boss ruft bei halbem Rumpf Verstärkung
      if ((f.boss || f.galleon) && !f.calledHelp && f.hp < f.maxHp * 0.5) {
        f.calledHelp = true;
        for (const sgn of [-1, 1]) {
          const pos = this.deepNear(f.x + sgn * 30, f.z - sgn * 20);
          const h = this.make('raider', pos.x, pos.z, f.galleon ? 'schoner' : escortDesign(f.level), 'escort');
          h.aggro = true; h.tgt = f.tgt;
          if (f.galleon) h.follow = f.id;
        }
        this.ev.say(`${this.name(f)} ruft Verstärkung – zwei Schiffe eilen zu Hilfe!`);
      }
    }
  }

  /** Wahrnehmung: nächsten Spieler suchen; bleibt am Ziel, bis es flieht, sinkt oder im Hafen ist */
  private sense(f: Foe, players: Sailor[]): Sailor | null {
    const [range, leash] = f.kind === 'kraken' ? [52, 140] : f.kind === 'jelly' ? [30, 70] : f.kind === 'serpent' || f.kind === 'worm' ? [34, 95] : f.kind === 'crab' ? [30, 80] : f.kind === 'ray' ? RAY.sense : f.kind === 'drake' ? DRAKE.sense : f.boss ? [62, 150] : [46, 110];
    const home = Math.hypot(f.x - f.spawnX, f.z - f.spawnZ);
    let cur = f.tgt !== null ? players.find((p) => p.id === f.tgt) ?? null : null;
    if (f.aggro && cur) {
      const d = Math.hypot(cur.x - f.x, cur.z - f.z);
      if (!cur.alive || this.safe(cur.x, cur.z) || d > range * 2.2 || (home > leash && !f.ghost && !f.escort && !f.galleon)) { f.aggro = false; f.tgt = null; cur = null; }
    } else { f.aggro = false; cur = null; }
    if (!f.aggro) {
      let best: Sailor | null = null, bd = range;
      for (const p of players) {
        if (!p.alive || this.safe(p.x, p.z)) continue;
        const d = Math.hypot(p.x - f.x, p.z - f.z);
        if (d < bd) { bd = d; best = p; }
      }
      if (best) { f.aggro = true; f.tgt = best.id; cur = best; }
    }
    return cur;
  }

  /** Lenken mit begrenzter Wenderate; weicht Land aus (Wesen) */
  private steer(f: Foe, dt: number, tx: number, tz: number, speed: number, turn: number) {
    const want = Math.atan2(tx - f.x, tz - f.z);
    f.h += clamp(wrap(want - f.h) * 2.5, -turn, turn) * dt;
    const fx = Math.sin(f.h), fz = Math.cos(f.h);
    if (this.hm.heightAt(f.x + fx * 5, f.z + fz * 5) > -1.4) { f.h += turn * dt * 1.5; speed *= 0.4; }
    if (f.hooked > 0) speed *= 0.4;
    if (f.chilled > 0) speed *= 0.5;
    f.speed = speed;
    f.x += Math.sin(f.h) * speed * dt;
    f.z += Math.cos(f.h) * speed * dt;
  }

  private jelly(f: Foe, dt: number, p: Sailor | null) {
    f.shotCd -= dt;
    if (p) {
      const ax = p.x - f.x, az = p.z - f.z, d = Math.hypot(ax, az) || 1;
      let tx: number, tz: number;
      if (d < 16) { tx = f.x - (ax / d) * 10; tz = f.z - (az / d) * 10; }
      else if (d > 26) { tx = p.x; tz = p.z; }
      else { tx = f.x - (az / d) * 10; tz = f.z + (ax / d) * 10; }
      this.steer(f, dt, tx, tz, 4.8, 1.5);
      f.warn = f.shotCd < 0.55 && d < 32 ? 1 : 0;
      if (f.shotCd <= 0 && d < 32) {
        f.shotCd = (2.6 + R() * 0.8) * (f.elite ? 0.8 : 1);
        this.spit(f, p);
      }
    } else {
      f.warn = 0;
      f.wander += dt * 0.15;
      this.steer(f, dt, f.spawnX + Math.cos(f.wander) * 10, f.spawnZ + Math.sin(f.wander * 1.3) * 10, 2, 0.8);
      if (f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + dt * 12);
    }
  }

  /** Tiefenkalmar: dreht sich zum Ziel, spuckt dreifach Tinte, schlägt mit den Armen auf alle in der Nähe */
  private kraken(f: Foe, dt: number, p: Sailor | null, players: Sailor[]) {
    f.shotCd -= dt; f.dashCd -= dt;
    if (p) {
      const d = Math.hypot(p.x - f.x, p.z - f.z);
      this.steer(f, dt, p.x, p.z, d > 30 ? 2.5 : 0.4, 0.6);
      if (f.windup > 0) {
        f.windup -= dt;
        if (f.windup <= 0) {
          f.warn = 0;
          for (const q of players) if (q.alive && Math.hypot(q.x - f.x, q.z - f.z) < 20 * f.size) this.ev.hitPlayer(-f.id, q.id, Math.round(95 * f.dmgMul), 'bite', f.x, f.z);
        }
      } else if (f.dashCd <= 0 && d < 22) { f.windup = 1.0; f.warn = 1; f.dashCd = 5 + R() * 2; }
      if (f.shotCd <= 0 && d < 48) { f.shotCd = 2.2 + R() * 0.8; for (let k = 0; k < 3; k++) this.spit(f, p); }
    } else {
      f.warn = 0; f.windup = 0;
      f.wander += dt * 0.1;
      this.steer(f, dt, f.spawnX + Math.cos(f.wander) * 6, f.spawnZ + Math.sin(f.wander) * 6, 1, 0.4);
      if (f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + dt * 60);
    }
  }

  /** Event-Fenster: Tiefenkalmar erscheinen lassen bzw. abtauchen */
  private krakenTick() {
    const slot = Math.floor(Date.now() / SLOT);
    const k = this.foes.find((f) => f.kind === 'kraken' && f.alive);
    if (this.mods.kraken && !k && this.krakenDone !== slot) {
      const sp = krakenSpotFor((x, z) => this.hm.heightAt(x, z), slot);
      const f = this.make('kraken', sp.x, sp.z, 'kutter', 'boss');
      const T = f.tier;
      Object.assign(f, { level: BASE.kraken.level + T.lvl, hp: Math.round(BASE.kraken.hp * T.hp), maxHp: Math.round(BASE.kraken.hp * T.hp), xp: Math.round(BASE.kraken.xp * T.reward),
        gold: [BASE.kraken.gold[0] * T.reward, BASE.kraken.gold[1] * T.reward], dmgMul: 1.4 * T.dmg, calledHelp: true });
      this.krakenDone = -2;
      this.ev.say(`Der Tiefenkalmar steigt aus der Tiefe – Feld ${cellOf(f.x, f.z)}! Alle Kapitäne, die mitkämpfen, bekommen Beute.`);
    } else if (!this.mods.kraken && k) {
      this.foes.splice(this.foes.indexOf(k), 1);
      this.ev.say('Der Tiefenkalmar taucht ab in die Tiefe …');
    }
  }

  /** Event Goldflotte: Goldgaleone mit Geleitschutz auf Rundkurs schicken bzw. abziehen */
  private galleonN = 0;
  private galleonNext = 0;
  private galleonTick() {
    const g = this.foes.find((f) => f.galleon && f.alive);
    if (this.mods.galleon && !g && this.clock >= this.galleonNext) {
      const route = galleonRoute((x, z) => this.hm.heightAt(x, z), Math.floor(Date.now() / 60000) + this.galleonN++);
      if (route.length < 8) { this.galleonNext = this.clock + 60; return; }
      const s0 = route[0];
      const f = this.make('raider', s0.x, s0.z, 'flutbrecher', 'boss');
      const T = f.tier;
      Object.assign(f, { boss: false, galleon: true, route, routeI: 1, h: Math.atan2(route[1].x - s0.x, route[1].z - s0.z),
        level: 10 + T.lvl, hp: Math.round(9000 * T.hp), maxHp: Math.round(9000 * T.hp), xp: Math.round(1200 * T.reward), gold: [600 * T.reward, 900 * T.reward],
        dmgMul: 1.4 * T.dmg, reloadTime: 3.2, range: 44, maxSpeed: 7.5, calledHelp: false });
      for (const sgn of [-1, 1]) {
        const pos = this.deepNear(f.x + sgn * 26, f.z - sgn * 18);
        const h = this.make('raider', pos.x, pos.z, 'schoner', 'escort');
        h.follow = f.id;
      }
      this.ev.say(`Die Goldgaleone ist in Feld ${cellOf(f.x, f.z)} aufgetaucht – schwer bewacht und voller Gold. Wer sie versenkt, kämpft um die Schatztruhe!`);
    } else if (!this.mods.galleon && g) {
      this.dismissGalleon(g);
      this.ev.say('Die Goldgaleone verschwindet am Horizont …');
    }
  }
  private dismissGalleon(g: Foe) {
    this.foes = this.foes.filter((f) => f !== g && f.follow !== g.id);
  }
  /** Goldgaleone: fährt stur ihren Kurs und feuert Breitseiten auf alle, die ihr zu nahe kommen. true = weg */
  private galleonAI(f: Foe, dt: number, p: Sailor | null) {
    const route = f.route ?? [];
    const w = route[f.routeI];
    if (!w) {
      this.dismissGalleon(f);
      this.galleonNext = this.clock + 240;
      this.ev.say('Die Goldgaleone ist entkommen – mit all ihrem Gold.');
      return true;
    }
    if (Math.hypot(w.x - f.x, w.z - f.z) < 20) f.routeI++;
    f.target = { x: w.x, z: w.z };
    f.reload[1] = Math.max(0, f.reload[1] - dt); f.reload[-1] = Math.max(0, f.reload[-1] - dt);
    if (p) {
      if (f.windup > 0) {
        f.windup -= dt;
        if (f.windup <= 0) {
          const again = broadsideAim(f.x, f.z, f.h, p.x, p.z, f.range);
          if (p.alive && again.side === f.windSide && again.inArc && again.inRange) this.volley(f, p, f.windSide);
          f.reload[f.windSide] = f.reloadTime;
        }
      } else {
        const aim = broadsideAim(f.x, f.z, f.h, p.x, p.z, f.range);
        if (p.alive && aim.inArc && aim.inRange && f.reload[aim.side] <= 0) { f.windup = 0.8; f.windSide = aim.side; }
      }
      f.warn = f.windup > 0 ? 1 : 0;
    } else { f.warn = 0; f.windup = 0; }
    this.sail(f, dt, false);
    // festgefahren? Weiter zum nächsten Wegpunkt
    if (f.speed < 1) { if ((f.stuck += dt) > 5) { f.stuck = 0; f.routeI++; f.h += Math.PI / 2; } } else f.stuck = 0;
    return false;
  }

  /** Bombe eines Spielers: Flächenschaden nach dem Flug */
  bomb(from: number, kind: string, x: number, z: number, dmg: number, r: number, delay: number) {
    this.later(delay, () => {
      for (const f of this.foes) {
        if (!f.alive) continue;
        const dd = Math.hypot(f.x - x, f.z - z) - BASE[f.kind].r * f.size;
        if (dd > r) continue;
        this.damage(f, from, dmg * (1 - 0.5 * Math.max(0, dd) / r), kind, f.x, f.z);
      }
    });
  }

  private spit(f: Foe, p: Sailor, acid = false) {
    const a = lead(f.x, f.z, p.x, p.z, p.vx, p.vz, 19);
    const d = Math.hypot(a.x - f.x, a.z - f.z);
    const sp = (1 + d * 0.03) * Math.sqrt(R()), ang = R() * Math.PI * 2;
    const ix = a.x + Math.cos(ang) * sp, iz = a.z + Math.sin(ang) * sp;
    const dur = d / 19;
    this.ev.shot(-f.id, 'spit', [f.x, 1.6, f.z], [ix, 1.3, iz], dur, 0, p.id);
    const dmg = Math.round((acid ? 30 : 26) * f.dmgMul);
    this.later(dur, () => { if (this.playerAt(p, ix, iz, 0.7)) this.ev.hitPlayer(-f.id, p.id, dmg, acid ? 'acid' : 'spit', ix, iz); });
  }

  private serpent(f: Foe, dt: number, p: Sailor | null) {
    f.biteCd -= dt;
    f.lunge = Math.max(0, f.lunge - dt);
    if (p) {
      const d = Math.hypot(p.x - f.x, p.z - f.z);
      f.dashCd -= dt;
      if (f.dashCd <= 0 && f.windup <= 0 && f.dash <= 0 && d < 17 && d > 5) { f.windup = 0.65; f.dashCd = 4.5 + R() * 2; }
      if (f.windup > 0) { f.windup -= dt; if (f.windup <= 0) f.dash = 1.1; }
      f.warn = f.windup > 0 ? 1 : 0;
      f.dash = Math.max(0, f.dash - dt);
      const spd = f.windup > 0 ? 3 : f.dash > 0 ? 21 : 10.5;
      this.steer(f, dt, p.x + p.vx * 0.4, p.z + p.vz * 0.4, spd * (f.elite ? 1.08 : 1), f.dash > 0 ? 2.6 : f.windup > 0 ? 3.2 : 1.9);
      if (f.biteCd <= 0 && p.alive && hullHit(p.ship, p.x, p.z, p.h, f.x, f.z, 2.4)) {
        f.biteCd = 1.8; f.lunge = 0.5;
        this.ev.hitPlayer(-f.id, p.id, Math.round(45 * f.dmgMul), 'bite', f.x, f.z);
      }
    } else {
      f.warn = 0; f.windup = 0;
      f.wander += dt * 0.22;
      const home = Math.hypot(f.x - f.spawnX, f.z - f.spawnZ);
      this.steer(f, dt, f.spawnX + Math.cos(f.wander) * 16, f.spawnZ + Math.sin(f.wander) * 16, home > 40 ? 9 : 5.5, 1.4);
      if (f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + dt * 15);
    }
    // Körperkette
    f.pts[0].x = f.x; f.pts[0].z = f.z;
    for (let i = 1; i < f.pts.length; i++) {
      const a = f.pts[i - 1], b = f.pts[i], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
      b.x = a.x + (dx / l) * 1.15 * f.size; b.z = a.z + (dz / l) * 1.15 * f.size;
    }
  }

  /** Säurewurm: Abstand halten, seitlich kreisen, Säure spucken; beisst, wenn man ihm zu nahe kommt */
  private worm(f: Foe, dt: number, p: Sailor | null) {
    f.biteCd -= dt; f.lunge = Math.max(0, f.lunge - dt);
    if (p) {
      const ax = p.x - f.x, az = p.z - f.z, d = Math.hypot(ax, az) || 1;
      let tx: number, tz: number;
      if (d < 13) { tx = f.x - (ax / d) * 12; tz = f.z - (az / d) * 12; }
      else if (d > 22) { tx = p.x; tz = p.z; }
      else { tx = f.x - (az / d) * 12; tz = f.z + (ax / d) * 12; }
      this.steer(f, dt, tx, tz, 8 * (f.elite ? 1.08 : 1), 1.8);
      f.shotCd -= dt;
      f.warn = f.shotCd < 0.6 && d < 30 ? 1 : 0;
      if (f.shotCd <= 0 && d < 30 && p.alive) { f.shotCd = 2.4 + R() * 0.8; f.lunge = 0.4; this.spit(f, p, true); }
      if (f.biteCd <= 0 && p.alive && hullHit(p.ship, p.x, p.z, p.h, f.x, f.z, 2.4)) { f.biteCd = 1.8; f.lunge = 0.5; this.ev.hitPlayer(-f.id, p.id, Math.round(40 * f.dmgMul), 'bite', f.x, f.z); }
    } else {
      f.warn = 0;
      f.wander += dt * 0.22;
      this.steer(f, dt, f.spawnX + Math.cos(f.wander) * 16, f.spawnZ + Math.sin(f.wander) * 16, 5.5, 1.4);
      if (f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + dt * 15);
    }
    f.pts[0].x = f.x; f.pts[0].z = f.z;
    for (let i = 1; i < f.pts.length; i++) {
      const a = f.pts[i - 1], b = f.pts[i], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
      b.x = a.x + (dx / l) * 1.15 * f.size; b.z = a.z + (dz / l) * 1.15 * f.size;
    }
  }

  /** Rostkrebs: pirscht sich heran, hebt die Scheren (Warnung) und kneift zu */
  private crab(f: Foe, dt: number, p: Sailor | null) {
    f.biteCd -= dt;
    if (p) {
      // vorschnellen auf kurze Distanz
      const d = Math.hypot(p.x - f.x, p.z - f.z);
      f.dashCd -= dt; f.dash = Math.max(0, f.dash - dt);
      if (f.dashCd <= 0 && d < 22 && d > 7 && f.windup <= 0) { f.dash = 0.9; f.dashCd = 4.5; }
      const g = d < 16 ? besidePoint(p.x + p.vx * 0.4, p.z + p.vz * 0.4, p.h, f.x, f.z, 5) : { x: p.x + p.vx * 0.4, z: p.z + p.vz * 0.4 };
      this.steer(f, dt, g.x, g.z, (f.windup > 0 ? 2 : f.dash > 0 ? 19 : 8.5) * (f.elite ? 1.08 : 1), f.dash > 0 ? 2.2 : 1.3);
      const close = p.alive && hullHit(p.ship, p.x, p.z, p.h, f.x, f.z, 3.2 * f.size);
      if (f.windup <= 0 && f.biteCd <= 0 && close) f.windup = 0.5;
      if (f.windup > 0) {
        f.windup -= dt;
        if (f.windup <= 0) { f.biteCd = 1.6; if (p.alive && hullHit(p.ship, p.x, p.z, p.h, f.x, f.z, 3.4 * f.size)) this.ev.hitPlayer(-f.id, p.id, Math.round(55 * f.dmgMul), 'bite', f.x, f.z); }
      }
      f.warn = f.windup > 0 ? 1 : 0;
    } else {
      f.warn = 0; f.windup = 0;
      f.wander += dt * 0.12;
      this.steer(f, dt, f.spawnX + Math.cos(f.wander) * 12, f.spawnZ + Math.sin(f.wander * 1.4) * 12, 2.5, 1);
      if (f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + dt * 20);
    }
  }

  /** Angriff mit Ansage: Markierung melden, beim Einschlag alle Schiffe in der Zone treffen */
  private strike(f: Foe, m: Mark, dmg: number, players: Sailor[]) {
    this.ev.mark(-f.id, m);
    this.later(m.dur, () => {
      if (m.fx === 'glut' && !f.alive) return;
      for (const q of players) if (q.alive && !this.safe(q.x, q.z) && markHits(m, q.x, q.z, SHIP_DIMS[q.ship].hb)) this.ev.hitPlayer(-f.id, q.id, Math.round(dmg * (0.92 + R() * 0.16)), m.fx, q.x, q.z);
    });
  }

  /** Sturmrochen: kreist schnell um das Schiff und ruft Blitze auf den Kurs – seltene Tiere drei hintereinander */
  private ray(f: Foe, dt: number, p: Sailor | null, players: Sailor[]) {
    f.shotCd -= dt; f.windup = Math.max(0, f.windup - dt);
    f.warn = f.windup > 0 ? 1 : 0;
    if (p) {
      const ax = p.x - f.x, az = p.z - f.z, d = Math.hypot(ax, az) || 1;
      let tx: number, tz: number;
      if (d < 17) { tx = f.x - (ax / d) * 14; tz = f.z - (az / d) * 14; }
      else if (d > 30) { tx = p.x + p.vx; tz = p.z + p.vz; }
      else { tx = f.x - (az / d) * 14 + ax * 0.15; tz = f.z + (ax / d) * 14 + az * 0.15; }
      this.steer(f, dt, tx, tz, RAY.speed * (f.elite ? 1.1 : 1), 2.2);
      if (f.shotCd <= 0 && d < RAY.reach) {
        f.shotCd = RAY.cd[0] + R() * RAY.cd[1]; f.windup = RAY.wind;
        for (const m of rayMarks(p, f.rank !== 'normal')) this.strike(f, m, RAY.dmg * f.dmgMul, players);
      }
    } else {
      f.wander += dt * 0.3;
      this.steer(f, dt, f.spawnX + Math.cos(f.wander) * 20, f.spawnZ + Math.sin(f.wander * 1.3) * 20, 6, 1.4);
      if (f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + dt * f.maxHp * 0.03);
    }
  }

  /** Glutdrache: kommt nahe, bäumt sich auf und speit einen Feuerkegel nach vorn (dreht dabei nicht mit) */
  private drake(f: Foe, dt: number, p: Sailor | null, players: Sailor[]) {
    f.shotCd -= dt;
    const breathing = f.windup > 0;
    if (breathing) { f.windup -= dt; f.speed = 0; }
    f.warn = f.windup > DRAKE.breath ? 1 : 0;
    f.lunge = f.windup > 0 && f.windup <= DRAKE.breath ? 1 : 0;
    if (p && !breathing) {
      const d = Math.hypot(p.x - f.x, p.z - f.z);
      const g = d < 17 ? { x: f.x - (p.x - f.x), z: f.z - (p.z - f.z) } : { x: p.x + p.vx * 0.5, z: p.z + p.vz * 0.5 };
      this.steer(f, dt, g.x, g.z, DRAKE.speed * (d > 22 ? 1.35 : 0.8) * (f.elite ? 1.1 : 1), 1.7);
      const want = Math.atan2(p.x + p.vx * 0.5 - f.x, p.z + p.vz * 0.5 - f.z);
      if (f.shotCd <= 0 && d < DRAKE.reach && Math.abs(wrap(want - f.h)) < 0.5) {
        f.h = want;
        f.shotCd = DRAKE.cd[0] + R() * DRAKE.cd[1]; f.windup = DRAKE.wind + DRAKE.breath;
        const m = drakeMark(f.x, f.z, f.h);
        this.ev.mark(-f.id, m);
        for (let k = 0; k < DRAKE.ticks; k++) this.later(m.dur + (k + 0.4) * DRAKE.breath / DRAKE.ticks, () => {
          if (!f.alive) return;
          for (const q of players) if (q.alive && !this.safe(q.x, q.z) && markHits(m, q.x, q.z, SHIP_DIMS[q.ship].hb)) this.ev.hitPlayer(-f.id, q.id, Math.round(DRAKE.dmg * f.dmgMul), 'glut', q.x, q.z);
        });
      }
    } else if (!p) {
      f.wander += dt * 0.16;
      this.steer(f, dt, f.spawnX + Math.cos(f.wander) * 18, f.spawnZ + Math.sin(f.wander) * 18, 5, 1.1);
      if (f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + dt * f.maxHp * 0.03);
    }
    const g = DRAKE.gap * f.size;
    f.pts[0].x = f.x; f.pts[0].z = f.z;
    for (let i = 1; i < f.pts.length; i++) {
      const a = f.pts[i - 1], b = f.pts[i], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
      b.x = a.x + (dx / l) * g; b.z = a.z + (dz / l) * g;
    }
  }

  /** Bosse: Sperrfeuer auf den Kurs des Ziels, unter halbem Rumpf dichter und öfter */
  private barrage(f: Foe, dt: number, p: Sailor | null, players: Sailor[]) {
    if (!p) { f.dashCd = 4; return; }
    f.dashCd -= dt;
    if (f.dashCd > 0 || Math.hypot(p.x - f.x, p.z - f.z) > BARRAGE.reach) return;
    const rage = f.hp < f.maxHp * 0.5;
    f.dashCd = BARRAGE.cd * (rage ? 0.7 : 1) + R() * 2;
    for (const m of barrageMarks(p, R, rage, bossFx(this.zn.id))) this.strike(f, m, BARRAGE.dmg * f.dmgMul, players);
  }

  /** Kettenblitz eines Spielers: springt von Gegner zu Gegner und wird dabei schwächer. Gibt die getroffenen IDs zurück */
  zap(from: { id: number; x: number; z: number }, ids: number[], dmg: number): number[] {
    let at = { x: from.x, z: from.z }, reach = ZAP.range + 14, n = dmg;
    const hit: number[] = [];
    for (const id of ids.slice(0, 6)) {
      const f = this.foes.find((q) => q.id === id && q.alive);
      if (!f || hit.includes(id) || Math.hypot(f.x - at.x, f.z - at.z) > reach) continue;
      hit.push(id);
      at = { x: f.x, z: f.z }; reach = ZAP.jump + 12;
      this.damage(f, from.id, n, 'zap', f.x, f.z);
      n *= ZAP.fall;
    }
    return hit;
  }

  private raider(f: Foe, dt: number, p: Sailor | null) {
    f.reload[1] = Math.max(0, f.reload[1] - dt); f.reload[-1] = Math.max(0, f.reload[-1] - dt);
    let holding = true;
    if (p) {
      const ax = p.x - f.x, az = p.z - f.z, d = Math.hypot(ax, az) || 1;
      let dx: number, dz: number;
      if (d > 30) { dx = ax / d; dz = az / d; }
      else {
        let px = -az / d, pz = ax / d;
        if (px * Math.sin(f.h) + pz * Math.cos(f.h) < 0) { px = -px; pz = -pz; }
        const corr = d < 18 ? -0.6 : d > 26 ? 0.5 : 0;
        dx = px + (ax / d) * corr; dz = pz + (az / d) * corr;
      }
      f.target = { x: f.x + dx * 25, z: f.z + dz * 25 };
      const aim = broadsideAim(f.x, f.z, f.h, p.x, p.z, f.range);
      if (f.windup > 0) {
        f.windup -= dt;
        if (f.windup <= 0) {
          const again = broadsideAim(f.x, f.z, f.h, p.x, p.z, f.range);
          if (p.alive && again.side === f.windSide && again.inArc && again.inRange) this.volley(f, p, f.windSide);
          f.reload[f.windSide] = f.reloadTime;
        }
      } else if (p.alive && aim.inArc && aim.inRange && f.reload[aim.side] <= 0) {
        f.windup = f.ghost ? 0.5 : 0.7; f.windSide = aim.side;
      }
      f.warn = f.windup > 0 ? 1 : 0;
    } else {
      f.warn = 0; f.windup = 0;
      f.wander += dt * 0.05;
      f.target = { x: f.spawnX + Math.cos(f.wander) * 40, z: f.spawnZ + Math.sin(f.wander) * 40 };
      holding = false;
      if (f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + dt * 20);
    }
    this.sail(f, dt, holding);
  }

  /** Schiffsfahrt wie world/ship.ts: Kurs halten, Fahrt aufnehmen, nicht aufs Land */
  private sail(f: Foe, dt: number, holding: boolean) {
    let desired = 0;
    const turnRate = 1.55 * (0.45 + 0.55 * Math.min(1, (f.speed / f.maxSpeed) * 1.5));
    const t = f.target;
    if (t) {
      const dx = t.x - f.x, dz = t.z - f.z, dist = Math.hypot(dx, dz);
      if (dist < 2.8 && !holding) f.target = null;
      else {
        const diff = wrap(Math.atan2(dx, dz) - f.h);
        f.h += clamp(diff * 2.6, -turnRate, turnRate) * dt;
        const align = 0.35 + 0.65 * Math.max(0, Math.cos(diff));
        const throttle = holding ? clamp((dist - 3) / 7, 0, 1) : clamp(dist / 26, 0.16, 1);
        desired = f.maxSpeed * throttle * align;
      }
    }
    const accel = desired > f.speed ? 5.5 : 7;
    f.speed += clamp(desired - f.speed, -accel * dt, accel * dt);
    if (f.hooked > 0) f.speed = Math.min(f.speed, f.maxSpeed * 0.45);
    if (f.chilled > 0) f.speed = Math.min(f.speed, f.maxSpeed * 0.5);
    const fx = Math.sin(f.h), fz = Math.cos(f.h);
    const L = SHIP_DIMS[f.design].hl * 2 * f.size;
    const look = L / 2 + 0.8 + f.speed * 0.25;
    if ((this.hm.heightAt(f.x + fx * look, f.z + fz * look) > -0.9 || this.hm.heightAt(f.x + fx * 3, f.z + fz * 3) > -0.9) && f.speed > 0) f.speed = Math.max(0, f.speed - 30 * dt);
    f.x = clamp(f.x + fx * f.speed * dt, -HALF + 10, HALF - 10);
    f.z = clamp(f.z + fz * f.speed * dt, -HALF + 10, HALF - 10);
  }

  private volley(f: Foe, p: Sailor, side: number) {
    const guns = CANNONS[f.design];
    const dims = SHIP_DIMS[f.design];
    const per = 26 * f.dmgMul * 3 / guns.length;
    const s = Math.sin(f.h), c = Math.cos(f.h);
    guns.forEach((cz, i) => {
      const lx = side * (dims.hb * f.size + 0.6), lz = cz * f.size;
      const mx = f.x + lx * c + lz * s, mz = f.z - lx * s + lz * c;
      const a = lead(mx, mz, p.x, p.z, p.vx, p.vz, BALL_SPEED);
      const dist = Math.hypot(a.x - mx, a.z - mz);
      const spread = (0.8 + dist * 0.036) * Math.sqrt(R()), ang = R() * Math.PI * 2;
      const ix = a.x + Math.cos(ang) * spread, iz = a.z + Math.sin(ang) * spread;
      const dur = Math.max(0.25, dist / BALL_SPEED), delay = i * 0.07 + 0.05;
      this.ev.shot(-f.id, 'ball', [mx, 1.05, mz], [ix, 1.3, iz], dur, delay, p.id);
      const dmg = Math.round(per * (0.9 + R() * 0.2));
      this.later(delay + dur, () => { if (this.playerAt(p, ix, iz, 0.45)) this.ev.hitPlayer(-f.id, p.id, dmg, 'iron', ix, iz); });
    });
  }

  // ------------------------------------------------------------------ Hilfen
  private timers: { at: number; fn: () => void }[] = [];
  private clock = 0;
  later(sec: number, fn: () => void) { this.timers.push({ at: this.clock + sec, fn }); }
  /** Treffer an einem Spieler – dort, wo er jetzt ist */
  playerAt(p: Sailor, x: number, z: number, pad: number) { return p.alive && !this.safe(p.x, p.z) && hullHit(p.ship, p.x, p.z, p.h, x, z, pad); }
  tick(dt: number) {
    this.clock += dt;
    const due = this.timers.filter((q) => q.at <= this.clock);
    this.timers = this.timers.filter((q) => q.at > this.clock);
    for (const q of due) q.fn();
  }

  /** kompakter Zustand aller Gegner für die Schnappschüsse */
  snap(): number[][] {
    return this.foes.map((f) => {
      const flags = (f.alive ? FoeFlag.alive : 0) | (f.elite ? FoeFlag.elite : 0) | (f.ghost ? FoeFlag.ghost : 0) | (f.boss ? FoeFlag.boss : 0) | (f.rank === 'shiny' ? FoeFlag.shiny : 0) | (f.rank === 'legend' ? FoeFlag.legend : 0)
        | (f.warn > 0 ? FoeFlag.warn : 0) | (f.lunge > 0 ? FoeFlag.lunge : 0) | (f.burn > 0 ? FoeFlag.burn : 0) | (f.escort ? FoeFlag.escort : 0) | (f.windSide < 0 ? FoeFlag.starboard : 0) | (f.galleon ? FoeFlag.galleon : 0);
      return [f.id, FOE_CODE[f.kind], +f.x.toFixed(2), +f.z.toFixed(2), +f.h.toFixed(3), +f.speed.toFixed(2), Math.max(0, Math.round(f.hp)), f.maxHp, flags, f.level, DESIGN_CODE[f.design]];
    });
  }
}

export const DESIGN_CODE: Record<ShipKind, number> = { floss: 0, kutter: 1, schoner: 2, fregatte: 3, panzerbarke: 4, irrlicht: 5, sturmvogel: 6, flutbrecher: 7, glimmerklipper: 8, nebelgaleone: 9, nebelkaiserin: 10, schillerschoner: 11, kalmarjaeger: 12, dampffregatte: 13, panzerkreuzer: 14, leviathan: 15, glimmertitan: 16, sturmrufer: 17, drachenboot: 18, glutbrecher: 19, sternenkoloss: 20 };
