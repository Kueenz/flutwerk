// Flutwerk-Server: liefert das Spiel aus und verbindet die Spieler (WebSocket unter /ws).
// Der Server entscheidet über PvP: prüft Feuerwinkel, Reichweite, Nachladen, Hafen und Neulingsschutz
// und löst jeden Schuss erst beim Aufschlag auf – wer rechtzeitig wendet, weicht aus.
import { createServer, IncomingMessage, ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { PROTO, MAX_PLAYERS, SNAP_HZ, PlayerInfo, PlayerState, ClientMsg, ServerMsg } from '../src/shared/protocol';
import { ShipKind, SHIP_DIMS, CANNONS, inSafe, PVP_MIN_LEVEL, broadsideAim, hullHit, lead, toLocal, BALL_SPEED, HARPOON_SPEED, ARC_SIN } from '../src/shared/rules';
import { World, Sailor } from './world';
import { killReward, headPrice, cleanWreck, wreckEmpty, WreckContent, GALLEON_CHEST, REVENGE_MS, WRECK_MS, GRAB_R, RANKS } from '../src/shared/pvp';
import { ZONES, ZoneDef, ZoneId } from '../src/world/zones';
import { HALF } from '../src/config';
import { Accounts, keyOf } from './accounts';

const PORT = Number(process.env.PORT || 2567);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const SHIPS = new Set(Object.keys(SHIP_DIMS));
const clampN = (v: unknown, a: number, b: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d);
const cleanText = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max) : '');

interface Player {
  id: number; ws: WebSocket; info: PlayerInfo; st: PlayerState;
  vx: number; vz: number; lastSt: number;
  reload: { [side: number]: number }; harpoonAt: number; bombAt?: number; zapAt?: number;
  hits: Map<number, number>; // wer hat mich wann zuletzt getroffen
  chatAt: number; chatN: number;
  /** schon eine Position vom Spiel erhalten? (die erste wird direkt übernommen) */
  placed: boolean;
  /** PvP in dieser Sitzung: versenkt, gesunken, laufende und beste Serie */
  kills: number; deaths: number; streak: number; best: number;
  /** wer hat mich wann versenkt (für Rache) */
  sankMe: Map<number, number>;
  sunkAt: number;
}
interface Crate { id: number; x: number; z: number; w: WreckContent; kind: 'wreck' | 'chest'; until: number; from?: string }
interface Pending { at: number; fn: () => void }

let nextId = 1;
const now = () => Date.now();

/** Sichtweite für schnelle Gegner-Updates (Meter, quadratisch um das Schiff) */
const INTEREST = 420;

class Room {
  players = new Map<number, Player>();
  private pending: Pending[] = [];
  readonly world: World;
  constructor(readonly no: number, readonly zn: ZoneDef) {
    // gemeinsame Welt: Gegner, Uhr, Wetter
    this.world = new World({
      shot: (from, kind, p0, p1, dur, delay, target) => this.broadcast({ t: 'shot', from, kind, ammo: 'iron', p0, p1, dur, delay, target }),
      hitPlayer: (from, to, dmg, ammo, x, z) => this.broadcast({ t: 'hit', from, to, dmg, ammo, x, z }),
      mark: (from, m) => this.broadcast({ t: 'mark', from, m }),
      hitFoe: (id, from, dmg, crit, x, z, bomb) => this.broadcast({ t: 'ehit', id, from, dmg, crit, x: +x.toFixed(2), z: +z.toFixed(2), ...(bomb ? { bomb: true } : {}) }),
      killFoe: (f, by, killer) => {
        this.broadcast({ t: 'ekill', id: f.id, kind: f.kind, level: f.level, xp: f.xp, gold: f.gold, elite: f.elite, ghost: f.ghost, boss: f.boss, escort: f.escort, rank: f.rank, ...(f.galleon ? { galleon: true } : {}), x: f.x, z: f.z, by, killer });
        // Goldgaleone: die Schatztruhe gehört dem, der sie zuerst birgt
        if (f.galleon) this.spawnCrate(f.x, f.z, GALLEON_CHEST, 'chest');
      },
      say: (text) => { this.broadcast({ t: 'event', text }); this.broadcast({ t: 'sys', text }); },
    }, zn);
  }
  /** Spieler, wie die Welt sie sieht */
  sailors(): Sailor[] {
    const t = now();
    return [...this.players.values()].map((p) => {
      const age = Math.min(0.3, (t - p.lastSt) / 1000);
      return { id: p.id, x: p.st.x + p.vx * age, z: p.st.z + p.vz * age, h: p.st.h, vx: p.vx, vz: p.vz, alive: p.st.alive, level: p.info.level, ship: (SHIPS.has(p.info.ship) ? p.info.ship : 'kutter') as ShipKind };
    });
  }

