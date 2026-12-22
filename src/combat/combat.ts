// Kampfsystem: Zielerfassung, Breitseiten, Harpune, Schaden, Beute, Erfahrung, Untergang.
import { big } from '../shared/num';
import * as THREE from 'three';
import { Ship } from '../world/ship';
import { Heightmap } from '../world/heightmap';
import { Particles } from '../gfx/particles';
import { LIGHTS } from '../gfx/lights';
import { U } from '../gfx/uniforms';
import { Projectiles, Impact, leadAim } from './projectiles';
import { Loot, LootContent } from './loot';
import { PlayerUnit, Enemy, Serpent, Jelly, Raider, Crab, Kraken, EnemyCtx } from './units';
import { Bombs } from './bombs';
import { rollRank, LEGENDS, SHINY_TROPHY } from '../shared/collect';
import { EventMods, NO_MODS, eventMods, SLOT, galleonRoute } from '../shared/events';
import { GALLEON_CHEST } from '../shared/pvp';
import { cellOf } from '../world/grid';
import { ringOf, nearestSafe } from '../world/zones';
import { zone, tierAt } from '../world/zones';
import { HALF } from '../config';
import { inSafe } from '../shared/rules';
import { Unit, AmmoKind, DamageKind } from './types';
import { Progress, Stats, computeStats, AMMO_DEFS, xpNext, EnemyKind, ResKey, ShipKey, RES, ZONE_RES, BOMB_DEFS, BombKey, MORTAR_LEVEL, bombCd, collect } from '../game/progress';
import { ITEMS } from '../game/album';
import { HARBOR, SHIP_SPAWN, RUIN_CRANE } from '../world/layout';
import { rng } from '../noise';

export interface CombatEvents {
  number: (x: number, y: number, z: number, text: string, kind: 'dmg' | 'hurt' | 'gold' | 'xp' | 'heal' | 'info' | 'crit') => void;
  shake: (amount: number) => void;
  sound: (name: 'cannon' | 'splash' | 'hit' | 'harpoon' | 'bite' | 'spit' | 'kill' | 'level' | 'repair' | 'sink' | 'crit' | 'ghost' | 'elite' | 'horn', vol?: number) => void;
  toast: (text: string) => void;
  died: () => void;
  respawned: () => void;
  levelUp: (level: number) => void;
  /** Spieler getroffen (Anteil am Rumpf) – für den roten Bildrand */
  hurt?: (k: number) => void;
}

interface Pending { at: number; fn: () => void }

// Gegner und Boss kommen aus dem aktiven Seegebiet (world/zones.ts)

/** Markierungen auf dem Wasser: etwas zur Kamera hin versetzt, damit Wellen sie nicht zerschneiden */
const OVER = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -9000 } as const;

export class Combat {
  readonly group = new THREE.Group();
  readonly player: PlayerUnit;
  readonly enemies: Enemy[] = [];
  readonly projectiles: Projectiles;
  readonly loot = new Loot();
  target: Unit | null = null;
  ammo: AmmoKind = 'iron';
  stats!: Stats;
  harpoonCd = 0;
  repairCd = 0;
  readonly repairTime = 25;
  repairing = 0;
  private pending: Pending[] = [];
  private time = 0;
  private ring: THREE.Mesh;
  private ringMat: THREE.ShaderMaterial;
  private arcs: THREE.Group;
  private arcMats: THREE.ShaderMaterial[] = [];
  private splashI = 0;
  private burnTick = new Map<number, number>();
  private R = rng(4242);
  /** Ringe unter Gegnern: Warnung (rot) und Elite/Geist (gold/türkis) */
  private rings = new Map<number, { warn: THREE.Mesh; aura: THREE.Mesh }>();
  private ringGeo = new THREE.RingGeometry(1, 1.18, 40);
  private auraGeo = new THREE.RingGeometry(1, 1.06, 6, 1);
  ghostT = 90;
  private modsT = 0;
  night = 0;
  /** Sturmstärke 0..1 (mehr Elite-Gegner) */
  storm = 0;
  /** Mehrspieler: weitere Ziele (andere Spieler) und Weiterleitung an den Server */
  extraTargets?: () => Unit[];
  onNetFire?: (side: number, target: Unit) => void;
  onNetHarpoon?: (target: Unit) => void;
  /** Darf auf dieses Ziel geschossen werden? Gibt sonst den Grund zurück */
  netBlock?: (target: Unit) => string | null;
  /** wer mich zuletzt im PvP getroffen hat (für das Kopfgeld) */
  lastPvp: { id: number; at: number } | null = null;
  private denyT = 0;
  /** wurde ich in den letzten 15 s von einem Spieler getroffen? */
  pvpRecent() { return !!this.lastPvp && this.time - this.lastPvp.at < 15; }
  onGlimmer?: (n: number) => void;
  onKill?: (kind: EnemyKind, e: Enemy) => void;
  /** Ereignisse für Aufträge: Harpunentreffer, Volltreffer */
  onEvent?: (k: 'harpoon' | 'crit' | 'bomb') => void;
  /** laufende Welt-Events (aus der Uhrzeit) */
  mods: EventMods = { ...NO_MODS };
  /** Mörser */
  readonly bombs: Bombs;
  bombCdT = 0;
  /** Mehrspieler: Bombe an den Server melden */
  onNetBomb?: (kind: BombKey, x: number, z: number, dmg: number, r: number, delay: number) => void;
  /** Sichtung einer Legende (für Seekarte) */
  onSighting?: (e: Enemy) => void;
  /** Tiefenkalmar: in welchem Event-Fenster schon besiegt */
  private krakenDone = -1;
  onChange?: () => void;

  get gold() { return this.prog.gold; }
  set gold(v: number) { this.prog.gold = v; }
  get xp() { return this.prog.xp; }
  get harpoonTime() { return this.stats.harpoonCd; }
  get fireAmmo() { return this.prog.ammo.fire; }