  get full() { return this.players.size >= MAX_PLAYERS; }

  send(p: Player, m: ServerMsg) { if (p.ws.readyState === WebSocket.OPEN) p.ws.send(JSON.stringify(m)); }
  broadcast(m: ServerMsg, except?: number) {
    const s = JSON.stringify(m);
    for (const p of this.players.values()) if (p.id !== except && p.ws.readyState === WebSocket.OPEN) p.ws.send(s);
  }

  join(ws: WebSocket, info: PlayerInfo, acct = false) {
    const p: Player = {
      id: nextId++, ws, info, st: { x: -30, z: 26, h: Math.PI / 2, s: 0, hp: 1000, mhp: 1000, alive: true },
      vx: 0, vz: 0, lastSt: now(), reload: { 1: 0, [-1]: 0 }, harpoonAt: 0, hits: new Map(), chatAt: 0, chatN: 0, placed: false,
      kills: 0, deaths: 0, streak: 0, best: 0, sankMe: new Map(), sunkAt: 0,
    };
    this.players.set(p.id, p);
    this.send(p, { t: 'welcome', id: p.id, room: this.no, time: now(), name: info.name, acct, players: [...this.players.values()].filter((o) => o !== p).map((o) => ({ id: o.id, info: o.info, st: o.st })) });
    for (const c of this.crates.values()) this.send(p, { t: 'crate', id: c.id, x: c.x, z: c.z, kind: c.kind, gold: c.w.gold, from: c.from });
    this.sendBoard();
    this.broadcast({ t: 'join', id: p.id, info }, p.id);
    this.broadcast({ t: 'sys', text: `${info.name} ist in See gestochen` }, p.id);
    log(`+ ${info.name} (#${p.id}) Raum ${this.no}, jetzt ${this.players.size}`);
    return p;
  }

  leave(p: Player) {
    if (!this.players.delete(p.id)) return;
    this.broadcast({ t: 'leave', id: p.id });
    this.broadcast({ t: 'sys', text: `${p.info.name} hat angelegt` });
    for (const o of this.players.values()) o.sankMe.delete(p.id);
    this.sendBoard();
    log(`- ${p.info.name} (#${p.id}) Raum ${this.no}, jetzt ${this.players.size}`);
  }

  /** Darf a auf b schiessen? Gibt einen Grund zurück, wenn nicht */
  pvpBlock(a: Player, b: Player): string | null {
    if (!a.st.alive || !b.st.alive) return 'Ziel ist nicht mehr da';
    if (inSafe(a.st.x, a.st.z, this.zn) || inSafe(b.st.x, b.st.z, this.zn)) return this.zn.harbor ? 'Im Hafen von Ankerstadt wird nicht geschossen' : 'Am Ankerplatz und an Aussenposten wird nicht geschossen';
    if (a.info.level < PVP_MIN_LEVEL) return `Neulingsschutz: Kämpfe gegen Spieler ab Stufe ${PVP_MIN_LEVEL}`;
    if (b.info.level < PVP_MIN_LEVEL) return `${b.info.name} steht unter Neulingsschutz`;
    return null;
  }

  onMsg(p: Player, m: ClientMsg) {
    switch (m.t) {
      case 'info': p.info = { ...sanitizeInfo(m.info, p.info.name), name: p.info.name }; this.broadcast({ t: 'info', id: p.id, info: p.info }, p.id); return;
      case 'st': {
        const t = now(), since = Math.max(0.05, (t - p.lastSt) / 1000);
        const x = clampN(m.x, -HALF, HALF, p.st.x), z = clampN(m.z, -HALF, HALF, p.st.z);
        // Plausibel? Ein Schiff kommt höchstens ~40 m/s weit (plus etwas Spielraum).
        // Kommen Pakete gebündelt an (Netz-Ruckler), wird die Position NICHT verworfen – sonst friert sie ein
        // und alle Schüsse gehen ins Leere. Stattdessen läuft der Server der Meldung begrenzt hinterher.
        const respawn = !p.st.alive && m.alive === true;
        const dx = x - p.st.x, dz = z - p.st.z, d = Math.hypot(dx, dz), allowed = 48 * since + 3;
        if (respawn || !p.placed || d <= allowed) { p.st.x = x; p.st.z = z; p.placed = true; }
        else { p.st.x += (dx / d) * allowed; p.st.z += (dz / d) * allowed; }
        p.st.h = clampN(m.h, -1e4, 1e4, p.st.h);
        p.st.s = clampN(m.s, 0, 75, 0);
        // Fahrt für das Vorhalten aus Kurs und Geschwindigkeit (ruhiger als Positionsdifferenzen)
        p.vx = Math.sin(p.st.h) * p.st.s; p.vz = Math.cos(p.st.h) * p.st.s;
        p.st.mhp = clampN(m.mhp, 1, 5e10, p.st.mhp);
        p.st.hp = clampN(m.hp, 0, p.st.mhp, p.st.hp);
        p.st.alive = m.alive !== false;
        p.lastSt = t;
        return;
      }
      case 'fire': return this.fire(p, m);
      case 'harpoon': return this.harpoon(p, m);
      case 'zap': {
        // Blitzspule: Kettenblitz auf nahe Gegner, höchstens alle 3,4 s
        const t = now();
        if (!p.st.alive || t < (p.zapAt ?? 0) || !Array.isArray(m.foes) || inSafe(p.st.x, p.st.z, this.zn)) return;
        const foes = this.world.zap({ id: p.id, x: p.st.x, z: p.st.z }, m.foes.filter((n) => typeof n === 'number'), clampN(m.dmg, 1, 2e8, 1));
        if (foes.length) { p.zapAt = t + 3400; this.broadcast({ t: 'zap', from: p.id, foes }); }
        return;
      }
      case 'bomb': {
        // Mörser: höchstens alle 4 s, höchstens 75 m weit, nicht aus dem Hafen
        const t = now();
        if (!p.st.alive || t < (p.bombAt ?? 0) || inSafe(p.st.x, p.st.z, this.zn)) return;
        const x = clampN(m.x, -HALF, HALF, p.st.x), z = clampN(m.z, -HALF, HALF, p.st.z);
        if (Math.hypot(x - p.st.x, z - p.st.z) > 78) return;
        p.bombAt = t + 4000;
        const kind = ['splitter', 'thermit', 'natrium', 'phosphor'].includes(m.kind) ? m.kind : 'splitter';
        const r = clampN(m.r, 4, 14, 9), delay = clampN(m.delay, 0.5, 3.5, 1.5);
        this.broadcast({ t: 'boom', from: p.id, kind, x0: p.st.x, z0: p.st.z, x, z, r, delay }, p.id);
        this.world.bomb(p.id, kind, x, z, clampN(m.dmg, 1, 1e8, 110), r, delay);
        return;
      }
      case 'sunk': return this.sunk(p, m);
      case 'grab': {
        const c = this.crates.get(m.id);
        if (!c || !p.st.alive) return;
        // grosszügig: Position kommt 12× pro Sekunde, das Schiff fährt bis 25 m/s
        if (Math.hypot(p.st.x - c.x, p.st.z - c.z) > GRAB_R + 10) return;
        this.crates.delete(c.id);
        this.broadcast({ t: 'crategone', id: c.id, by: p.id, kind: c.kind, w: c.w });
        return;
      }
      case 'chat': {
        const text = cleanText(m.text, 140);
        const t = now();
        if (!text) return;
        if (t - p.chatAt < 900) { p.chatN++; if (p.chatN > 3) return; } else p.chatN = 0;
        p.chatAt = t;
        this.broadcast({ t: 'chat', from: p.id, name: p.info.name, text });
        return;
      }
      case 'ping': this.send(p, { t: 'pong', c: m.c, time: now() }); return;
    }
  }