  constructor(ship: Ship, readonly prog: Progress, private hm: Heightmap, private fx: { sparks: Particles; smoke: Particles; spray: Particles; debris: Particles }, private ev: CombatEvents) {
    this.player = new PlayerUnit(ship);
    this.player.level = prog.level;
    this.projectiles = new Projectiles(fx.smoke, fx.sparks);
    this.bombs = new Bombs(fx);
    this.group.add(this.projectiles.group, this.loot.group, this.bombs.group);
    this.loot.onPickup = (c, x, y, z) => this.pickup(c, x, y, z);
    // Gegner an tiefen Stellen verteilen
    const zn = zone();
    for (const s of zn.foes) {
      const p = this.deepNear(s.x, s.z);
      const e = s.kind === 'serpent' || s.kind === 'worm' ? new Serpent(p.x, p.z, s.kind === 'worm') : s.kind === 'jelly' ? new Jelly(p.x, p.z) : s.kind === 'crab' ? new Crab(p.x, p.z) : new Raider(p.x, p.z, s.design);
      e.tier = tierAt(zn, p.x, p.z);
      e.applySkin(zn.id);
      this.enemies.push(e);
      this.group.add(e.object3d);
      if (e instanceof Raider) { this.group.add(e.wake.mesh); e.ship.fire = fx.sparks; }
      this.rollElite(e);
    }
    // Zwischenboss bei den Ruinen
    if (zn.boss) {
      const B = zn.boss;
      const bp = this.deepNear(B.x, B.z);
      const boss = new Raider(bp.x, bp.z, B.design, 'boss');
      Object.assign(boss, { name: B.name, level: B.level, hp: B.hp, maxHp: B.hp, xp: B.xp, gold: [...B.gold], dmgMul: B.dmgMul });
      boss.ship.fire = fx.sparks;
      this.enemies.push(boss);
      this.group.add(boss.object3d, boss.wake.mesh);
    }
    ship.fire = fx.sparks;
    // Mündungsblitz
    // Zielring
    this.ringMat = new THREE.ShaderMaterial({
      uniforms: { uC: { value: new THREE.Color('#ff5a3a') }, uA: { value: 0.8 }, uR: { value: 5 }, uT: { value: 0 } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `varying vec2 vP; uniform vec3 uC; uniform float uA; uniform float uR; uniform float uT;
        // dünne Linie in Metern, unabhängig von der Ringgrösse
        float ln(float d, float w){ return 1.0 - smoothstep(w * 0.55, w, abs(d) * uR); }
        void main(){
          float r = length(vP), a = atan(vP.y, vP.x);
          float q = abs(fract(a / 1.5707963 + 0.5) - 0.5) * 2.0;
          float seg = smoothstep(0.2, 0.26, q);
          float outer = ln(r - 1.0, 0.16) * seg;
          float tick = step(q, 0.06) * smoothstep(0.86, 0.88, r) * (1.0 - smoothstep(1.06, 1.08, r));
          float inner = ln(r - 0.9, 0.07) * step(0.5, fract(a * 6.3662 - uT * 0.8)) * 0.7;
          float haze = smoothstep(0.55, 1.0, r) * (1.0 - smoothstep(1.0, 1.02, r)) * 0.16;
          gl_FragColor = vec4(uC * 1.7, clamp(outer + tick + inner + haze, 0.0, 1.0) * uA);
        }`,
      transparent: true, depthWrite: false, ...OVER,
    });
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.renderOrder = 41;
    this.ring.visible = false;
    this.group.add(this.ring);
    // Feuerbereiche der Breitseiten (Fächer auf dem Wasser)
    this.arcs = new THREE.Group();
    for (const side of [1, -1]) {
      const g = new THREE.RingGeometry(6.5, this.player.broadside.range, 32, 4, side > 0 ? -0.72 : Math.PI - 0.72, 1.44);
      g.rotateX(-Math.PI / 2);
      const mat = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color('#7fffd4') }, uA: { value: 0.1 }, uR: { value: this.player.broadside.range } },
        vertexShader: /* glsl */ `varying float vR; void main(){ vR = length(position.xz); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor; uniform float uA; uniform float uR; varying float vR;
          void main(){
            float edge = smoothstep(uR - 0.9, uR - 0.2, vR) * (1.0 - smoothstep(uR - 0.2, uR, vR));
            float body = (1.0 - smoothstep(6.0, uR * 0.55, vR)) * 0.22;
            gl_FragColor = vec4(uColor, (body + edge * 1.6) * uA);
            #include <colorspace_fragment>
          }`,
        transparent: true, depthWrite: false, ...OVER,
      });
      this.arcMats.push(mat);
      const m = new THREE.Mesh(g, mat);
      m.renderOrder = 6;
      this.arcs.add(m);
    }
    this.arcs.visible = false;
    this.group.add(this.arcs);
    this.refresh();
  }

  /** Werte aus dem Fortschritt neu berechnen (nach Upgrades, Crew, Talenten …) */
  refresh() {
    const st = computeStats(this.prog);
    const ship = this.player.ship;
    const ratio = ship.maxHp > 0 ? ship.hp / ship.maxHp : 1;
    ship.maxHp = st.maxHp;
    ship.hp = ship.alive ? Math.max(1, Math.round(st.maxHp * ratio)) : ship.hp;
    ship.maxSpeed = st.speed;
    ship.turnMul = st.turn;
    if (ship.designKey !== this.prog.ship && this.prog.ship !== 'floss') ship.setDesign(this.prog.ship);
    const b = this.player.broadside;
    b.reloadTime = st.reload;
    if (!this.stats || this.stats.range !== st.range) this.buildArcs(st.range);
    b.range = st.range;
    this.player.level = this.prog.level;
    this.stats = st;
    if (!this.prog.research[this.ammo] || (this.ammo !== 'iron' && this.prog.ammo[this.ammo] <= 0)) this.ammo = 'iron';
  }

  private buildArcs(range: number) {
    this.arcs.children.forEach((m, k) => {
      const side = k === 0 ? 1 : -1;
      const g = new THREE.RingGeometry(6.5, range, 32, 4, side > 0 ? -0.72 : Math.PI - 0.72, 1.44);
      g.rotateX(-Math.PI / 2);
      const mesh = m as THREE.Mesh;
      mesh.geometry.dispose();
      mesh.geometry = g;
      this.arcMats[k].uniforms.uR.value = range;
    });
  }

  get xpNext() { return xpNext(this.prog.level); }

  /** Seltenheit auswürfeln: Elite (nachts, im Sturm häufiger), schillernd, Legende */
  private rollElite(e: Enemy) {
    if (e.ghost || e.boss) return;
    const zn = zone();
    e.setRank(rollRank(this.R, { kind: e.kind, zone: zn.id, ring: ringOf(e.spawnX, e.spawnZ), night: this.night, storm: this.storm,
      legendAlive: this.enemies.some((x) => x !== e && x.legend && x.alive), shinyMul: this.mods.shiny * (this.stats?.shinyMul ?? 1), legendMul: this.mods.legend,
      eliteAdd: this.mods.eliteAdd * (e.kind === 'raider' || this.mods.raiderLoot === 1 ? 1 : 0.3) }));
    if (e.legend) this.onSighting?.(e);
  }

  /** Tiefenkalmar auftauchen lassen (Event) */
  spawnKraken(x: number, z: number) {
    if (this.enemies.some((e) => e.kind === 'kraken' && e.alive)) return null;
    const p = this.deepNear(x, z);
    const k = new Kraken(p.x, p.z);
    const T = tierAt(zone(), p.x, p.z);
    k.tier = T;
    k.maxHp = k.hp = Math.round(k.maxHp * T.hp); k.level += T.lvl; k.xp = Math.round(k.xp * T.reward);
    k.gold = [k.gold[0] * T.reward, k.gold[1] * T.reward]; k.dmgMul *= T.dmg;
    this.enemies.push(k);
    this.group.add(k.object3d);
    this.ev.sound('ghost');
    return k;
  }
  /** Tiefenkalmar taucht ab (Event vorbei) */
  dismissKraken() {
    const k = this.enemies.find((e) => e.kind === 'kraken' && e.alive && !e.puppet);
    if (k) { this.removeEnemy(k); this.ev.toast('Der Tiefenkalmar taucht ab in die Tiefe …'); }
  }

  // --- Mörser -------------------------------------------------------------
  get bombReady() { return this.prog.level >= MORTAR_LEVEL && this.bombCdT <= 0; }
  selectBomb(k: BombKey) {
    const d = BOMB_DEFS[k];
    if (!this.prog.bombResearch[k]) { this.ev.toast(`${d.name} ist noch nicht erforscht – ab ins Labor`); return; }
    this.prog.bomb = k;
    this.ev.toast(`Mörser geladen: ${d.name} (${this.prog.bombs[k]} Stück)`);
    this.onChange?.();
  }
  /** Bombe werfen: aufs Ziel (mit Vorhalt) oder 30 m voraus */
  throwBomb() {
    const p = this.player, k = this.prog.bomb, d = BOMB_DEFS[k];
    if (!p.alive) return;
    if (this.prog.level < MORTAR_LEVEL) { this.ev.toast(`Der Mörser kommt ab Stufe ${MORTAR_LEVEL}`); return; }
    if (this.bombCdT > 0) return;
    if (this.prog.bombs[k] <= 0) { this.ev.toast(`Keine ${d.name}n mehr – im Labor herstellen`); return; }
    if (this.safe(p.x, p.z)) { this.ev.toast('Im Hafen wird nicht gebombt'); return; }
    let tx = p.x + Math.sin(p.ship.heading) * 30, tz = p.z + Math.cos(p.ship.heading) * 30;
    const tg = this.target;
    if (tg && tg.alive) {
      const dist = Math.hypot(tg.x - p.x, tg.z - p.z);
      if (dist > 70) { this.ev.toast('Ziel zu weit für den Mörser (max. 70 m)'); return; }
      const ft = Bombs.flightTime(dist);
      tx = tg.x + tg.vx * ft; tz = tg.z + tg.vz * ft;
    }
    this.prog.bombs[k]--;
    this.bombCdT = bombCd(this.prog);
    const dmg = Math.round(d.dmg * this.stats.bombMul), r = d.radius;
    const dist = Math.hypot(tx - p.x, tz - p.z);
    this.ev.sound('cannon', 1);
    this.ev.shake(0.18);
    this.prog.stats.shotsFired++;
    if (this.netMode) {
      this.onNetBomb?.(k, tx, tz, dmg, r, Bombs.flightTime(dist));
      this.bombs.throw(k, p.x, p.z, tx, tz, (x, z) => { this.bombs.boom(k, x, z, r); this.ev.sound('kill', 0.9); this.ev.shake(0.3); });
    } else {
      this.bombs.throw(k, p.x, p.z, tx, tz, (x, z) => this.explode(k, x, z, dmg, r, true));
    }
    this.onChange?.();
  }
  /** Explosion im Einzelspiel: Flächenschaden nach Bombenart */
  private explode(k: BombKey, x: number, z: number, dmg: number, r: number, mine: boolean) {
    this.bombs.boom(k, x, z, r);
    this.ev.sound('kill', this.volumeAt(x, z) + 0.3);
    this.ev.shake(Math.max(0, 0.45 - Math.hypot(x - this.player.x, z - this.player.z) / 200));
    for (const e of [...this.enemies]) {
      if (!e.alive || e.puppet) continue;
      const dd = Math.hypot(e.x - x, e.z - z) - e.radius;
      if (dd > r) continue;
      const fall = 1 - 0.5 * Math.max(0, dd) / r;
      let n = dmg * fall;
      if (k === 'natrium' && e.isCreature) n *= 1.3;
      if (k === 'thermit') e.burning = Math.max(e.burning, 8);
      if (k === 'phosphor') { e.chilled = 6; e.corroded = 6; if (!e.boss) { e.aggro = false; e.warn = 0; } }
      this.damage(e, n, 'bomb', mine ? this.player : null, e.x, e.aimY, e.z);
      if (mine) { this.prog.stats.hits++; this.onEvent?.('bomb'); }
    }
  }

  /** Einzelspiel: Tiefenkalmar zum Event erscheinen lassen und danach abtauchen */
  krakenSpot: { x: number; z: number } | null = null;
  private krakenTick() {
    if (this.netMode) return;
    const slot = Math.floor(Date.now() / SLOT);
    const alive = this.enemies.some((e) => e.kind === 'kraken' && e.alive);
    if (this.mods.kraken && !alive && this.krakenDone !== slot && this.krakenSpot) {
      const k = this.spawnKraken(this.krakenSpot.x, this.krakenSpot.z);
      if (k) this.ev.toast(`Der Tiefenkalmar ist aufgetaucht – Feld ${cellOf(k.x, k.z)}! (Seekarte: M)`);
    } else if (!this.mods.kraken && alive) this.dismissKraken();
  }

  /** Einzelspiel: Goldgaleone zum Event Goldflotte (im Mehrspieler kommt sie vom Server) */
  private galleonN = 0;
  private galleonNext = 0;
  private galleonTick() {
    if (this.netMode) return;
    const g = this.enemies.find((e) => e.galleon && e.alive) as Raider | undefined;
    if (this.mods.galleon && !g && this.time >= this.galleonNext) this.spawnGalleon();
    else if (!this.mods.galleon && g) { this.dismissGalleon(g); this.ev.toast('Die Goldgaleone verschwindet am Horizont …'); }
  }
  spawnGalleon() {
    const route = galleonRoute((x, z) => this.hm.heightAt(x, z), Math.floor(Date.now() / 60000) + this.galleonN++);
    if (route.length < 8) { this.galleonNext = this.time + 60; return null; }
    const s0 = route[0];
    const g = new Raider(s0.x, s0.z, 'flutbrecher', 'gold');
    const T = tierAt(zone(), s0.x, s0.z);
    g.tier = T;
    g.maxHp = g.hp = Math.round(g.maxHp * T.hp); g.level += T.lvl; g.xp = Math.round(g.xp * T.reward);
    g.gold = [g.gold[0] * T.reward, g.gold[1] * T.reward]; g.dmgMul *= T.dmg;
    g.route = route; g.routeI = 1;
    g.ship.heading = Math.atan2(route[1].x - s0.x, route[1].z - s0.z);
    g.ship.fire = this.fx.sparks;
    this.enemies.push(g);
    this.group.add(g.object3d, g.wake.mesh);
    for (const sgn of [-1, 1]) {
      const pos = this.deepNear(g.x + sgn * 26, g.z - sgn * 18);
      const h = new Raider(pos.x, pos.z, 'schoner');
      h.tier = T; h.setRank('normal'); h.name = 'Geleitschiff';
      h.noRespawn = true; h.follow = g; h.ship.fire = this.fx.sparks;
      this.enemies.push(h);
      this.group.add(h.object3d, h.wake.mesh);
    }
    this.ev.toast(`Die Goldgaleone ist in Feld ${cellOf(g.x, g.z)} aufgetaucht – schwer bewacht und voller Gold! (Seekarte: M)`);
    this.ev.sound('horn');
    return g;
  }
  private dismissGalleon(g: Raider) {
    for (const e of [...this.enemies]) if (e === g || (e instanceof Raider && e.follow === g)) this.removeEnemy(e);
  }

  /** Nebelfahrer: taucht nachts selten auf, verschwindet bei Tagesanbruch */
  spawnGhost(near = false) {
    if (this.enemies.some((e) => e.ghost && e.alive)) return null;
    const p = this.player;
    let pos = { x: p.x + 60, z: p.z };
    for (let k = 0; k < 24; k++) {
      const a = this.R() * Math.PI * 2, r = near ? 50 + this.R() * 20 : 90 + this.R() * 60;
      const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      if (Math.abs(x) < HALF - 40 && Math.abs(z) < HALF - 40 && this.hm.heightAt(x, z) < -6 && !this.safe(x, z)) { pos = { x, z }; break; }
    }
    const g = new Raider(pos.x, pos.z, 'irrlicht', 'ghost');
    const T = tierAt(zone(), pos.x, pos.z);
    g.tier = T;
    g.maxHp = g.hp = Math.round(g.maxHp * T.hp); g.level += T.lvl; g.xp = Math.round(g.xp * T.reward);
    g.gold = [g.gold[0] * T.reward, g.gold[1] * T.reward]; g.dmgMul *= T.dmg;
    g.ship.fire = this.fx.sparks;
    this.enemies.push(g);
    this.group.add(g.object3d, g.wake.mesh);
    this.ev.toast('Nebel zieht auf … ein Geisterschiff gleitet durch die Nacht: der Nebelfahrer!');
    this.ev.sound('ghost');
    return g;
  }
  private removeEnemy(e: Enemy) {
    const i = this.enemies.indexOf(e);
    if (i >= 0) this.enemies.splice(i, 1);
    this.group.remove(e.object3d);
    if (e instanceof Raider) this.group.remove(e.wake.mesh);
    const r = this.rings.get(e.id);
    if (r) { this.group.remove(r.warn, r.aura); this.rings.delete(e.id); }
    if (this.target === e) this.target = null;
  }
  safe(x: number, z: number) { return inSafe(x, z); }

  private deepNear(x: number, z: number) {
    for (let r = 0; r < 60; r += 3) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (this.hm.heightAt(px, pz) < -6 && !this.safe(px, pz)) return { x: px, z: pz };
      }
    }
    return { x, z };
  }

  // --- Spieleraktionen ---------------------------------------------------
  lock(u: Unit | null) {
    this.target = u && u.alive ? u : null;
  }

  /** Nächstes Ziel in Reichweite durchschalten (Tab) */
  cycleTarget() {
    const p = this.player;
    const list = [...this.enemies, ...(this.extraTargets?.() ?? [])].filter((e) => e.alive && Math.hypot(e.x - p.x, e.z - p.z) < 90)
      .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    if (!list.length) { this.target = null; return; }
    const i = this.target ? list.indexOf(this.target as Enemy) : -1;
    this.target = list[(i + 1) % list.length];
  }

  selectAmmo(a: AmmoKind) {
    const d = AMMO_DEFS[a];
    if (!this.prog.research[a]) { this.ev.toast(`${d.name} ist noch nicht erforscht – ab ins Labor`); return; }
    if (a !== 'iron' && this.prog.ammo[a] <= 0) { this.ev.toast(`Keine ${d.name}n mehr – im Labor herstellen`); return; }
    this.ammo = a;
  }

  harpoon() {
    const p = this.player, ship = p.ship;
    if (!p.alive || this.harpoonCd > 0) return;
    this.harpoonCd = this.stats.harpoonCd;
    const tip = ship.bowTip();
    let tx = tip.x + ship.forwardX * 30, tz = tip.z + ship.forwardZ * 30;
    const t = this.target;
    if (t && t.alive && ((t as { netId?: number }).netId || (t as Enemy).foeId)) {
      // anderer Spieler: der Server wirft die Harpune
      const { lx, lz } = ship.toLocal(t.x, t.z);
      const d = Math.hypot(lx, lz);
      if (lz > 0 && Math.abs(lx) / d < 0.5 && d < 36) {
        const why = (t as Enemy).foeId ? null : this.netBlock?.(t);
        if (why) { this.harpoonCd = 0; this.ev.toast(why); return; }
        this.onNetHarpoon?.(t);
        this.ev.sound('harpoon');
        return;
      }
    }
    if (t && t.alive) {
      const { lx, lz } = ship.toLocal(t.x, t.z);
      const d = Math.hypot(lx, lz);
      if (lz > 0 && Math.abs(lx) / d < 0.5 && d < 36) {
        const a = leadAim(tip.x, tip.z, t, 70);
        tx = a.x; tz = a.z;
      }
    }
    const dist = Math.hypot(tx - tip.x, tz - tip.z);
    this.projectiles.fire({
      kind: 'harpoon', faction: 'player', owner: p, p0: tip, p1: new THREE.Vector3(tx, 0.8, tz), arc: 0.6, dur: dist / 70,
      dmg: 0, burn: 0, dmgKind: 'harpoon', rope: () => ship.bowTip(),
    });
    this.ev.sound('harpoon');
  }

  repair() {
    const p = this.player;
    if (!p.alive || this.repairCd > 0) return;
    if (p.hp >= p.maxHp) { this.ev.toast('Das Schiff ist unbeschädigt'); return; }
    this.repairCd = this.repairTime;
    this.repairing = 5;
    p.ship.burning = 0;
    this.ev.sound('repair');
    this.ev.toast('Reparatur läuft …');
  }

  // --- Feuern ------------------------------------------------------------
  private fireBroadside(ship: Ship, side: number, target: Unit, owner: Unit, isPlayer: boolean) {
    const kind: AmmoKind = isPlayer ? this.ammo : 'iron';
    if (isPlayer && kind !== 'iron') {
      this.prog.ammo[kind]--;
      if (this.prog.ammo[kind] <= 0) { this.prog.ammo[kind] = 0; this.ammo = 'iron'; this.ev.toast(`${AMMO_DEFS[kind].name}n verbraucht – zurück zu Eisen`); }
    }
    const muzzles = ship.muzzles(side);
    if (isPlayer) this.prog.stats.shotsFired += muzzles.length;
    // Gesamtschaden einer Breitseite ist unabhängig von der Kanonenzahl (die Klasse wirkt über den Schadensfaktor)
    const per = 3 / muzzles.length;
    const out = new THREE.Vector3(Math.cos(ship.heading) * side, 0, -Math.sin(ship.heading) * side);
    muzzles.forEach((m, i) => {
      this.pending.push({ at: this.time + i * 0.07 + (isPlayer ? 0 : 0.05), fn: () => {
        if (!owner.alive) return;
        const mp = ship.muzzles(side)[i];
        const a = leadAim(mp.x, mp.z, target, 46);
        const dist = Math.hypot(a.x - mp.x, a.z - mp.z);
        const spread = (isPlayer ? 0.5 + dist * 0.022 : (0.8 + dist * 0.036) * this.stats.enemySpread) * Math.sqrt(this.R());
        const ang = this.R() * Math.PI * 2;
        const ix = a.x + Math.cos(ang) * spread, iz = a.z + Math.sin(ang) * spread;
        const base = (isPlayer ? AMMO_DEFS[kind].dmg * this.stats.dmgMul : 26 * (owner as Enemy).dmgMul) * per;
        this.projectiles.fire({
          kind: kind === 'fire' ? 'fire' : 'ball', faction: owner.faction, owner, p0: mp, p1: new THREE.Vector3(ix, target.aimY, iz),
          arc: 1.4 + dist * 0.07, dur: Math.max(0.25, dist / 46), dmg: Math.round(base * (0.9 + this.R() * 0.2)), burn: kind === 'fire' ? this.stats.burnTime : 0,
          dmgKind: kind === 'iron' ? 'ball' : kind, tint: kind,
        });
        // Mündungsfeuer und Pulverdampf
        this.fx.sparks.emit({ x: mp.x, y: mp.y, z: mp.z, vx: out.x * 6, vz: out.z * 6, max: 0.14, s0: 3.2, s1: 1.2, r: 3, g: 1.8, b: 0.6, a: 1, fadeIn: 0.01 });
        for (let k = 0; k < 5; k++) {
          const sp = 3 + this.R() * 4;
          this.fx.smoke.emit({ x: mp.x, y: mp.y, z: mp.z, vx: out.x * sp + (this.R() - 0.5) * 1.5 + ship.velX * 0.5, vy: 0.6 + this.R(), vz: out.z * sp + (this.R() - 0.5) * 1.5 + ship.velZ * 0.5,
            drag: 1.6, max: 1.8 + this.R(), s0: 1.0, s1: 3.8, r: 0.86, g: 0.85, b: 0.82, a: 0.5, fadeIn: 0.03 });
        }
        this.muzzle(mp, out, ship, isPlayer ? 1 : this.volumeAt(mp.x, mp.z));
        if (i === 0) {
          this.turretFire(ship, isPlayer ? 1 : this.volumeAt(mp.x, mp.z));
          ship.kick(-side);
          this.ev.sound('cannon', isPlayer ? 1 : this.volumeAt(mp.x, mp.z));
          if (isPlayer) this.ev.shake(0.12);
        }
      } });
    });
  }

  /** Mehrspieler: eigene Salve auf einen Spieler – Munition, Mündungsfeuer, Klang (Kugeln zeigt das Server-Echo) */
  private netVolley(side: number) {
    const ship = this.player.ship, kind = this.ammo;
    if (kind !== 'iron') {
      this.prog.ammo[kind]--;
      if (this.prog.ammo[kind] <= 0) { this.prog.ammo[kind] = 0; this.ammo = 'iron'; }
    }
    const out = new THREE.Vector3(Math.cos(ship.heading) * side, 0, -Math.sin(ship.heading) * side);
    ship.muzzles(side).forEach((mp, i) => {
      this.pending.push({ at: this.time + i * 0.07, fn: () => {
        this.fx.sparks.emit({ x: mp.x, y: mp.y, z: mp.z, vx: out.x * 6, vz: out.z * 6, max: 0.14, s0: 3.2, s1: 1.2, r: 3, g: 1.8, b: 0.6, a: 1, fadeIn: 0.01 });
        for (let k = 0; k < 4; k++) this.fx.smoke.emit({ x: mp.x, y: mp.y, z: mp.z, vx: out.x * (3 + this.R() * 4), vy: 0.6 + this.R(), vz: out.z * (3 + this.R() * 4), drag: 1.6, max: 2, s0: 1, s1: 3.8, r: 0.86, g: 0.85, b: 0.82, a: 0.5, fadeIn: 0.03 });
        this.muzzle(mp, out, ship, 1);
      } });
    });
    this.turretFire(ship, 1);
    ship.kick(-side);
    this.ev.sound('cannon');
    this.ev.shake(0.12);
    this.prog.stats.shotsFired += ship.muzzles(side).length;
  }

  /** Mehrspieler: Geschoss eines Spielers darstellen (Treffer meldet der Server separat) */
  netShot(kind: 'ball' | 'fire' | 'harpoon' | 'spit', ammo: string, p0: number[], p1: number[], dur: number, delay: number, rope?: () => THREE.Vector3, foe = false) {
    const dist = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
    this.projectiles.fire({
      kind, faction: foe ? 'enemy' : 'rival', owner: this.player, p0: new THREE.Vector3(p0[0], p0[1], p0[2]), p1: new THREE.Vector3(p1[0], p1[1], p1[2]),
      arc: kind === 'harpoon' ? 0.6 : kind === 'spit' ? 3.5 : 1.4 + dist * 0.07, dur, dmg: 0, burn: 0, dmgKind: kind === 'harpoon' ? 'harpoon' : kind === 'spit' ? 'spit' : 'ball', tint: ammo, visual: true, delay, rope,
    });
  }

  /** Mehrspieler: ich wurde von einem anderen Spieler getroffen */
  pvpHit(from: number, dmg: number, ammo: string, x: number, z: number, hold?: number) {
    const p = this.player;
    if (!p.alive) return;
    if (from > 0) this.lastPvp = { id: from, at: this.time };
    const kind = (ammo === 'harpoon' ? 'harpoon' : ammo === 'iron' ? 'ball' : ammo) as DamageKind;
    this.damage(p, dmg, kind, null, x, p.aimY, z);
    if (ammo === 'fire') p.burning = Math.max(p.burning, 5);
    if (ammo === 'acid') p.corroded = 6;
    if (ammo === 'frost' || ammo === 'harpoon') p.chilled = Math.max(p.chilled, ammo === 'harpoon' ? (hold ?? 3) : 3);
    if (ammo === 'bite') { this.splash(x, z, 0.8); this.ev.sound('bite'); }
    else if (ammo === 'spit') this.ev.sound('hit', 0.7);
    else { this.splinters(x, 1.4, z); this.ev.sound('hit'); }
  }

  /** Mehrspieler: Treffer an einem Gegner der gemeinsamen Welt zeigen */
  foeHit(e: Enemy, dmg: number, crit: boolean, mine: boolean, x: number, z: number) {
    e.hitFlash();
    if (e.isCreature) this.ichor(e, x, e.aimY + 0.5, z, 10);
    else this.splinters(x, e.aimY + 0.6, z);
    if (!mine) return;
    this.prog.stats.hits++;
    if (crit) {
      this.ev.number(x, e.aimY + 3, z, `${big(dmg)}!`, 'crit');
      this.ev.sound('crit', 0.8);
      this.onEvent?.('crit');
      this.prog.stats.crits = (this.prog.stats.crits ?? 0) + 1;
    } else this.ev.number(x, e.aimY + 2.5, z, `-${big(dmg)}`, 'dmg');
    this.ev.sound('hit', 0.7);
  }

  /** Mehrspieler: Gegner kommen vom Server – lokale Gegner beiseitelegen bzw. zurückholen */
  private offline: Enemy[] | null = null;
  get netMode() { return this.offline !== null; }
  setNetFoes(list: Enemy[] | null) {
    if (list && !this.offline) {
      this.offline = [...this.enemies];
      for (const e of this.offline) { this.group.remove(e.object3d); if (e instanceof Raider) this.group.remove(e.wake.mesh); const r = this.rings.get(e.id); if (r) { r.warn.visible = r.aura.visible = false; } }
      this.enemies.length = 0;
      this.target = null;
    }
    if (list) {
      // Liste der Marionetten übernehmen (Objekte gehören dem Netz-Verwalter)
      for (const e of [...this.enemies]) if (!list.includes(e)) this.removeEnemy(e);
      for (const e of list) if (!this.enemies.includes(e)) { this.enemies.push(e); this.group.add(e.object3d); if (e instanceof Raider) this.group.add(e.wake.mesh); }
    } else if (this.offline) {
      for (const e of [...this.enemies]) this.removeEnemy(e);
      for (const e of this.offline) { this.enemies.push(e); this.group.add(e.object3d); if (e instanceof Raider) this.group.add(e.wake.mesh); }
      this.offline = null;
      this.target = null;
    }
  }

  /** Mehrspieler: Treffer an einem anderen Spieler zeigen */
  remoteHit(u: Unit, dmg: number, mine: boolean, x: number, z: number) {
    this.splinters(x, u.aimY + 0.6, z);
    this.burst(x, u.aimY + 0.8, z, 0.9);
    (u as { ship?: Ship }).ship?.hitFlash();
    if (mine) { this.ev.number(x, u.aimY + 2.5, z, `-${big(dmg)}`, 'dmg'); this.prog.stats.hits++; }
    this.ev.sound('hit', mine ? 0.8 : 0.4 * this.volumeAt(x, z) + 0.1);
  }

  private volumeAt(x: number, z: number) {
    const d = Math.hypot(x - this.player.x, z - this.player.z);
    return Math.max(0, 1 - d / 120);
  }

  // --- Schaden -----------------------------------------------------------
  private damage(u: Unit, n: number, kind: DamageKind, from: Unit | null, x: number, y: number, z: number) {
    if (!u.alive) return;
    if (u.corroded > 0) n *= 1.25;
    if (u === this.player) n *= 1 - this.stats.armor;
    if (kind === 'lime' && u.isCreature) n *= 1.8;
    if (kind === 'chain' && !u.isCreature) n *= 1.4;
    if (from === this.player && u !== this.player && ((u as Enemy).boss || (u as Enemy).legend)) n *= this.stats.bossMul;
    // Rostkrebs: dicker Panzer – Säure frisst ihn auf, alles andere prallt teilweise ab
    if ((u as Enemy).kind === 'crab') n *= kind === 'acid' ? 1.6 : kind === 'burn' ? 1 : 0.6;
    if (from === this.player && u !== this.player) n *= this.beastMul(u) * (u.isCreature ? this.stats.beastMul : this.stats.shipMul);
    // Volltreffer: jede zehnte Kugel trifft eine Schwachstelle (Pulvermischung erhöht die Chance)
    const crit = from === this.player && u !== this.player && kind !== 'burn' && this.R() < this.stats.crit;
    if (crit) n *= 1.6;
    n = Math.max(1, Math.round(n));
    if (u === this.player) {
      const died = this.player.ship.damage(n);
      this.player.ship.hitFlash();
      this.ev.hurt?.(n / this.player.maxHp);
      this.ev.number(x, y + 2.5, z, `-${big(n)}`, 'hurt');
      this.ev.shake(Math.min(0.7, 0.15 + n / 90));
      if (died) this.playerDied();
      return;
    }
    const e = u as Enemy;
    e.hp -= n;
    e.hitFlash();
    if (from === this.player && !this.safe(this.player.x, this.player.z)) e.aggro = true;
    if (crit) {
      this.ev.number(x, y + 3, z, `${n}!`, 'crit');
      this.ev.sound('crit', 0.8);
      this.onEvent?.('crit');
      this.prog.stats.crits = (this.prog.stats.crits ?? 0) + 1;
      this.ev.shake(0.12);
      for (let k = 0; k < 14; k++) {
        const a = this.R() * Math.PI * 2, sp = 4 + this.R() * 6;
        this.fx.sparks.emit({ x, y: y + 0.6, z, vx: Math.cos(a) * sp, vy: 2 + this.R() * 4, vz: Math.sin(a) * sp, grav: 8, drag: 1, max: 0.5, s0: 1.1, s1: 0.1, r: 3, g: 2.6, b: 1, a: 1, fadeIn: 0.01 });
      }
    } else this.ev.number(x, y + 2.5, z, `-${big(n)}`, 'dmg');
    if (e.hp <= 0) this.killed(e);
  }

  private onImpact(i: Impact) {
    const s = i.shot;
    if (s.kind === 'harpoon') {
      if (i.hit) {
        const u = i.hit;
        const dmg = (u.isCreature ? 120 : 55) * this.stats.harpoonMul * this.beastMul(u);
        u.hooked = this.stats.harpoonHold;
        if (s.rope) this.projectiles.stick(u, s.rope, this.stats.harpoonHold, i.x, i.z, new THREE.Vector3().subVectors(s.p1, s.p0));
        this.damage(u, dmg, 'harpoon', s.owner, i.x, u.aimY, i.z);
        if (s.owner === this.player) this.onEvent?.('harpoon');
        this.ichor(u, i.x, 1, i.z, 14);
        this.ev.sound('hit');
      } else this.splash(i.x, i.z, 0.6);
      return;
    }
    if (i.hit) {
      const u = i.hit;
      this.damage(u, s.dmg, s.dmgKind, s.owner, i.x, u.aimY, i.z);
      if (s.burn > 0) u.burning = Math.max(u.burning, s.burn);
      if (s.dmgKind === 'acid') u.corroded = 6;
      if (s.dmgKind === 'frost') u.chilled = 3;
      if (s.dmgKind === 'chain' && !u.isCreature) u.chilled = 4;
      if (s.faction === 'player') this.prog.stats.hits++;
      if (u.isCreature) this.ichor(u, i.x, u.aimY + 0.5, i.z, 12);
      else this.splinters(i.x, u.aimY + 0.6, i.z);
      this.burst(i.x, u.aimY + 0.8, i.z, u === this.player ? 1.1 : 0.9);
      this.ev.sound('hit', u === this.player ? 1 : 0.7 * this.volumeAt(i.x, i.z) + 0.3);
    } else {
      this.splash(i.x, i.z, s.kind === 'spit' ? 0.7 : 1);
      this.ev.sound('splash', this.volumeAt(i.x, i.z) * 0.8);
    }
  }

  /** Mündungsfeuer: Lichtblitz auf Wasser und Rumpf, Flammenzunge, Funken und Druckwelle im Wasser */
  private muzzle(mp: THREE.Vector3, out: THREE.Vector3, ship: Ship, near: number) {
    LIGHTS.flash(mp.x + out.x * 2.2, mp.y + 0.6, mp.z + out.z * 2.2, '#ff9c48', 8, 25, 0.24);
    if (near < 0.05) return;
    for (let k = 0; k < 3; k++) this.fx.sparks.emit({ x: mp.x + out.x * k * 0.7, y: mp.y, z: mp.z + out.z * k * 0.7, vx: out.x * 9 + ship.velX, vz: out.z * 9 + ship.velZ, max: 0.12 + k * 0.03, s0: 2.6 - k * 0.6, s1: 0.8, r: 4, g: 2.2 - k * 0.4, b: 0.7 - k * 0.2, a: 1, fadeIn: 0.005 });
    for (let k = 0; k < 6; k++) { const sp = 12 + this.R() * 14; this.fx.sparks.emit({ x: mp.x, y: mp.y, z: mp.z, vx: out.x * sp + (this.R() - 0.5) * 5, vy: this.R() * 4, vz: out.z * sp + (this.R() - 0.5) * 5, grav: 9, drag: 2.2, max: 0.35 + this.R() * 0.3, s0: 0.32, s1: 0.08, r: 4, g: 2, b: 0.5, a: 1, fadeIn: 0.005 }); }
  }

  /** Geschütztürme grosser Schiffe feuern sichtbar mit (der Schaden steckt schon in der Breitseite) */
  private turretFire(ship: Ship, near: number) {
    if (near < 0.05) return;
    ship.turretMuzzles().forEach((m, i) => this.pending.push({ at: this.time + 0.1 + i * 0.16, fn: () => {
      const mp = ship.turretMuzzles()[i] ?? m, a = ship.aim, l = a ? Math.hypot(a.x - mp.x, a.z - mp.z) || 1 : 1;
      const out = a ? new THREE.Vector3((a.x - mp.x) / l, 0, (a.z - mp.z) / l) : new THREE.Vector3(ship.forwardX, 0, ship.forwardZ);
      this.muzzle(mp, out, ship, near);
      for (let k = 0; k < 6; k++) { const sp = 4 + this.R() * 7; this.fx.smoke.emit({ x: mp.x, y: mp.y, z: mp.z, vx: out.x * sp, vy: 0.8 + this.R(), vz: out.z * sp, drag: 1.5, max: 2.4, s0: 1.4, s1: 5.4, r: 0.8, g: 0.79, b: 0.77, a: 0.5, fadeIn: 0.03 }); }
    } }));
  }

  /** Untergang: Feuerball, Druckwelle, Qualmsäule – je grösser der Gegner, desto mehr */
  private sinkBlast(x: number, z: number, k: number, creature: boolean) {
    LIGHTS.flash(x, 5, z, creature ? '#7affd0' : '#ff8030', 34 * k, 48 * Math.sqrt(k), 0.9);
    U.uSplash.value[this.splashI].set(x, z, U.uTime.value, 1.6);
    this.splashI = (this.splashI + 1) % U.uSplash.value.length;
    if (creature) return;
    for (let w = 0; w < Math.ceil(3 * k); w++) this.pending.push({ at: this.time + w * 0.16, fn: () => {
      const bx = x + (this.R() - 0.5) * 6 * k, bz = z + (this.R() - 0.5) * 6 * k;
      LIGHTS.flash(bx, 4, bz, '#ff9a40', 22, 34, 0.4);
      for (let n = 0; n < 7; n++) this.fx.sparks.emit({ x: bx + (this.R() - 0.5) * 2, y: 1 + this.R() * 2, z: bz + (this.R() - 0.5) * 2, vx: (this.R() - 0.5) * 4, vy: 2 + this.R() * 4, vz: (this.R() - 0.5) * 4, drag: 2, max: 0.35 + this.R() * 0.3, s0: 1.5, s1: 5.5, r: 3.6, g: 1.5, b: 0.35, a: 0.85, fadeIn: 0.02 });
      for (let n = 0; n < 5; n++) this.fx.smoke.emit({ x: bx, y: 2 + n * 0.5, z: bz, vx: (this.R() - 0.5) * 2, vy: 3 + this.R() * 3, vz: (this.R() - 0.5) * 2, drag: 0.7, max: 3.2 + this.R() * 1.5, s0: 2, s1: 8, r: 0.16, g: 0.14, b: 0.14, a: 0.62, fadeIn: 0.12 });
    } });
  }

  /** Einschlag: Feuerball mit Licht, Funkenregen */
  private burst(x: number, y: number, z: number, k = 1) {
    LIGHTS.flash(x, y + 1.5, z, '#ff8a3a', 6 * k, 18 + 9 * k, 0.3);
    for (let n = 0; n < 4; n++) this.fx.sparks.emit({ x: x + (this.R() - 0.5) * k, y: y + this.R() * 0.8, z: z + (this.R() - 0.5) * k, vy: 1.5, max: 0.2 + this.R() * 0.14, s0: 1.2 * k, s1: 3.4 * k, r: 3.4, g: 1.5, b: 0.4, a: 0.9, fadeIn: 0.01 });
    for (let n = 0; n < 9 * k; n++) { const a = this.R() * 6.283, sp = 5 + this.R() * 9; this.fx.sparks.emit({ x, y, z, vx: Math.cos(a) * sp, vy: 3 + this.R() * 7, vz: Math.sin(a) * sp, grav: 13, drag: 1, max: 0.5 + this.R() * 0.4, s0: 0.34, s1: 0.06, r: 4, g: 2.2, b: 0.7, a: 1, fadeIn: 0.005 }); }
  }

  private splash(x: number, z: number, k: number) {
    // Wassersäule: schmal und hoch, dann fällt sie als Schleier zurück
    for (let n = 0; n < 7 * k; n++) this.fx.spray.emit({ x: x + (this.R() - 0.5) * 0.5, y: 0.2 + n * 0.12, z: z + (this.R() - 0.5) * 0.5, vx: (this.R() - 0.5) * 0.7, vy: 9 + this.R() * 5 * k, vz: (this.R() - 0.5) * 0.7, grav: 15, drag: 0.5, max: 1.25, s0: 0.9, s1: 2.1, r: 0.95, g: 0.99, b: 1, a: 0.6, fadeIn: 0.02 });
    for (let n = 0; n < 16 * k; n++) {
      const a = this.R() * Math.PI * 2, sp = this.R() * 1.6;
      this.fx.spray.emit({ x: x + Math.cos(a) * 0.3, y: 0.2, z: z + Math.sin(a) * 0.3, vx: Math.cos(a) * sp, vy: 4 + this.R() * 5 * k, vz: Math.sin(a) * sp,
        grav: 11, drag: 0.6, max: 1.1, s0: 0.5, s1: 1.2, r: 1, g: 1, b: 1, a: 0.85, fadeIn: 0.02 });
    }
    // Wellenring im Wasser-Shader
    U.uSplash.value[this.splashI].set(x, z, U.uTime.value, k);
    this.splashI = (this.splashI + 1) % U.uSplash.value.length;
  }

  private splinters(x: number, y: number, z: number) {
    for (let n = 0; n < 12; n++) {
      const a = this.R() * Math.PI * 2, sp = 2 + this.R() * 5;
      const c = 0.35 + this.R() * 0.2;
      this.fx.debris.emit({ x, y, z, vx: Math.cos(a) * sp, vy: 3 + this.R() * 5, vz: Math.sin(a) * sp, grav: 14, drag: 0.4,
        max: 0.9 + this.R() * 0.5, s0: 0.45, s1: 0.3, r: c * 1.3, g: c * 0.85, b: c * 0.5, a: 1, fadeIn: 0.01 });
    }
    for (let n = 0; n < 3; n++) this.fx.smoke.emit({ x, y, z, vy: 1.4, vx: (this.R() - 0.5), vz: (this.R() - 0.5), drag: 1, max: 1.6, s0: 1.2, s1: 3.4, r: 0.4, g: 0.38, b: 0.36, a: 0.45, fadeIn: 0.05 });
  }

  private ichor(u: Unit, x: number, y: number, z: number, n: number) {
    const e = u as Enemy;
    const col = e.kind === 'jelly' ? [2.2, 0.8, 1.8] : e.kind === 'crab' ? [2.4, 1.0, 0.5] : e.kind === 'worm' ? [1.6, 2.4, 0.3] : [0.9, 2.2, 0.6];
    for (let k = 0; k < n; k++) {
      const a = this.R() * Math.PI * 2, sp = 1.5 + this.R() * 4;
      this.fx.sparks.emit({ x, y, z, vx: Math.cos(a) * sp, vy: 2 + this.R() * 4, vz: Math.sin(a) * sp, grav: 9, drag: 0.8,
        max: 0.6 + this.R() * 0.4, s0: 0.7, s1: 0.2, r: col[0], g: col[1], b: col[2], a: 1, fadeIn: 0.01 });
    }
  }

  private killed(e: Enemy) {
    e.kill();
    if (this.target === e) this.target = null;
    e.respawnT = e.boss ? 300 + this.R() * 120 : e.kind === 'serpent' ? 110 + this.R() * 60 : 35 + this.R() * 20;
    this.reward(e, true);
  }

  /** Mehrspieler: der Server meldet einen besiegten Gegner – Beute nur für Beteiligte */
  netKill(e: Enemy, mine: boolean) {
    if (e.alive) e.kill();
    if (this.target === e) this.target = null;
    this.reward(e, mine);
  }

  /** Effekt für alle; Beute, Erfahrung und Zähler nur, wenn ich beteiligt war */
  private reward(e: Enemy, mine: boolean) {
    if (!mine) {
      for (let k = 0; k < 30; k++) {
        const a = this.R() * Math.PI * 2, sp = 3 + this.R() * 8;
        this.fx.sparks.emit({ x: e.x, y: 1, z: e.z, vx: Math.cos(a) * sp, vy: 3 + this.R() * 7, vz: Math.sin(a) * sp, grav: 9, drag: 1.2, max: 0.8, s0: 0.9, s1: 0.1, r: 3, g: 1.8, b: 0.6, a: 1, fadeIn: 0.01 });
      }
      this.splash(e.x, e.z, 1.4);
      return;
    }
    const special = e.elite || e.ghost || e.boss || e.shiny || e.legend || e.galleon;
    const M = this.mods, zid = zone().id, kraken = e.kind === 'kraken';
    // Beute
    const gold = Math.round((e.gold[0] + this.R() * (e.gold[1] - e.gold[0])) * M.gold * (e.kind === 'raider' ? M.raiderLoot : 1));
    const fireChance = e.kind === 'raider' ? 0.7 : 0.3;
    const r = (a: number, b: number) => Math.round((a + this.R() * (b - a)) * this.stats.resMul);
    const res: Partial<Record<ResKey, number>> = kraken ? { algen: r(6, 10), salz: r(6, 10), kalk: r(4, 8) } : e.kind === 'crab' ? { schrott: r(2, 4), kalk: r(1, 3) } : e.kind === 'worm' ? { schwefel: r(2, 4), algen: r(1, 2) } : e.kind === 'jelly' ? { algen: r(1, 2), salz: r(0, 1) }
      : e.kind === 'serpent' ? { kalk: r(1, 2), salz: r(0, 1) } : { schwefel: r(2, 3), schrott: r(2, 3), salz: r(0, 1) };
    // seltener Rohstoff des Seegebiets (Perlmutt, Kupfer, Salpeter)
    const rare = ZONE_RES[zone().id];
    if (rare) res[rare] = (res[rare] ?? 0) + r(1, 3);
    if (special) for (const k of Object.keys(res) as ResKey[]) res[k] = (res[k] ?? 0) * (e.legend ? 4 : 2) + 1 + (e.boss ? 3 : 0);
    const content: LootContent = {
      gold: Math.round(gold * this.stats.goldMul),
      fire: this.R() < fireChance ? 3 + Math.floor(this.R() * (e.kind === 'raider' ? 9 : 4)) : 0,
      glimmer: Math.round((kraken ? 60 : e.legend ? 40 : e.ghost ? 15 : (e.kind === 'raider' ? 4 : e.kind === 'jelly' ? 1 : e.kind === 'serpent' ? 2 : 3) * (e.elite ? 3 : e.shiny ? 5 : 1) * Math.sqrt(e.tier.reward)) * this.stats.glimmerMul * M.glimmer),
      res,
      trophy: kraken ? 'kalmartinte' : e.legend ? LEGENDS[zid]?.trophy : e.shiny ? SHINY_TROPHY[e.kind] : e.boss ? (e.name === 'Kapitän Rostzahn' ? 'rostzahnsaebel' : 'bosskrone') : e.ghost ? 'nebelmarke'
        : this.R() < (e.elite ? 1 : 0.35) ? ({ jelly: 'quallenkern', serpent: 'aalzahn', raider: 'plundererflagge', crab: 'krebsschere', worm: 'saeuredruese' } as Record<string, string>)[e.kind] : undefined,
      trophyN: kraken ? 1 + (this.R() < 0.5 ? 1 : 0) : e.ghost ? Math.round((1 + (this.R() < 0.4 ? 1 : 0)) * M.marks) + (this.prog.crew.includes('wendelin') ? 1 : 0) : 1,
      tier: e.galleon ? 'gold' : e.boss || e.legend ? 'boss' : e.ghost ? 'ghost' : e.elite || e.shiny ? 'elite' : undefined,
    };
    if (e.galleon) content.trophy = undefined;
    this.prog.kills[e.kind]++;
    this.onKill?.(e.kind, e);
    this.loot.spawn(e.x, e.z, content, e.kind === 'raider' || special);
    if (e.boss) { this.prog.stats.bosses = (this.prog.stats.bosses ?? 0) + 1; this.ev.toast(`${e.name} ist versenkt! Die Beutekiste treibt im Wasser.`); this.ev.shake(0.8); }
    if (e.galleon) {
      this.ev.shake(0.8);
      // Einzelspiel: die Schatztruhe gehört dir (im Mehrspieler legt sie der Server – umkämpft)
      if (!this.netMode) {
        const c = GALLEON_CHEST;
        this.loot.spawn(e.x + 3, e.z + 2, { gold: c.gold, fire: 0, glimmer: c.glimmer, res: { ...c.res } as Partial<Record<ResKey, number>>, tier: 'gold' }, true);
        this.ev.toast('Die Goldgaleone sinkt! Ihre Schatztruhe treibt im Wasser.');
        this.galleonNext = this.time + 300;
      } else this.ev.toast('Die Goldgaleone sinkt! Schnell zur Schatztruhe – nur einer bekommt sie!');
    }
    if (e.ghost) this.prog.stats.ghosts++;
    else if (e.elite) this.prog.stats.elites++;
    if (kraken) { this.krakenDone = Math.floor(Date.now() / SLOT); this.ev.toast('Der Tiefenkalmar ist besiegt! Seine Tinte färbt das Meer schwarz.'); this.ev.shake(0.9); }
    else if (e.legend) this.ev.toast(`Legende besiegt: ${e.name}! Ein Stück für dein Album.`);
    else if (e.shiny) this.ev.toast(`${e.name} besiegt – ein schillerndes Sammelstück!`);
    else if (e.ghost) this.ev.toast('Der Nebelfahrer zerfällt zu Nebel – er hinterlässt Nebelmarken!');
    else if (e.elite) this.ev.toast(`${e.name} besiegt – fette Beute!`);
    if (special) this.ev.sound('elite');
    // Erfahrung
    const diff = Math.max(0.4, 1 + (e.level - this.player.level) * 0.2);
    const xp = Math.round(e.xp * diff * this.stats.xpMul * M.xp);
    this.addXp(xp);
    this.ev.number(e.x, 4, e.z, `+${big(xp)} EP`, 'xp');
    this.ev.sound('kill', this.volumeAt(e.x, e.z));
    // Effekt
    this.sinkBlast(e.x, e.z, e.boss || e.galleon || kraken ? 2.4 : e.elite || e.legend ? 1.5 : 1, e.isCreature);
    for (let k = 0; k < 40; k++) {
      const a = this.R() * Math.PI * 2, sp = 3 + this.R() * 8;
      this.fx.sparks.emit({ x: e.x, y: 1, z: e.z, vx: Math.cos(a) * sp, vy: 3 + this.R() * 7, vz: Math.sin(a) * sp, grav: 9, drag: 1.2,
        max: 0.8 + this.R() * 0.6, s0: 0.9, s1: 0.1, r: 3, g: 1.8, b: 0.6, a: 1, fadeIn: 0.01 });
    }
    this.splash(e.x, e.z, 1.4);
  }

  /** Erfahrung von aussen (Auftragsbelohnung) */
  grantXp(n: number) { this.addXp(n); }
  private addXp(n: number) {
    this.prog.xp += n;
    while (this.prog.xp >= this.xpNext) {
      this.prog.xp -= this.xpNext;
      this.prog.level++;
      this.refresh();
      const p = this.player;
      p.ship.hp = p.ship.maxHp;
      this.ev.levelUp(this.prog.level);
      this.ev.sound('level');
      for (let k = 0; k < 60; k++) {
        const a = (k / 60) * Math.PI * 2;
        this.fx.sparks.emit({ x: p.x + Math.cos(a) * 5, y: 1, z: p.z + Math.sin(a) * 5, vx: Math.cos(a) * 3, vy: 4 + this.R() * 3, vz: Math.sin(a) * 3,
          grav: 3, drag: 1, max: 1.3, s0: 0.9, s1: 0.1, r: 3, g: 2.4, b: 0.9, a: 1, fadeIn: 0.02 });
      }
    }
    this.onChange?.();
  }

  private beastMul(u: Unit) {
    const k = (u as Enemy).kind;
    return k && k !== ('player' as string) ? this.stats.beast[k as EnemyKind] ?? 1 : 1;
  }

  private pickup(c: LootContent, x: number, y: number, z: number) {
    this.prog.gold += c.gold;
    this.prog.stats.goldEarned += c.gold;
    this.ev.number(x, y + 1.5, z, `+${big(c.gold)} Gold`, 'gold');
    if (c.fire > 0) { this.prog.ammo.fire += c.fire; setTimeout(() => this.ev.number(x, y + 1.5, z, `+${c.fire} Brandkugeln`, 'info'), 250); }
    let delay = 500;
    for (const [k, n] of Object.entries(c.res ?? {})) {
      if (!n) continue;
      this.prog.res[k as ResKey] += n;
      const name = RES[k as ResKey]?.name ?? k;
      setTimeout(() => this.ev.number(x, y + 1.5, z, `+${n} ${name}`, 'info'), delay);
      delay += 250;
    }
    if (c.trophy) {
      const n = c.trophyN ?? 1;
      this.prog.trophies[c.trophy] = (this.prog.trophies[c.trophy] ?? 0) + n;
      collect(this.prog, c.trophy, n);
      const all = this.prog.collected[c.trophy], it = ITEMS[c.trophy];
      const next = it?.tiers.find((t) => t > all - n);
      const hit = it && next !== undefined && all >= next;
      const goal = c.trophy === 'nebelmarke' ? (all < 10 ? [10, 'das Irrlicht'] : all < 100 ? [100, 'die Nebelgaleone'] : all < 1000 ? [1000, 'die Nebelkaiserin'] : null) : null;
      const text = hit ? `Album: ${it.name} – ${next}× gesammelt, Medaille freigeschaltet!`
        : goal ? `+${n} Nebelmarke${n > 1 ? 'n' : ''} (${all}/${goal[0]} für ${goal[1]})`
        : `+${n} ${it?.name ?? 'Trophäe'} (${all} im Album)`;
      setTimeout(() => this.ev.toast(text), delay);
    }
    this.onChange?.();
    if (c.glimmer > 0) this.onGlimmer?.(c.glimmer);
    this.ev.sound('level', 0.35);
  }

  /** Gold, das beim letzten Untergang versunken ist (ein Teil wird im Mehrspieler zum Wrackgut) */
  lastLoss = 0;
  private playerDied() {
    this.target = null;
    this.ev.died();
    this.ev.sound('sink');
    for (const e of this.enemies) e.aggro = false;
    const lost = Math.floor(this.prog.gold * 0.25 * this.stats.lossMul);
    this.prog.gold -= lost;
    this.lastLoss = lost;
    this.prog.stats.sunk++;
    this.player.ship.onSunk = () => {
      // wieder flott am nächsten sicheren Liegeplatz (Ankerplatz oder Aussenposten)
      const zn = zone(), near = nearestSafe(zn, this.player.x, this.player.z);
      if (near.name === zn.port) this.player.ship.respawn(zn.spawn.x - 8, zn.spawn.z, zn.spawn.heading);
      else this.player.ship.respawn(near.x - 9, near.z + 4, Math.random() * 6.28);
      this.ev.respawned();
      if (lost > 0) this.ev.toast(`${lost} Gold sind mit dem Schiff versunken`);
    };
  }

  // --- Jedes Bild -------------------------------------------------------
  update(dt: number, t: number, lamps: number, night: number) {
    this.time += dt;
    this.night = night;
    // Welt-Events aus der Uhrzeit
    this.modsT -= dt;
    if (this.modsT <= 0) { this.modsT = 1; this.mods = eventMods(Date.now()); this.krakenTick(); this.galleonTick(); }
    this.bombCdT = Math.max(0, this.bombCdT - dt);
    this.bombs.update(dt);
    // Nebelfahrer: nachts gelegentlich (in der Nebelnacht auch bei Tag und öfter), bei Tag verschwindet er
    const wendelin = this.prog.crew.includes('wendelin') ? 0.7 : 1;
    if ((night > 0.6 || this.mods.ghosts) && !this.netMode) {
      this.ghostT -= dt;
      if (this.ghostT <= 0) { this.ghostT = (this.mods.ghosts ? 70 + this.R() * 50 : 150 + this.R() * 120) * wendelin; this.spawnGhost(); }
    }
    const p = this.player;
    p.broadside.update(dt);
    this.harpoonCd = Math.max(0, this.harpoonCd - dt);
    this.repairCd = Math.max(0, this.repairCd - dt);
    p.hooked = 0;
    // geplante Schüsse (gestaffelte Breitseite)
    const now = this.time;
    const due = this.pending.filter((q) => q.at <= now);
    this.pending = this.pending.filter((q) => q.at > now);
    for (const q of due) q.fn();

    // Reparatur und Hafen
    if (p.alive && this.repairing > 0) {
      this.repairing -= dt;
      p.ship.hp = Math.min(p.ship.maxHp, p.ship.hp + p.ship.maxHp * 0.07 * this.stats.repairMul * dt);
      if (this.R() < dt * 12) {
        const a = this.R() * Math.PI * 2;
        this.fx.sparks.emit({ x: p.x + Math.cos(a) * 2, y: 1.5, z: p.z + Math.sin(a) * 4, vy: 2, max: 0.8, s0: 0.6, s1: 0.1, r: 0.8, g: 2.4, b: 1.2, a: 1, fadeIn: 0.05 });
      }
    }
    if (p.alive && this.safe(p.x, p.z) && p.hp < p.maxHp) p.ship.hp = Math.min(p.maxHp, p.ship.hp + p.maxHp * 0.05 * dt);
    else if (p.alive && this.stats.seaRegen > 0 && p.hp < p.maxHp) p.ship.hp = Math.min(p.maxHp, p.ship.hp + p.maxHp * this.stats.seaRegen * dt);
    for (const u of [p as Unit, ...this.enemies]) { u.corroded = Math.max(0, u.corroded - dt); u.chilled = Math.max(0, u.chilled - dt); }
    if (p.chilled > 0) p.ship.speed = Math.min(p.ship.speed, p.ship.maxSpeed * 0.5);

    // Feuer an Bord und an Gegnern
    for (const u of [p as Unit, ...this.enemies]) {
      if (!u.alive || u.burning <= 0 || (u as Enemy).puppet) continue;
      if (u !== p) u.burning -= dt;
      const acc = (this.burnTick.get(u.id) ?? 0) + dt;
      if (acc >= 1) {
        this.burnTick.set(u.id, 0);
        this.damage(u, 6, 'burn', null, u.x, u.aimY, u.z);
      } else this.burnTick.set(u.id, acc);
      if (u !== p && (u as Enemy).kind !== 'raider' && this.R() < dt * 20) {
        this.fx.sparks.emit({ x: u.x + (this.R() - 0.5) * 2, y: u.aimY + 0.5, z: u.z + (this.R() - 0.5) * 2, vy: 3, max: 0.5, s0: 1, s1: 0.2, r: 2.6, g: 1, b: 0.25, a: 1, fadeIn: 0.05 });
      }
    }

    // Automatisches Feuern, sobald das Ziel in einer Breitseite liegt
    const tgt = this.target;
    if (tgt && !tgt.alive) this.target = null;
    if (p.alive && this.target) {
      const aim = p.broadside.aim(p.ship, this.target.x, this.target.z);
      if (aim.inArc && aim.inRange && p.broadside.ready(aim.side)) {
        if ((this.target as Enemy).foeId) {
          p.broadside.fired(aim.side); this.netVolley(aim.side); this.onNetFire?.(aim.side, this.target);
        } else if ((this.target as { netId?: number }).netId) {
          // anderer Spieler: nur feuern, wenn PvP erlaubt ist; über Treffer entscheidet der Server
          const why = this.netBlock?.(this.target);
          if (why) { if (this.time > this.denyT) { this.denyT = this.time + 6; this.ev.toast(why); } }
          else { p.broadside.fired(aim.side); this.netVolley(aim.side); this.onNetFire?.(aim.side, this.target); }
        } else {
          p.broadside.fired(aim.side);
          this.fireBroadside(p.ship, aim.side, this.target, p, true);
        }
      }
    }

    // Gegner
    const ctx: EnemyCtx = {
      player: p, hm: this.hm, t, night, lamps, safe: (x, z) => this.safe(x, z),
      spray: this.fx.spray, smoke: this.fx.smoke, sparks: this.fx.sparks,
      bite: (from, dmg) => {
        this.damage(p, dmg, 'bite', from, p.x, 1, p.z);
        this.splinters(from.x, 1.2, from.z);
        this.splash(from.x, from.z, 0.8);
        this.ev.sound('bite');
      },
      spit: (from, tx, tz, acid) => {
        const sy = 1.6;
        const a = leadAim(from.x, from.z, p, 19);
        const d = Math.hypot(a.x - from.x, a.z - from.z);
        const sp = (1.0 + d * 0.03) * Math.sqrt(this.R()), ang = this.R() * Math.PI * 2;
        void tx; void tz;
        this.projectiles.fire({ kind: 'spit', faction: 'enemy', owner: from, p0: new THREE.Vector3(from.x, sy, from.z),
          p1: new THREE.Vector3(a.x + Math.cos(ang) * sp, p.aimY, a.z + Math.sin(ang) * sp), arc: 3.5, dur: d / 19, dmg: Math.round((acid ? 30 : 26) * from.dmgMul), burn: 0, dmgKind: acid ? 'acid' : 'spit', tint: acid ? 'acid' : undefined });
        this.ev.sound('spit', this.volumeAt(from.x, from.z));
      },
      broadside: (from, side) => this.fireBroadside(from.ship, side, p, from, false),
    };
    for (const e of [...this.enemies]) {
      // ferne, ruhige Gegner schlafen (die Welt ist gross) – erst in Sichtweite rechnen und zeichnen
      const far = !e.puppet && e.alive && !e.aggro && !e.boss && !e.galleon && !(e instanceof Raider && e.follow) && (Math.abs(e.x - p.x) > 380 || Math.abs(e.z - p.z) > 380);
      if (far !== !!e.asleep) {
        e.asleep = far;
        e.object3d.visible = !far;
        if (e instanceof Raider) e.wake.mesh.visible = !far;
      }
      if (far) continue;
      e.update(dt, ctx);
      if (e.puppet) {
        e.look(t);
        if ((e.shiny || e.legend) && e.alive && !e.announced && Math.hypot(e.x - p.x, e.z - p.z) < 140) {
          e.announced = true;
          this.ev.toast(e.legend ? `Eine Legende! ${e.name} in Feld ${cellOf(e.x, e.z)}` : `Da schillert etwas: ${e.name} in der Nähe!`);
          this.ev.sound(e.legend ? 'ghost' : 'elite');
        }
        this.updateRings(e, t); continue;
      }
      if (e.noRespawn && !e.alive && e.deathT > 7) { this.removeEnemy(e); continue; }
      // Goldgaleone hat ihren Kurs zu Ende gefahren: entkommen
      if (e instanceof Raider && e.alive && e.escaped) { this.dismissGalleon(e); this.ev.toast('Die Goldgaleone ist entkommen – mit all ihrem Gold.'); this.galleonNext = this.time + 240; continue; }
      // Boss ruft bei halbem Rumpf Verstärkung
      if ((e.boss || e.galleon) && e.alive && !e.calledHelp && e.hp < e.maxHp * 0.5) {
        e.calledHelp = true;
        for (const sgn of [-1, 1]) {
          const pos = this.deepNear(e.x + sgn * 30, e.z - sgn * 20);
          const h = new Raider(pos.x, pos.z, e.galleon ? 'schoner' : 'kutter');
          h.noRespawn = true; h.aggro = true; h.name = e.galleon ? 'Geleitschiff' : 'Rostzahns Maat';
          if (e.galleon) { h.follow = e; h.tier = e.tier; h.setRank('normal'); h.name = 'Geleitschiff'; h.aggro = true; }
          h.ship.fire = this.fx.sparks;
          this.enemies.push(h);
          this.group.add(h.object3d, h.wake.mesh);
        }
        this.ev.toast(e.galleon ? 'Die Goldgaleone feuert Leuchtkugeln – zwei Geleitschiffe drehen bei!' : 'Rostzahn hisst die Signalflagge – zwei Maate eilen zu Hilfe!');
        this.ev.sound('elite');
      }
      if (e.ghost) {
        if (e.alive && night < 0.15 && !e.aggro && !this.mods.ghosts) { this.removeEnemy(e); this.ev.toast('Der Morgen vertreibt den Nebelfahrer'); continue; }
      }
      e.look(t);
      // Sichtung seltener Gegner melden
      if ((e.shiny || e.legend) && e.alive && !e.announced && Math.hypot(e.x - p.x, e.z - p.z) < 140) {
        e.announced = true;
        this.ev.toast(e.legend ? `Eine Legende! ${e.name} in Feld ${cellOf(e.x, e.z)} – das gibt ein Album-Stück.` : `Da schillert etwas: ${e.name} in der Nähe!`);
        this.ev.sound(e.legend ? 'ghost' : 'elite');
      }
      if (!e.alive && !e.noRespawn) {
        e.respawnT -= dt;
        // nur wiederkommen, wenn der Spieler nicht direkt daneben ist
        if (e.respawnT <= 0 && Math.hypot(p.x - e.spawnX, p.z - e.spawnZ) > 60) { e.revive(); this.rollElite(e); }
      }
      this.updateRings(e, t);
    }

    // Zusammenstösse: Schiffe gleiten nicht durcheinander, schnelle Treffer rammen
    if (p.alive && !this.netMode) this.collide(dt);

    // Geschosse
    // Marionetten (Mehrspieler) werden nur vom Server getroffen
    this.projectiles.update(dt, [p, ...this.enemies.filter((e) => !e.puppet)], (i) => this.onImpact(i));
    this.loot.update(dt, t, p.x, p.z, p.alive, this.fx.sparks);

    // Zielring und Feuerfächer, Geschütztürme drehen mit
    const tg = this.target;
    p.ship.aim = tg;
    for (const e of this.enemies) if (e instanceof Raider) e.ship.aim = e.aggro && e.alive ? p : null;
    this.ring.visible = !!tg;
    if (tg) {
      const r = (tg as Enemy).kind === 'raider' || (tg as { netId?: number }).netId ? 7.5 : tg.radius * 1.5 + 0.8;
      this.ring.position.set(tg.x, 0.35, tg.z);
      this.ring.scale.setScalar(r);
      this.ring.rotation.z = t * 0.8;
      this.ringMat.uniforms.uA.value = 0.7 + 0.2 * Math.sin(t * 5);
      this.ringMat.uniforms.uR.value = r; this.ringMat.uniforms.uT.value = t;
    }
    this.arcs.visible = !!tg && p.alive;
    if (this.arcs.visible) {
      this.arcs.position.set(p.x, 0.32, p.z);
      this.arcs.rotation.y = p.ship.heading;
      const aim = tg ? p.broadside.aim(p.ship, tg.x, tg.z) : null;
      [1, -1].forEach((side, k) => {
        const m = this.arcMats[k];
        const ready = p.broadside.ready(side);
        const active = !!aim && aim.side === side && aim.inArc && aim.inRange;
        m.uniforms.uColor.value.set(ready ? (active ? '#9dffcf' : '#7fe8d8') : '#ffb35c');
        m.uniforms.uA.value = active ? 0.32 : ready ? 0.12 : 0.1;
      });
    }
  }

  private ramCd = 0;
  /** Kreise entlang eines Schiffs (Bug, Mitte, Heck) bzw. ein Kreis für Wesen */
  private hull(u: Unit): { x: number; z: number; r: number }[] {
    const s = u === this.player ? this.player.ship : u instanceof Raider ? u.ship : null;
    if (!s) return [{ x: u.x, z: u.z, r: u.radius * 0.9 }];
    const fx = s.forwardX, fz = s.forwardZ, hl = s.halfL * 0.62, r = s.halfB * 0.95;
    return [{ x: s.x + fx * hl, z: s.z + fz * hl, r: r * 0.8 }, { x: s.x, z: s.z, r }, { x: s.x - fx * hl, z: s.z - fz * hl, r: r * 0.9 }];
  }
  private collide(dt: number) {
    this.ramCd = Math.max(0, this.ramCd - dt);
    const p = this.player, ps = p.ship;
    const A = this.hull(p);
    for (const e of this.enemies) {
      if (!e.alive || Math.hypot(e.x - p.x, e.z - p.z) > 22) continue;
      const B = this.hull(e);
      let best = 0, nx = 0, nz = 0, cx = 0, cz = 0;
      for (const a of A) for (const b of B) {
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.001, o = a.r + b.r - d;
        if (o > best) { best = o; nx = dx / d; nz = dz / d; cx = (a.x + b.x) / 2; cz = (a.z + b.z) / 2; }
      }
      if (best <= 0) continue;
      // auseinanderschieben: Wesen weichen stärker aus als Schiffe
      const share = e.isCreature ? 0.75 : 0.5;
      ps.x -= nx * best * (1 - share); ps.z -= nz * best * (1 - share);
      if (e instanceof Raider) { e.ship.x += nx * best * share; e.ship.z += nz * best * share; }
      else { e.x += nx * best * share; e.z += nz * best * share; }
      // Rammstoss: wie schnell fahren wir aufeinander zu?
      // nur die eigene Fahrt auf den Gegner zu zählt (ein heranschiessender Aal beisst ohnehin)
      const close = ps.velX * nx + ps.velZ * nz;
      if (close > 6 && this.ramCd <= 0) {
        this.ramCd = 1.2;
        const ram = ps.design.ram ? 2.6 : 1;
        const head = Math.max(0, ps.forwardX * nx + ps.forwardZ * nz); // mit dem Bug voran?
        this.damage(e, close * 7 * ram * (0.5 + head), 'ball', p, cx, e.aimY, cz);
        if (!e.isCreature) this.damage(p, close * (ps.design.ram ? 0.8 : 2.4), 'bite', e, cx, 1, cz);
        ps.speed *= 0.45;
        this.splinters(cx, 1.2, cz);
        this.splash(cx, cz, 1);
        this.ev.shake(0.45);
        this.ev.sound('hit');
        if (ram > 1 && head > 0.5) this.ev.number(cx, 4, cz, 'Rammstoss!', 'crit');
        e.aggro = true;
      }
    }
  }

  /** Warnring (rot, pulsierend) und Aura (Elite gold, Geist türkis) unter einem Gegner */
  private updateRings(e: Enemy, t: number) {
    let r = this.rings.get(e.id);
    if (!r) {
      const mk = (geo: THREE.BufferGeometry, color: string) => {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, ...OVER }));
        m.rotation.x = -Math.PI / 2; m.renderOrder = 40; m.visible = false;
        this.group.add(m);
        return m;
      };
      r = { warn: mk(this.ringGeo, '#ff4a2a'), aura: mk(this.auraGeo, e.ghost ? '#6fffe0' : e.boss ? '#ff7a4a' : '#ffd24a') };
      this.rings.set(e.id, r);
    }
    const base = e.kind === 'raider' ? (e instanceof Raider ? e.ship.halfL * 1.25 : 8.5) : e.radius * 1.6 + 1;
    r.warn.visible = e.alive && e.warn > 0;
    if (r.warn.visible) {
      const k = (t * 3) % 1;
      r.warn.position.set(e.x, 0.4, e.z);
      r.warn.scale.setScalar(base * (1.25 - k * 0.3));
      (r.warn.material as THREE.MeshBasicMaterial).opacity = 0.45 + 0.5 * (1 - k);
    }
    r.aura.visible = e.alive && (e.elite || e.ghost || e.boss || e.shiny || e.legend || e.galleon);
    if (r.aura.visible) {
      const am = r.aura.material as THREE.MeshBasicMaterial;
      if (e.shiny) am.color.setHSL((t * 0.3) % 1, 1, 0.6);
      else if (e.legend) am.color.set(LEGENDS[zone().id]?.glow ?? '#ffffff');
      else if (e.kind === 'kraken') am.color.set('#c48aff');
      else if (e.galleon) am.color.set('#ffc23a');
      r.aura.position.set(e.x, 0.36, e.z);
      r.aura.scale.setScalar(base * 1.1);
      r.aura.rotation.z = t * 0.6;
      (r.aura.material as THREE.MeshBasicMaterial).opacity = 0.5 + 0.25 * Math.sin(t * 3);
    }
  }

  /** Gegner unter einem Bildschirmpunkt finden */
  pick(cx: number, cy: number, camera: THREE.Camera, w: number, h: number) {
    let best: Unit | null = null, bestD = Infinity;
    const v = new THREE.Vector3();
    for (const e of [...this.enemies, ...(this.extraTargets?.() ?? [])] as Enemy[]) {
      if (!e.alive) continue;
      v.set(e.x, e.aimY, e.z).project(camera);
      if (v.z > 1) continue;
      const sx = (v.x * 0.5 + 0.5) * w, sy = (-v.y * 0.5 + 0.5) * h;
      // Bildschirmradius grob aus Abstand schätzen
      const camD = camera.position.distanceTo(new THREE.Vector3(e.x, 0, e.z));
      const rPx = Math.max(28, ((e.kind === 'raider' || !e.kind ? 6 : e.radius + 1.5) / camD) * h * 1.4);
      const d = Math.hypot(sx - cx, sy - cy);
      if (d < rPx && d < bestD) { bestD = d; best = e; }
    }
    return best;
  }
}