  /** Untergang eines Spielers: Kopfgeld, Serien, Rache, Ruhm und Wrackgut */
  private sunk(p: Player, m: Extract<ClientMsg, { t: 'sunk' }>) {
    const t = now();
    if (t - p.sunkAt < 4000) return; // doppelt gemeldet
    p.st.alive = false; p.sunkAt = t;
    // Kopfgeld nur, wenn der Angreifer wirklich vor Kurzem getroffen hat
    const by = typeof m.by === 'number' ? m.by : null;
    const hitAt = by !== null ? p.hits.get(by) ?? 0 : 0;
    const killer = by !== null && by !== p.id && t - hitAt < 20000 ? this.players.get(by) : undefined;
    p.hits.clear();
    const ended = p.streak;
    p.streak = 0;
    if (!killer) {
      this.broadcast({ t: 'sunk', id: p.id, by: null, bounty: null, ended });
      if (ended) this.sendBoard();
      return;
    }
    p.deaths++;
    const revenge = (killer.sankMe.get(p.id) ?? 0) > t - REVENGE_MS;
    const r = killReward({ killerLv: killer.info.level, victimLv: p.info.level, streak: killer.streak + 1, victimStreak: ended, revenge, mul: this.world.mods.pvp });
    if (!r.gank) {
      killer.kills++; killer.streak++; killer.best = Math.max(killer.best, killer.streak);
      if (revenge) killer.sankMe.delete(p.id);
      p.sankMe.set(killer.id, t);
    }
    // Wrackgut: was das Opfer verliert, treibt für alle im Wasser (nicht beim Abschlachten von Neulingen)
    const w = cleanWreck(m.wreck);
    const crate = !r.gank && !wreckEmpty(w) ? this.spawnCrate(p.st.x, p.st.z, w, 'wreck', p.info.name) : 0;
    this.broadcast({ t: 'sunk', id: p.id, by: killer.id, bounty: r.gank ? null : { gold: r.gold, xp: r.xp }, ruhm: r.ruhm, streak: killer.streak, head: headPrice(killer.streak, killer.info.level),
      revenge: r.revenge, gank: r.gank, ended, claimed: r.head, crate });
    log(`PvP: ${killer.info.name} versenkt ${p.info.name}${r.gank ? ' (ohne Lohn)' : ` · Serie ${killer.streak}${r.revenge ? ' · Rache' : ''}${r.head ? ` · Kopfgeld ${r.head}` : ''}`}`);
    this.sendBoard();
  }

  private crates = new Map<number, Crate>();
  private crateN = 1;
  spawnCrate(x: number, z: number, w: WreckContent, kind: 'wreck' | 'chest', from?: string) {
    const c: Crate = { id: this.crateN++, x: +x.toFixed(2), z: +z.toFixed(2), w, kind, until: now() + (kind === 'chest' ? WRECK_MS * 2 : WRECK_MS), from };
    this.crates.set(c.id, c);
    this.broadcast({ t: 'crate', id: c.id, x: c.x, z: c.z, kind, gold: w.gold, from });
    return c.id;
  }

  /** Rangliste an alle (nach jedem Untergang, Beitritt, Abschied) */
  sendBoard() {
    const rows = [...this.players.values()].map((o): [number, number, number, number, number, number] => [o.id, o.kills, o.deaths, o.streak, headPrice(o.streak, o.info.level), o.best]);
    this.broadcast({ t: 'board', rows });
  }

  /** Breitseite auf einen Gegner der gemeinsamen Welt */
  private fireFoe(p: Player, m: Extract<ClientMsg, { t: 'fire' }>) {
    const f = this.world.foes.find((x) => x.id === m.foe);
    if (!f || !f.alive || !p.st.alive) return;
    const side = m.side === -1 ? -1 : 1;
    const range = clampN(m.range, 20, 90, 40);
    const reload = clampN(m.reload, 1.0, 6, 3);
    const crit = clampN(m.crit, 0.1, 0.75, 0.1), critMul = clampN(m.critMul, 1.6, 4, 1.6);
    const t = now();
    if (t < p.reload[side]) return;
    const aim = broadsideAim(p.st.x, p.st.z, p.st.h, f.x, f.z, range + 8);
    if (aim.side !== side || aim.lz > ARC_SIN + 0.15 || !aim.inRange) return;
    p.reload[side] = t + reload * 850;
    const kind = (SHIPS.has(p.info.ship) ? p.info.ship : 'kutter') as ShipKind;
    const guns = CANNONS[kind];
    const per = clampN(m.dmg, 1, 1e8, 34) * clampN(m.beast, 1, 2, 1) * 3 / guns.length;
    const ammo = ['iron', 'fire', 'acid', 'lime', 'frost', 'chain'].includes(m.ammo) ? m.ammo : 'iron';
    const burn = clampN(m.burn, 0, 10, 6);
    const dims = SHIP_DIMS[kind];
    const s = Math.sin(p.st.h), c = Math.cos(p.st.h);
    guns.forEach((cz, i) => {
      const lx = side * (dims.hb + 0.6), lz = cz;
      const mx = p.st.x + lx * c + lz * s, mz = p.st.z - lx * s + lz * c;
      const vx = Math.sin(f.h) * f.speed, vz = Math.cos(f.h) * f.speed;
      const a = lead(mx, mz, f.x, f.z, vx, vz, BALL_SPEED);
      const dist = Math.hypot(a.x - mx, a.z - mz);
      const spread = (0.5 + dist * 0.022) * Math.sqrt(Math.random()), ang = Math.random() * Math.PI * 2;
      const ix = a.x + Math.cos(ang) * spread, iz = a.z + Math.sin(ang) * spread;
      const dur = Math.max(0.25, dist / BALL_SPEED), delay = i * 0.07;
      this.broadcast({ t: 'shot', from: p.id, kind: ammo === 'fire' ? 'fire' : 'ball', ammo, p0: [mx, 1.05, mz], p1: [ix, f.kind === 'raider' ? 1.3 : 0.8, iz], dur, delay, target: -f.id });
      const dmg = per * (0.9 + Math.random() * 0.2);
      this.pending.push({ at: t + (delay + dur) * 1000, fn: () => { if (this.world.hits(f, ix, iz, 0.45)) { if (ammo === 'fire') f.burnDps = Math.max(6, clampN(m.dmg, 1, 1e8, 24) / 4); this.world.damage(f, p.id, dmg, ammo, ix, iz, burn, 0, crit, critMul); } } });
    });
  }

  private harpoonFoe(p: Player, m: Extract<ClientMsg, { t: 'harpoon' }>) {
    const f = this.world.foes.find((x) => x.id === m.foe);
    if (!f || !f.alive || !p.st.alive) return;
    const t = now();
    if (t < p.harpoonAt) return;
    const { lx, lz } = toLocal(p.st.x, p.st.z, p.st.h, f.x, f.z);
    const d = Math.hypot(lx, lz);
    if (lz <= 0 || Math.abs(lx) / (d || 1) > 0.55 || d > 40) return;
    p.harpoonAt = t + 2400;
    const kind = (SHIPS.has(p.info.ship) ? p.info.ship : 'kutter') as ShipKind;
    const tipZ = SHIP_DIMS[kind].hl + 2.5;
    const sx = p.st.x + Math.sin(p.st.h) * tipZ, sz = p.st.z + Math.cos(p.st.h) * tipZ;
    const a = lead(sx, sz, f.x, f.z, Math.sin(f.h) * f.speed, Math.cos(f.h) * f.speed, HARPOON_SPEED);
    const dur = Math.hypot(a.x - sx, a.z - sz) / HARPOON_SPEED;
    this.broadcast({ t: 'shot', from: p.id, kind: 'harpoon', ammo: 'iron', p0: [sx, 2.2, sz], p1: [a.x, 0.8, a.z], dur, delay: 0, target: -f.id });
    // Harpune: Wesen 120, Schiffe 55 (der Spieler schickt den Wert für Wesen; Schiffe nehmen weniger)
    const base = clampN(m.dmg, 10, 1e8, 120) * (f.kind === 'raider' ? 55 / 120 : 1);
    const hold = clampN(m.hold, 1, 10, 3);
    this.pending.push({ at: t + dur * 1000, fn: () => { if (this.world.hits(f, a.x, a.z, 0.9)) this.world.damage(f, p.id, base, 'harpoon', a.x, a.z, 0, hold); } });
  }

  private fire(p: Player, m: Extract<ClientMsg, { t: 'fire' }>) {
    if (typeof m.foe === 'number') { this.fireFoe(p, m); return; }
    const b = this.players.get(m.target ?? -1);
    if (!b || b === p) return;
    const block = this.pvpBlock(p, b);
    if (block) { this.send(p, { t: 'deny', reason: block }); return; }
    const side = m.side === -1 ? -1 : 1;
    const range = clampN(m.range, 20, 90, 40);
    const reload = clampN(m.reload, 1.0, 6, 3);
    const t = now();
    if (t < p.reload[side]) return;
    const aim = broadsideAim(p.st.x, p.st.z, p.st.h, b.st.x, b.st.z, range + 6);
    if (aim.side !== side || aim.lz > ARC_SIN + 0.15 || !aim.inRange) return;
    p.reload[side] = t + reload * 850;
    const kind = (SHIPS.has(p.info.ship) ? p.info.ship : 'kutter') as ShipKind;
    const guns = CANNONS[kind];
    const per = clampN(m.dmg, 1, 1e8, 34) * 3 / guns.length;
    const ammo = ['iron', 'fire', 'acid', 'lime', 'frost', 'chain'].includes(m.ammo) ? m.ammo : 'iron';
    const dims = SHIP_DIMS[kind];
    const s = Math.sin(p.st.h), c = Math.cos(p.st.h);
    guns.forEach((cz, i) => {
      // Mündung: seitlich am Rumpf, längs an der Kanone
      const lx = side * (dims.hb + 0.6), lz = cz;
      const mx = p.st.x + lx * c + lz * s, mz = p.st.z - lx * s + lz * c;
      const a = lead(mx, mz, b.st.x, b.st.z, b.vx, b.vz, BALL_SPEED);
      const dist = Math.hypot(a.x - mx, a.z - mz);
      const spread = (0.5 + dist * 0.022) * Math.sqrt(Math.random()), ang = Math.random() * Math.PI * 2;
      const ix = a.x + Math.cos(ang) * spread, iz = a.z + Math.sin(ang) * spread;
      const dur = Math.max(0.25, dist / BALL_SPEED);
      const delay = i * 0.07;
      this.broadcast({ t: 'shot', from: p.id, kind: ammo === 'fire' ? 'fire' : 'ball', ammo, p0: [mx, 1.05, mz], p1: [ix, 1.3, iz], dur, delay, target: b.id });
      const dmg = Math.round(per * (0.9 + Math.random() * 0.2));
      this.pending.push({ at: t + (delay + dur) * 1000, fn: () => {
        if (!this.players.has(b.id) || !b.st.alive) return;
        // Treffer zählt da, wo das Ziel JETZT ist (inkl. Bewegung seit dem letzten Bericht)
        const age = Math.min(0.3, (now() - b.lastSt) / 1000);
        const bx = b.st.x + b.vx * age, bz = b.st.z + b.vz * age;
        const tk = (SHIPS.has(b.info.ship) ? b.info.ship : 'kutter') as ShipKind;
        if (!hullHit(tk, bx, bz, b.st.h, ix, iz, 0.45)) return;
        b.hits.set(p.id, now());
        this.broadcast({ t: 'hit', from: p.id, to: b.id, dmg, ammo, x: ix, z: iz });
      } });
    });
  }

  private harpoon(p: Player, m: Extract<ClientMsg, { t: 'harpoon' }>) {
    if (typeof m.foe === 'number') { this.harpoonFoe(p, m); return; }
    const b = this.players.get(m.target ?? -1);
    if (!b || b === p) return;
    const block = this.pvpBlock(p, b);
    if (block) { this.send(p, { t: 'deny', reason: block }); return; }
    const t = now();
    if (t < p.harpoonAt) return;
    const { lx, lz } = toLocal(p.st.x, p.st.z, p.st.h, b.st.x, b.st.z);
    const d = Math.hypot(lx, lz);
    if (lz <= 0 || Math.abs(lx) / (d || 1) > 0.55 || d > 40) return;
    p.harpoonAt = t + 2400;
    const kind = (SHIPS.has(p.info.ship) ? p.info.ship : 'kutter') as ShipKind;
    const tipZ = SHIP_DIMS[kind].hl + 2.5;
    const sx = p.st.x + Math.sin(p.st.h) * tipZ, sz = p.st.z + Math.cos(p.st.h) * tipZ;
    const a = lead(sx, sz, b.st.x, b.st.z, b.vx, b.vz, HARPOON_SPEED);
    const dur = Math.hypot(a.x - sx, a.z - sz) / HARPOON_SPEED;
    this.broadcast({ t: 'shot', from: p.id, kind: 'harpoon', ammo: 'iron', p0: [sx, 2.2, sz], p1: [a.x, 0.8, a.z], dur, delay: 0, target: b.id });
    const dmg = Math.round(clampN(m.dmg, 10, 1e8, 55));
    const hold = clampN(m.hold, 1, 10, 3);
    this.pending.push({ at: t + dur * 1000, fn: () => {
      if (!this.players.has(b.id) || !b.st.alive) return;
      const age = Math.min(0.3, (now() - b.lastSt) / 1000);
      const tk = (SHIPS.has(b.info.ship) ? b.info.ship : 'kutter') as ShipKind;
      if (!hullHit(tk, b.st.x + b.vx * age, b.st.z + b.vz * age, b.st.h, a.x, a.z, 0.9)) return;
      b.hits.set(p.id, now());
      this.broadcast({ t: 'hit', from: p.id, to: b.id, dmg, ammo: 'harpoon', x: a.x, z: a.z, hold });
    } });
  }

  /** Welt weiterrechnen (auch ohne Spieler läuft die Uhr) */
  step(dt: number) {
    this.world.tick(dt);
    this.world.update(dt, this.sailors());
  }

  tick() {
    const t = now();
    const due = this.pending.filter((q) => q.at <= t);
    this.pending = this.pending.filter((q) => q.at > t);
    for (const q of due) q.fn();
    for (const c of this.crates.values()) if (c.until < t) { this.crates.delete(c.id); this.broadcast({ t: 'crategone', id: c.id, by: 0, kind: c.kind }); }
  }

  private snapN = 0;
  snapshot() {
    if (!this.players.size) return;
    const time = now(), full = this.snapN++ % SNAP_HZ === 0;
    const p = [...this.players.values()].map((p): [number, number, number, number, number, number, number, number] => [p.id, +p.st.x.toFixed(2), +p.st.z.toFixed(2), +p.st.h.toFixed(3), +p.st.s.toFixed(2), Math.round(p.st.hp), Math.round(p.st.mhp), p.st.alive ? 1 : 0]);
    const rows = this.world.snap(), foes = this.world.foes;
    const hour = +this.world.hour.toFixed(3), storm = +this.world.storm.toFixed(3);
    // Sichtweite: nahe Gegner mit voller Rate, ferne nur einmal pro Sekunde (die Welt ist 2 km gross)
    for (const pl of this.players.values()) {
      const e = full ? rows : rows.filter((_, i) => { const f = foes[i]; return f.boss || f.ghost || f.galleon || (Math.abs(f.x - pl.st.x) < INTEREST && Math.abs(f.z - pl.st.z) < INTEREST); });
      this.send(pl, { t: 'snap', time, p, e, hour, storm });
    }
  }
}

function sanitizeInfo(i: Partial<PlayerInfo> | undefined, fallbackName = 'Kapitän'): PlayerInfo {
  return {
    name: cleanText(i?.name, 20) || fallbackName,
    ship: (SHIPS.has(String(i?.ship)) ? i!.ship : 'kutter') as ShipKind,
    sail: cleanText(i?.sail, 20) || 'klassisch',
    level: Math.round(clampN(i?.level, 1, 99, 1)),
    tag: cleanText(i?.tag, 4) || null,
    armor: clampN(i?.armor, 0, 0.6, 0),
    rank: Math.round(clampN(i?.rank, 0, RANKS.length - 1, 0)),
  };
}

const rooms: Room[] = [];
/** Raum im gewünschten Seegebiet; ist er voll, wird ein weiterer eröffnet */
const roomFor = (zone: unknown) => {
  const zn = ZONES[(typeof zone === 'string' && zone in ZONES ? zone : 'bucht') as ZoneId];
  return rooms.find((r) => r.zn === zn && !r.full) ?? (rooms.push(new Room(rooms.length + 1, zn)), rooms[rooms.length - 1]);
};
const log = (s: string) => console.log(new Date().toISOString().slice(11, 19), s);

// --- HTTP: das gebaute Spiel ausliefern ---------------------------------------
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2' };
async function serve(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname.startsWith('/api/')) {
    try { await accounts.http(req, res, url.pathname.slice(5)); }
    catch (e) {
      log(`Konto-Anfrage fehlgeschlagen: ${(e as Error).message}`);
      if (!res.headersSent) { res.writeHead(503, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); res.end(JSON.stringify({ err: 'Speicher gerade nicht erreichbar – gleich nochmal versuchen' })); }
    }
    return;
  }
  if (url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' }); // auch die Startseite auf einer anderen Adresse darf fragen
    res.end(JSON.stringify({ ok: true, konten: accounts.where, ...(accounts.dbError ? { datenbankFehler: accounts.dbError } : {}), rooms: rooms.map((r) => ({ zone: r.zn.id, players: r.players.size })) }));
    return;
  }
  if (url.pathname === '/start') { res.writeHead(301, { location: '/start/' }); res.end(); return; }
  const rel = url.pathname === '/' ? 'index.html' : url.pathname === '/start/' ? 'start/index.html' : url.pathname.replace(/^\/+/, '');
  const file = join(ROOT, rel);
  if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); res.end('nicht gefunden'); return; }
  const typ = extname(file), data = await readFile(file);
  const kopf: Record<string, string | number> = { 'content-type': TYPES[typ] ?? 'application/octet-stream', 'cache-control': url.searchParams.has('v') ? 'public, max-age=31536000, immutable' : rel.startsWith('start/') && typ !== '.html' ? 'public, max-age=86400' : 'no-cache' };
  // iPhones spielen Videos nur ab, wenn der Server Teilstücke liefert
  const teil = typ === '.mp4' ? /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '') : null;
  if (typ === '.mp4') kopf['accept-ranges'] = 'bytes';
  if (teil && (teil[1] || teil[2])) {
    const von = teil[1] ? Number(teil[1]) : Math.max(0, data.length - Number(teil[2])), bis = teil[1] && teil[2] ? Math.min(Number(teil[2]), data.length - 1) : data.length - 1;
    if (von > bis) { res.writeHead(416, { 'content-range': `bytes */${data.length}` }); res.end(); return; }
    res.writeHead(206, { ...kopf, 'content-range': `bytes ${von}-${bis}/${data.length}`, 'content-length': bis - von + 1 }); res.end(data.subarray(von, bis + 1)); return;
  }
  res.writeHead(200, { ...kopf, 'content-length': data.length });
  res.end(data);
}

const http = createServer((req, res) => { serve(req, res).catch(() => { res.writeHead(500); res.end(); }); });
const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 8 * 1024 });

wss.on('connection', (ws) => {
  let me: Player | null = null;
  let room: Room | null = null;
  let joining = false, closed = false;
  const hello = setTimeout(() => { if (!me) ws.close(); }, 10000);
  ws.on('message', (raw) => {
    let m: ClientMsg;
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (!m || typeof m !== 'object' || typeof (m as { t?: unknown }).t !== 'string') return;
    if (!me) {
      if (joining) return;
      if (m.t !== 'hello' || m.v !== PROTO) { ws.send(JSON.stringify({ t: 'deny', reason: 'Bitte die Seite neu laden (neue Version).' })); ws.close(); return; }
      clearTimeout(hello);
      joining = true;
      const hi = m;
      // Mit Konto: der Name gehört dem Konto. Gäste dürfen keinen Kontonamen tragen.
      (async () => {
        const info = sanitizeInfo(hi.info);
        const acc = hi.token ? await accounts.check(hi.token).catch(() => null) : null;
        if (acc) {
          info.name = acc.name;
          for (const r of rooms) for (const p of r.players.values()) if (keyOf(p.info.name) === acc.key && p.ws !== ws) p.ws.close(4001, 'anderswo angemeldet');
        } else if (await accounts.taken(info.name).catch(() => false)) info.name = `${info.name.slice(0, 14)} (Gast)`;
        if (closed) return;
        room = roomFor(hi.zone);
        me = room.join(ws, info, !!acc);
      })().catch(() => ws.close());
      return;
    }
    room!.onMsg(me, m);
  });
  ws.on('close', () => { closed = true; clearTimeout(hello); if (me && room) room.leave(me); });
  ws.on('error', () => ws.close());
});

setInterval(() => { for (const r of rooms) r.tick(); }, 25);
let lastStep = now();
setInterval(() => {
  const t = now(), dt = Math.min(0.1, (t - lastStep) / 1000);
  lastStep = t;
  for (const r of rooms) r.step(dt);
}, 50);
setInterval(() => { for (const r of rooms) r.snapshot(); }, 1000 / SNAP_HZ);

const accounts = new Accounts();
accounts.init().then((kind) => {
  log(`Konten: ${kind}${kind === 'Datei' ? (accounts.dbError ? ' – DATABASE_URL gesetzt, aber die Datenbank antwortet nicht!' : ' (ohne DATABASE_URL – auf Render ohne Festplatte gehen Konten bei Neustarts verloren)') : ''}`);
  http.listen(PORT, () => log(`Flutwerk-Server läuft auf Port ${PORT} (Spiel: http://localhost:${PORT}/, WebSocket: /ws)`));
});
