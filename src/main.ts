import { big } from './shared/num';
import './style.css';
import * as THREE from 'three';
import { U, MAX_LIGHTS } from './gfx/uniforms';
import { Heightmap } from './world/heightmap';
import { buildTerrain } from './world/terrain';
import { buildVegetation } from './world/vegetation';
import { buildTown } from './world/town';
import { buildLandmarks } from './world/landmarks';
import { Ship } from './world/ship';
import { Glimmer } from './world/glimmer';
import { Life } from './world/life';
import { createWater } from './gfx/water';
import { Wake } from './gfx/wake';
import { Particles } from './gfx/particles';
import { DayNight } from './gfx/daynight';
import { Post } from './gfx/post';
import { CameraRig } from './gfx/camera';
import { setZone, ZONES, ZoneId, nearestSafe, safeAt } from './world/zones';
import { buildZoneMarks } from './world/zonemarks';
import { clamp, HALF } from './config';
import { Minimap } from './ui/minimap';
import { Sound } from './ui/sound';
import { Combat } from './combat/combat';
import { Hud } from './ui/hud';
import { loadProgress, saveProgress, SAILS, AMMO_ORDER, GUILDS, talentPoints, EnemyKind } from './game/progress';
import { ensureQuests, questEvent, Quest, QuestKind } from './game/quests';
import { Barks } from './ui/barks';
import { checkAchievements } from './game/achievements';
import { Net, defaultServer } from './net/net';
import { Remotes } from './net/remotes';
import { MpUi } from './net/mpui';
import { NetFoes } from './net/foes';
import { PvpUi } from './net/pvpui';
import { RANKS, rankOf, wreckOf, WANTED_AT, GANK_GAP, REVENGE_MS, streakTitle, WreckContent } from './shared/pvp';
import { RES } from './game/progress';
import type { Enemy } from './combat/units';
import type { PlayerInfo } from './shared/protocol';
import { inSafe, PVP_MIN_LEVEL } from './shared/rules';
import { AMMO_DEFS } from './game/progress';
import { Storm } from './gfx/storm';
import { Motes } from './gfx/motes';
import { LIGHTS } from './gfx/lights';
import { bakeTiles } from './gfx/tiles';
import { BED } from './gfx/seabed';
import { skyEnvironment } from './gfx/materials';
import { SEA } from './gfx/waves';
import { Menu } from './menu/menu';
import { HARBOR } from './world/layout';
import { loadProgress as loadProgress0 } from './game/progress';
import { Navigator, routeLength } from './game/nav';
import { Explore } from './game/explore';
import { makeRiddle } from './game/riddles';
import { RiddleDialog } from './ui/riddle';
import type { QuestCtx, QuestReward } from './game/quests';
import { ZONES as ALLZONES } from './world/zones';
import { SeaChart, ChartMarker, RING_NAME, RING_NOTE } from './ui/seachart';
import { cellOf, cellCenter } from './world/grid';
import { ringOf } from './world/zones';
import { BOMB_ORDER, BombKey } from './game/progress';
import { rollRelic } from './game/album';
import { activeEvents, krakenSpotFor, SLOT, fmtLeft, EventRun } from './shared/events';
import { Account, preSync, apiBase } from './net/account';
import { writeSave, SHIPS, UP_REQ } from './game/progress';
import './holz/holz.css'; // zuletzt: Material über dem Grundgerüst

declare global {
  interface Window { claude?: any; __fw?: any }
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);
const num = (k: string) => (params.has(k) ? Number(params.get(k)) : undefined);
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

/** Konto (Cloud-Spielstand) – wird vor dem Spielstart abgeglichen */
const account = new Account();
let accSync: 'geladen' | 'gleich' | 'aus' = 'aus';

interface Saved { hour?: number; glimmer?: number; x?: number; z?: number; heading?: number; gold?: number; level?: number; xp?: number; fire?: number }

async function start(saved: Saved = {}) {
  const canvas = $('c') as unknown as HTMLCanvasElement;
  const bar = $('loaderBar');
  const sub = $('loaderSub');
  const step = async (pct: number, text: string) => { bar.style.width = `${pct}%`; sub.textContent = text; await nextFrame(); };

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: params.has('shot') });
  renderer.toneMapping = THREE.NoToneMapping; // Tonwerte macht die Nachbearbeitung
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  let quality: 'hoch' | 'mittel' = 'hoch';
  /** gleitende Auflösung: sinkt unmerklich, bevor Effekte wegfallen */
  let resScale = 1;
  const dpr = () => (quality === 'hoch' ? Math.min(window.devicePixelRatio || 1, 1.75) : Math.min(window.devicePixelRatio || 1, 1.2)) * resScale;
  bakeTiles(renderer);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#b6dcf2');
  scene.environment = skyEnvironment(renderer);

  // Seegebiet: aus dem Spielstand (Reisen über die Seekarte) oder ?zone= zum Testen
  const zn = setZone(params.get('zone') ?? loadProgress0().zone);
  const SHIP_SPAWN = zn.spawn;
  await step(15, zn.id === 'bucht' ? 'Die Flut weicht …' : `Kurs auf ${zn.name} …`);
  const hm = new Heightmap();
  await step(35, 'Inseln tauchen auf …');
  const terrain = buildTerrain(hm);
  terrain.visible = params.get('hide') !== 'terrain';
  scene.add(terrain);
  await step(50, zn.id === 'bucht' ? 'Ankerstadt wird gebaut …' : `${zn.name} taucht auf …`);
  const bay = zn.id === 'bucht';
  const town = bay ? buildTown(hm) : { group: new THREE.Group(), obstacles: [], exclude: () => false, update: (_t: number, _l: number) => {} };
  scene.add(town.group);
  const zoneFx: { smoke?: Particles; sparks?: Particles } = {};
  // Bucht: handgebaute Wahrzeichen im Kern, ringsum die Orte des Weltgenerators
  const zmarks = buildZoneMarks(hm, zn, zoneFx);
  const land = bay ? buildLandmarks(hm) : null;
  const marks = land ? { group: new THREE.Group().add(land.group, zmarks.group), obstacles: [...land.obstacles, ...zmarks.obstacles],
    update: (t: number, l: number, x: number, z: number) => { land.update(t, l); zmarks.update(t, l, x, z); } } : zmarks;
  scene.add(marks.group);
  hm.stamp([...town.obstacles, ...marks.obstacles]);
  U.uHM.value = hm.buildTexture();
  await step(65, 'Palmen wachsen …');
  scene.add(buildVegetation(hm, town.exclude));
  await step(80, 'Segel werden gesetzt …');

  const water = createWater();
  scene.add(water);
  const ship = new Ship(saved.x ?? num('x') ?? SHIP_SPAWN.x, saved.z ?? num('z') ?? SHIP_SPAWN.z, saved.heading ?? num('heading') ?? SHIP_SPAWN.heading);
  scene.add(ship.group);
  const wake = new Wake();
  scene.add(wake.mesh);
  const sparks = new Particles(700, true);
  const smoke = new Particles(400, false);
  const spray = new Particles(500, false);
  scene.add(sparks.points, smoke.points, spray.points);
  zoneFx.smoke = smoke; zoneFx.sparks = sparks;
  const glimmer = new Glimmer(hm, bay ? SHIP_SPAWN.x + 20 : 0, bay ? SHIP_SPAWN.z - 10 : 0, zn.glimmer.n, zn.glimmer.blue);
  glimmer.count = saved.glimmer ?? (params.has('demo') ? 46 : 0);
  if (params.has('nearglim')) {
    // Testhilfe: Schiff neben einen Glimmer stellen
    const items = (glimmer as any).items as { x: number; z: number; kind: number }[];
    const g = items.find((it) => it.kind === Number(params.get('nearglim'))) ?? items[0];
    ship.x = g.x - 13; ship.z = g.z + 3;
  }
  scene.add(glimmer.group);
  const life = new Life(hm);
  scene.add(life.group);
  const debris = new Particles(300, false);
  scene.add(debris.points);
  const rain = new Storm();
  scene.add(rain.group);
  const motes = zn.look.motes ? new Motes(zn.look.motes) : null;
  if (motes) scene.add(motes.mesh);
  // Meeresgrund und Farbstimmung des Seegebiets
  U.uBedKind.value = BED[zn.look.bed.kind];
  U.uBedA.value.set(zn.look.bed.a); U.uBedB.value.set(zn.look.bed.b); U.uBedVis.value = zn.look.bed.vis;

  const dayNight = new DayNight(scene);
  dayNight.hour = saved.hour ?? num('hour') ?? 16.8;
  if (params.get('paused') === '1') dayNight.running = false;

  const rig = new CameraRig(innerWidth / innerHeight);
  if (num('zoom')) rig.dist = rig.distGoal = num('zoom')!;
  if (num('yaw') !== undefined) rig.yaw = rig.yawGoal = num('yaw')!;
  if (params.has('tx')) ship.setTarget(num('tx')!, num('tz')!);
  const post = new Post(renderer, scene, rig.camera);
  Object.assign(post.look, { contrast: zn.look.contrast, sat: zn.look.sat, mist: zn.look.mist });
  post.look.shadow.set(zn.look.shadow).convertLinearToSRGB(); post.look.light.set(zn.look.light).convertLinearToSRGB(); post.look.mistColor.set(zn.look.mistColor);
  post.heat = zn.look.heat ?? 0;

  // Zielmarkierung
  const marker = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffe3a6', transparent: true, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.7, 40), ringMat);
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.6, 24), ringMat);
  ring.rotation.x = ring2.rotation.x = -Math.PI / 2;
  marker.add(ring, ring2);
  marker.visible = false;
  marker.renderOrder = 40;
  scene.add(marker);
  let markerT = 0;

  // --- Grösse ---
  const resize = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(dpr());
    renderer.setSize(w, h, false);
    rig.camera.aspect = w / h;
    // Hochformat (Handy): Blickwinkel weiten, damit genug Meer zu sehen ist
    rig.camera.fov = 38 * Math.pow(Math.min(Math.max(h / w, 1), 1.9), 0.75);
    rig.camera.updateProjectionMatrix();
    post.setSize(w, h, dpr());
    const px = h * dpr();
    for (const p of [sparks, smoke, spray]) p.setScale(px, rig.camera.fov);
    glimmer.setScale(px, rig.camera.fov);
  };
  addEventListener('resize', resize);
  resize();

  // --- UI ---
  const hud = $('hud');
  const lootEl = $('loot');
  const lootN = $('lootN');
  const toastEl = $('toast');
  const clockTime = $('clockTime');
  const clockIcon = $('clockIcon');
  const hourInput = $('hour') as HTMLInputElement;
  const btnPlay = $('btnPlay'), btnSpeed = $('btnSpeed'), btnQuality = $('btnQuality');
  const fpsEl = $('fps');
  let toastTimer = 0;
  const toast = (text: string) => {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 1800);
  };
  lootN.textContent = String(glimmer.count);
  const popV = new THREE.Vector3();
  let onQuest: ((k: QuestKind, n?: number, foe?: EnemyKind, ctx?: QuestCtx) => void) | null = null;
  glimmer.onCollect = (kind, x, y, z) => {
    onQuest?.('glimmer', kind ? 3 : 1);
    lootN.textContent = String(glimmer.count);
    lootEl.classList.remove('pop');
    void lootEl.offsetWidth;
    lootEl.classList.add('pop');
    // schwebende Zahl über dem Fundort
    popV.set(x, y + 1.5, z).project(rig.camera);
    const el = document.createElement('div');
    el.className = `float-pop ${kind ? 'blue' : ''}`;
    el.textContent = kind ? '+3' : '+1';
    el.style.left = `${(popV.x * 0.5 + 0.5) * innerWidth}px`;
    el.style.top = `${(-popV.y * 0.5 + 0.5) * innerHeight}px`;
    hud.appendChild(el);
    setTimeout(() => el.remove(), 1200);
    sound?.chime(kind);
    if (kind === 1) toast('Blauglimmer gefunden! +3');
  };
  ship.onBlocked = () => toast('Untiefe – hier kommt das Schiff nicht weiter');

  // --- Kampf ---
  const combatHud = new Hud();
  let soundRef: Sound | null = null;
  const postRef = post;
  const prog = loadProgress();
  if (params.has('fresh')) Object.assign(prog, (await import('./game/progress')).newProgress());
  if (params.has('demo')) {
    // Testhilfe: fortgeschrittener Spielstand für Screenshots
    Object.assign(prog, { gold: 3840, level: 4, xp: 310, ships: ['floss', 'kutter', 'schoner'], ship: 'schoner', sails: ['klassisch', 'lagune'], sail: 'lagune',
      crew: ['jola', 'lina'], tal: { k1: 2, h1: 1 }, kills: { ...prog.kills, jelly: 12, serpent: 6, raider: 2 }, trophies: { aalzahn: 2, quallenkern: 3 },
      research: { iron: true, fire: true, acid: true, lime: false, frost: false }, guild: params.get('demo') === 'guild' ? 'lfk' : null, gq: 9 });
    Object.assign(prog.res, { schwefel: 14, kalk: 9, salz: 11, schrott: 17, algen: 6 });
    Object.assign(prog.ammo, { fire: 18, acid: 12 });
    Object.assign(prog.up, { hull: 2, armor: 1, cannons: 2, reload: 1, harpoonDmg: 1 });
    Object.assign(prog.stats, { goldEarned: 5210, shotsFired: 342, hits: 201, sunk: 1, crafted: 30 });
    if (params.get('demo') === 'end') {
      // Testhilfe: Endspiel-Spielstand (Stufe aus ?lvl=, Ausbau so weit erlaubt, Talente verteilt)
      const L = num('lvl') ?? 32;
      const fleet = (['flutbrecher', 'dampffregatte', 'panzerkreuzer', 'leviathan', 'glimmertitan', 'glutbrecher', 'sternenkoloss'] as const).filter((k) => SHIPS[k].level <= L);
      Object.assign(prog, { level: L, xp: 0, gold: 2_500_000, ships: ['floss', 'kutter', ...fleet], ship: fleet[fleet.length - 1] ?? 'kutter', crew: ['jola', 'bodo', 'mara', 'bjarne', 'perla'] });
      let up = 0; while (up < 25 && L >= UP_REQ[up + 1]) up++;
      for (const k of Object.keys(prog.up) as (keyof typeof prog.up)[]) prog.up[k] = up;
      for (const r of Object.keys(prog.res) as (keyof typeof prog.res)[]) prog.res[r] = 400;
      const plan: [string, number][] = [['k1', 5], ['k2', 5], ['k4', 5], ['k5', 5], ['k6', 1], ['n1', 5], ['n4', 5], ['n2', 3], ['n5', 5], ['n6', 1], ['t1', 5], ['t2', 5]];
      let left = L - 1; prog.tal = {};
      for (const [id, n] of plan) { const k = Math.min(n, left); if (k <= 0) break; prog.tal[id] = k; left -= k; }
    }
    if (params.get('demo') === 'collector') {
      // Testhilfe: Sammler-Spielstand (Album, Mörser, seltene Crew)
      Object.assign(prog, { level: 12, gold: 42000, ships: ['floss', 'kutter', 'schoner', 'fregatte', 'irrlicht'], ship: 'fregatte', crew: ['jola', 'nele', 'oskar'], bomb: 'splitter' });
      Object.assign(prog.kills, { crab: 14, worm: 3, kraken: 1 });
      Object.assign(prog.trophies, { nebelmarke: 4, kalmartinte: 2, bosskrone: 1, schillerkern: 1 });
      Object.assign(prog.collected, { aalzahn: 14, quallenkern: 120, plundererflagge: 9, krebsschere: 11, saeuredruese: 2, nebelmarke: 63, kalmartinte: 2, bosskrone: 1, rostzahnsaebel: 1,
        schillerkern: 1, schillerzahn: 2, perlmuttherz: 1, kompass: 2, gluehbirne: 1, akku: 1 });
      prog.albumClaimed = ['quallenkern:0'];
      Object.assign(prog.bombs, { splitter: 6, thermit: 3 });
      Object.assign(prog.bombResearch, { splitter: true, thermit: true });
      Object.assign(prog.res, { kupfer: 6, salpeter: 3, perlmutt: 5 });
      prog.stats.ghosts = 7;
      Object.assign(prog.pvp, { ruhm: 460, kills: 38, deaths: 21, best: 6, bounty: 14200, heads: 4, revenges: 7, wrecks: 9, chests: 2 });
    }
  }
  if (params.has('ship')) {
    // Testhilfe: Schiffsklasse direkt setzen
    const k = params.get('ship') as typeof prog.ship;
    prog.ship = k; if (!prog.ships.includes(k)) prog.ships.push(k);
  }
  ensureQuests(prog);
  const barks = new Barks(prog);
  const combat = new Combat(ship, prog, hm, { sparks, smoke, spray, debris }, {
    number: (x, y, z, text, kind) => combatHud.number(rig.camera, x, y, z, text, kind),
    shake: (a) => rig.shake(a),
    sound: (name, vol) => soundRef?.sfx(name, vol ?? 1),
    toast: (text) => toast(text),
    died: () => { combatHud.setDead(true); stopHolding(); barks.say('sunk'); },
    respawned: () => { combatHud.setDead(false); toast('Wieder flott – die Werft hat dein Schiff repariert'); },
    strike: (x, z) => { rain.strike(x, z, 3.2); dayNight.flash = Math.max(dayNight.flash, 0.4 * Math.max(0, 1 - Math.hypot(x - ship.x, z - ship.z) / 120)); },
    arc: (a, b, o) => rain.arc(a, b, o),
    hurt: (k) => {
      postRef.hit(k);
      const el = $('hurtFx');
      if (el.classList.contains('low')) return;
      el.style.setProperty('--a', String(Math.min(0.9, 0.3 + k * 6)));
      el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
    },
    levelUp: (lv) => {
      setTimeout(() => barks.say('level'), 1800);
      const el = $('lvlUp');
      $('lvlUpN').textContent = String(lv);
      $('lvlUpS').textContent = '+1 Talentpunkt · Rumpf repariert · neue Inhalte im Logbuch';
      el.hidden = false; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
      setTimeout(() => { el.hidden = true; el.classList.remove('show'); }, 2900);
    },
  });
  scene.add(combat.group);
  ship.hp = ship.maxHp;
  ship.setSails(SAILS[prog.sail] ?? SAILS.klassisch);
  // regelmässig speichern
  let resetting = false;
  // Glimmer gehören zum Spielstand (vor jedem Speichern übernehmen)
  if (!params.has('demo')) glimmer.count = saved.glimmer ?? prog.glimmer ?? 0;
  lootN.textContent = String(glimmer.count);
  const save = () => { if (resetting) return; prog.glimmer = glimmer.count; saveProgress(prog); };
  setInterval(save, 5000);
  addEventListener('pagehide', save);
  combat.onGlimmer = (n) => { glimmer.count += n; lootN.textContent = String(glimmer.count); onQuest?.('glimmer', n); };
  if (params.has('fight')) {
    // Testhilfe: neben einen Gegner stellen und ihn anvisieren
    const en = combat.enemies.find((e) => e.kind === params.get('fight')) ?? combat.enemies[0];
    ship.x = en.x - (num('fd') ?? 22); ship.z = en.z; ship.heading = num('heading') ?? 0;
    combat.lock(en);
  }
  if (params.has('ghost')) combat.spawnGhost(true);
  if (params.has('elite')) combat.enemies.forEach((e) => e.setElite(true));
  combatHud.onAmmo = (k) => combat.selectAmmo(k);

  // --- Logbuch ---
  const guildTag = () => prog.guild === 'own' ? prog.ownGuild?.tag : GUILDS.find((g) => g.id === prog.guild)?.tag;
  const syncNames = () => {
    const tag = guildTag();
    $('stName').textContent = tag ? `Flutwerk [${tag}]` : 'Flutwerk';
    const n = menuRef ? menuRef.attention() : talentPoints(prog);
    $('logDot').hidden = n <= 0;
    $('logDot').textContent = n > 9 ? '9+' : String(n);
  };
  let menuRef: Menu | null = null;
  setInterval(() => {
    syncNames();
    // Erfolge prüfen und belohnen
    const got = checkAchievements(prog);
    if (got.length) {
      const sum = got.reduce((a, x) => a + x.reward, 0);
      glimmer.count += sum; lootN.textContent = String(glimmer.count);
      toast(got.length === 1 ? `Erfolg: «${got[0].name}» – +${sum} Glimmer` : `${got.length} Erfolge freigeschaltet – +${sum} Glimmer`);
      soundRef?.sfx('elite', 0.6);
      saveProgress(prog);
    }
  }, 1500);
  // Reisen in ein anderes Seegebiet: Spielstand sichern, Ladebildschirm, neu laden
  const travel = (id: ZoneId) => {
    const target = ZONES[id];
    if (!target || id === zn.id) return;
    if (prog.level < target.level) { toast(`${target.name} erst ab Stufe ${target.level}`); return; }
    prog.zone = id;
    save();
    const ld = $('loader');
    ld.classList.remove('done');
    $('loaderSub').textContent = `Kurs auf ${target.name} …`;
    const q = new URLSearchParams(location.search);
    q.set('zone', id); q.delete('x'); q.delete('z');
    setTimeout(() => { location.href = location.pathname + (q.toString() ? `?${q}` : ''); }, 500);
  };
  const grant = (r: QuestReward) => {
    prog.gold += r.gold; prog.stats.goldEarned += r.gold;
    if (r.glimmer) { glimmer.count += r.glimmer; lootN.textContent = String(glimmer.count); }
    for (const [k, n] of Object.entries(r.res ?? {})) prog.res[k as keyof typeof prog.res] += n as number;
    if (r.xp) combat.grantXp(r.xp);
    combat.onChange?.();
  };
  const menu = new Menu({
    prog,
    glimmer: { get: () => glimmer.count, set: (n) => { glimmer.count = n; lootN.textContent = String(n); } },
    inHarbor: () => combat.safe(ship.x, ship.z),
    goHarbor: () => {
      const near = nearestSafe(zn, ship.x, ship.z);
      if (near.name !== zn.port) navigate(near.x, near.z, near.name);
      else if (zn.harbor) navigate(HARBOR.x + 6, HARBOR.z, 'Ankerstadt');
      else navigate(zn.safe.x, zn.safe.z, zn.port);
    },
    travel: (id) => travel(id as ZoneId),
    zoneId: zn.id,
    applied: () => { combat.refresh(); ship.setSails(SAILS[prog.sail] ?? SAILS.klassisch); syncNames(); renderQuests(); },
    quest: (k, n) => onQuest?.(k, n),
    grant: (r) => grant(r),
    krakenCell: () => (combat.krakenSpot ? cellOf(combat.krakenSpot.x, combat.krakenSpot.z) : null),
    goKraken: () => { const k = combat.krakenSpot; if (k) navigate(k.x, k.z, `Tiefenkalmar ${cellOf(k.x, k.z)}`); },
    topList: account.on || defaultServer() ? async () => {
      const base = account.st?.base || apiBase(mp.url);
      if (!base) return null;
      const r = await fetch(`${base}/api/top`, { signal: AbortSignal.timeout(5000) }).then((x) => x.json()).catch(() => null);
      if (!r?.top) return null;
      return (r.top as { name: string; meta: { level: number; ruhm: number; ship: string; kills: number } }[]).map((t) => ({ name: t.name, ...t.meta, me: t.name === account.name }));
    } : undefined,
    pvpBoard: () => ({ online: net.online, room: net.room, rows: net.online ? pvp.rows() : [] }),
    sound: (n) => soundRef?.sfx(n, 0.5),
    toast: (t) => toast(t),
    onOpenChange: (open) => {
      $('app').classList.toggle('paused', open);
      if (open) { stopHolding(); ship.manual = null; }
    },
  });
  menuRef = menu;
  // --- Aufträge ---
  const questsEl = $('quests');
  const renderQuests = () => {
    const fmtN = (q: Quest, n: number) => (q.kind === 'sail' ? `${Math.floor(n).toLocaleString('de-CH')}` : String(n));
    questsEl.innerHTML = `<div class="q-head"><span>Aufträge</span><small>B · Logbuch</small></div>` + prog.quests.map((q) => {
      const done = q.have >= q.need;
      const away = q.zone && q.zone !== zn.id ? ` <em>(${ALLZONES[q.zone as ZoneId]?.name ?? ''})</em>` : '';
      return `<div class="qline ${done ? 'done' : ''}" style="--c:${q.seal}"><i class="qseal"></i><span class="q-t">${done ? 'Erfüllt – Belohnung abholen' : q.short + away}</span><b>${done ? '✓' : `${fmtN(q, q.have)}/${fmtN(q, q.need)}`}</b><span class="qbar"><i style="width:${Math.min(100, (q.have / q.need) * 100)}%"></i></span></div>`;
    }).join('') + prog.riddles.filter((r) => !r.found).map((r) => {
      const here = r.zone === zn.id;
      return `<div class="qline riddle-line" data-rd="${r.id}" style="--c:#2a8a6a"><i class="qseal"></i><span class="q-t">${r.solved ? `Schatz in ${r.cell}${here ? '' : ` <em>(${ALLZONES[r.zone as ZoneId]?.name ?? ''})</em>`}` : 'Flaschenpost: Rätsel lösen'}</span><b>${r.solved ? '⚓' : '?'}</b></div>`;
    }).join('');
    questsEl.querySelectorAll<HTMLElement>('.riddle-line').forEach((el) => el.addEventListener('click', (e) => {
      e.stopPropagation();
      const rd = prog.riddles.find((x) => String(x.id) === el.dataset.rd);
      if (rd) riddleDlg.open(rd);
    }));
  };
  onQuest = (k, n = 1, foe, ctx) => {
    if (k === 'glimmer') prog.stats.glimmer = (prog.stats.glimmer ?? 0) + n;
    const before = prog.quests.map((q) => q.have).join();
    const done = questEvent(prog, k, n, foe, ctx);
    if (prog.quests.map((q) => q.have).join() !== before) renderQuests();
    if (done.length) setTimeout(() => barks.say('quest', 0.8), 1500);
    for (const q of done) {
      toast(`Auftrag erfüllt: «${q.title}» – Belohnung im Logbuch abholen`);
      soundRef?.sfx('elite', 0.6);
    }
    if (done.length) syncNames();
  };
  questsEl.addEventListener('click', () => menu.open('auftraege'));
  renderQuests();
  combat.onKill = (kind, e) => {
    if (prog.guild) prog.gq++;
    onQuest?.('kill', 1, kind);
    onQuest?.('hunt', 1, undefined, { zone: zn.id, cell: cellOf(e.spawnX, e.spawnZ) });
    if (e.elite || e.ghost) onQuest?.('elite');
    if (e.ghost) onQuest?.('ghost');
    barks.say('kill', e.elite || e.ghost || e.boss ? 1 : 0.35);
  };
  combat.onEvent = (k) => { onQuest?.(k); if (k !== 'bomb') barks.say(k, k === 'crit' ? 0.6 : 0.5); };

  // --- Mehrspieler ---
  const net = new Net();
  net.zone = zn.id;
  const remotes = new Remotes(net, { smoke, spray, sparks });
  scene.add(remotes.group);
  const mp = new MpUi(net, account);
  net.token = account.st?.token ?? '';
  const foes = new NetFoes(net, { sparks });
  // Uhr und Wetter der gemeinsamen Welt (vom Server)
  const world = { hour: -1, storm: 0, at: 0 };
  let netName = '';
  const myInfo = (): PlayerInfo => ({ name: netName || mp.name || 'Kapitän', ship: prog.ship === 'floss' ? 'kutter' : prog.ship, sail: prog.sail, level: prog.level, tag: guildTag() ?? null, armor: combat.stats.armor, rank: rankOf(prog.pvp.ruhm) });
  // PvP: Banner, Rangliste, Namensschilder, Wrackgut
  for (let i = 0; i <= rankOf(prog.pvp.ruhm); i++) { const sl = RANKS[i].sail; if (sl && !prog.sails.includes(sl)) prog.sails.push(sl); }
  const pvp = new PvpUi(net, () => ({ name: netName || mp.name || 'Kapitän', level: prog.level, rank: rankOf(prog.pvp.ruhm) }));
  remotes.pvpOf = (id) => ({ wanted: pvp.wanted(id), nemesis: pvp.isNemesis(id) });
  combat.loot.onNetTouch = (id) => net.send({ t: 'grab', id });
  foes.onNew = (e) => { if (e.galleon) soundRef?.sfx('horn'); };
  mp.statsOf = (id) => {
    const r = pvp.rows().find((x) => x.id === id);
    if (!r) return null;
    const rk = RANKS[r.rank] ?? RANKS[0];
    return { kills: r.kills, deaths: r.deaths, head: r.head, rank: rk.name, color: rk.color };
  };
  mp.onBoard = () => pvp.showBoard(true);
  /** Wrackgut, das ich beim letzten Untergang gemeldet habe (wird abgezogen, wenn der Server es ins Wasser legt) */
  let pendingWreck: WreckContent | null = null;
  const fmtW = (w: WreckContent) => [w.gold ? `${w.gold} Gold` : '', w.glimmer ? `${w.glimmer} Glimmer` : '', ...Object.entries(w.res).map(([k, n]) => `${n} ${RES[k as keyof typeof RES]?.name ?? k}`)].filter(Boolean).join(' · ');
  /** Ruhm gutschreiben; neuer Rang: Meldung und Rang-Segel */
  const addRuhm = (n: number) => {
    const before = rankOf(prog.pvp.ruhm);
    prog.pvp.ruhm += n;
    const now = rankOf(prog.pvp.ruhm);
    if (now > before) {
      const rk = RANKS[now];
      if (rk.sail && !prog.sails.includes(rk.sail)) prog.sails.push(rk.sail);
      pvp.show(`Neuer Rang: ${rk.name}`, rk.sail ? `Belohnung: Segel «${SAILS[rk.sail]?.name ?? rk.sail}» (Werft)` : '', 'gold');
      soundRef?.sfx('level');
    }
  };
  let infoKey = '';
  mp.onConnect = (name, url) => { netName = name; net.token = account.st?.token ?? ''; net.connect(url, myInfo()); infoKey = JSON.stringify(myInfo()); };
  // Konto: Stand aus der Cloud übernehmen (neu laden) bzw. An-/Abmeldung (neu verbinden, damit der Name stimmt)
  mp.beforePush = () => save();
  mp.onApply = (raw, at) => { resetting = true; writeSave(raw); account.mark(at); location.reload(); };
  mp.onAccount = () => {
    net.token = account.st?.token ?? '';
    if (account.on) netName = account.name;
    if (net.online) { const url = net.url; net.disconnect(); remotes.clear(); net.connect(url, myInfo()); infoKey = JSON.stringify(myInfo()); }
  };
  // regelmässig in die Cloud sichern (nur wenn sich etwas geändert hat)
  setInterval(() => { if (account.on) { save(); void account.push(); } }, 15000);
  addEventListener('pagehide', () => account.flush());
  if (accSync === 'geladen') setTimeout(() => toast(`☁ Spielstand aus dem Konto «${account.name}» geladen`), 1800);
  if (prog.talentsReset) { delete prog.talentsReset; setTimeout(() => toast('Neue Talente mit Rängen und Schlusssteinen – deine Punkte sind frei: Logbuch → Kapitän'), 3000); }
  if (account.status === 'konflikt') setTimeout(() => toast('☁ Konto und dieses Gerät haben verschiedene Spielstände – wähle im Mehrspieler-Menü (Personen-Symbol)'), 2200);
  mp.onDisconnect = () => { net.disconnect(); remotes.clear(); };
  mp.onChat = (text) => net.send({ t: 'chat', text });
  net.onStatus = (st, why) => {
    mp.status(st, why);
    if (st === 'online') toast(`Mehrspieler: online in Raum ${net.room} – ${net.remotes.size + 1} Kapitäne auf See`);
    if (st !== 'online') { remotes.clear(); foes.clear(); combat.setNetFoes(null); pvp.clear(); combat.loot.clearNet(); if (world.hour >= 0) { world.hour = -1; dayNight.running = true; stormNext = 240 + Math.random() * 240; } }
  };
  combat.extraTargets = () => remotes.list();
  combat.netBlock = (u) => {
    if (prog.level < PVP_MIN_LEVEL) return `Neulingsschutz: PvP ab Stufe ${PVP_MIN_LEVEL}`;
    if (u.level < PVP_MIN_LEVEL) return `${u.name} steht unter Neulingsschutz`;
    if (inSafe(ship.x, ship.z) || inSafe(u.x, u.z)) return zn.harbor ? 'Im Hafen von Ankerstadt wird nicht geschossen' : 'Am Ankerplatz und an Aussenposten wird nicht geschossen';
    return null;
  };
  const myState = () => ({ x: ship.x, z: ship.z, h: ship.heading, s: ship.speed, hp: ship.hp, mhp: ship.maxHp, alive: ship.alive });
  combat.onNetFire = (side, u) => {
    net.flush(myState());
    const foe = (u as Enemy).foeId;
    const base = { side, ammo: combat.ammo, dmg: AMMO_DEFS[combat.ammo].dmg * combat.stats.dmgMul, range: combat.stats.range, reload: combat.stats.reload };
    const st = combat.stats, en = u as Enemy;
    if (foe) net.send({ t: 'fire', ...base, foe, burn: st.burnTime, crit: st.crit, critMul: st.critMul,
      beast: (st.beast[en.kind] ?? 1) * (en.isCreature ? st.beastMul : st.shipMul) * (en.boss || en.legend ? st.bossMul : 1) });
    else net.send({ t: 'fire', ...base, dmg: base.dmg * st.shipMul, target: (u as unknown as { netId: number }).netId });
  };
  combat.onNetBomb = (kind, x, z, dmg, r, delay) => { net.flush(myState()); net.send({ t: 'bomb', kind, x, z, dmg, r, delay }); };
  combat.onNetZap = (ids, dmg) => { net.flush(myState()); net.send({ t: 'zap', foes: ids, dmg }); };
  combat.onNetHarpoon = (u) => {
    net.flush(myState());
    const foe = (u as Enemy).foeId;
    if (foe) net.send({ t: 'harpoon', foe, dmg: 120 * combat.stats.harpoonMul * (combat.stats.beast[(u as Enemy).kind] ?? 1), hold: combat.stats.harpoonHold });
    else net.send({ t: 'harpoon', target: (u as unknown as { netId: number }).netId, dmg: 55 * combat.stats.harpoonMul, hold: combat.stats.harpoonHold });
  };
  net.onMsg = (m) => {
    switch (m.t) {
      case 'snap':
        if (m.e) { foes.apply(m.e, m.time); if (!combat.netMode || foes.changed) { foes.changed = false; combat.setNetFoes(foes.list()); } }
        if (typeof m.hour === 'number') { world.hour = m.hour; world.storm = m.storm ?? 0; world.at = performance.now(); }
        break;
      case 'shot': {
        const foeShot = m.from < 0;
        const src = m.from === net.myId ? ship : remotes.byNet(m.from)?.ship;
        combat.netShot(m.kind, m.ammo, m.p0, m.p1, m.dur, m.delay, m.kind === 'harpoon' && src ? () => src.bowTip() : undefined, foeShot);
        const vol = Math.max(0.1, 1 - Math.hypot(m.p0[0] - ship.x, m.p0[2] - ship.z) / 120);
        if (m.from !== net.myId && (m.delay === 0 || (foeShot && m.delay <= 0.06))) soundRef?.sfx(m.kind === 'harpoon' ? 'harpoon' : m.kind === 'spit' ? 'spit' : 'cannon', vol);
        break;
      }
      case 'hit':
        if (m.to === net.myId) combat.pvpHit(m.from, m.dmg, m.ammo, m.x, m.z, m.hold);
        else { const u = remotes.byNet(m.to); if (u) combat.remoteHit(u, m.dmg, m.from === net.myId, m.x, m.z); }
        break;
      case 'mark': combat.netMark(foes.get(m.from) ?? undefined, m.m); break;
      case 'zap': {
        if (m.from === net.myId) break;
        const u = remotes.byNet(m.from);
        if (u) combat.netZap(u.ship, m.foes.map((id) => foes.get(id)).filter((e): e is Enemy => !!e));
        break;
      }
      case 'ehit': { const e = foes.get(m.id); if (e) combat.foeHit(e, m.dmg, m.crit, m.from === net.myId, m.x, m.z); if (m.bomb && m.from === net.myId) onQuest?.('bomb'); break; }
      case 'ekill': {
        const e = foes.get(m.id);
        if (!e) break;
        Object.assign(e, { x: m.x, z: m.z, xp: m.xp, gold: m.gold, level: m.level, elite: m.elite, ghost: m.ghost, boss: m.boss });
        combat.netKill(e, m.by.includes(net.myId));
        break;
      }
      case 'event': toast(m.text); break;
      case 'boom': {
        const k = (BOMB_ORDER.includes(m.kind as BombKey) ? m.kind : 'splitter') as BombKey;
        combat.bombs.throw(k, m.x0, m.z0, m.x, m.z, (x, z) => combat.bombs.boom(k, x, z, m.r));
        break;
      }
      case 'sunk': {
        const nameOf = (id: number) => (id === net.myId ? 'Du' : net.remotes.get(id)?.info.name ?? '?');
        const victim = nameOf(m.id), killer = m.by ? nameOf(m.by) : null;
        const mine = m.by === net.myId, me = m.id === net.myId, st = m.streak ?? 0;
        if (mine) {
          if (m.gank) { pvp.show(`${victim} versenkt`, `Kein Kopfgeld, kein Ruhm: ${GANK_GAP} oder mehr Stufen unter dir`, 'teal'); soundRef?.sfx('deny'); }
          else {
            const P = prog.pvp, b = m.bounty ?? { gold: 0, xp: 0 };
            prog.gold += b.gold; prog.stats.goldEarned += b.gold; P.bounty += b.gold;
            if (b.xp) combat.grantXp(b.xp);
            P.kills++; P.best = Math.max(P.best, st);
            if (m.revenge) P.revenges++;
            if (m.claimed) P.heads++;
            const sub = `+${big(b.gold)} Gold · +${big(b.xp)} EP · +${m.ruhm ?? 0} Ruhm${m.crate ? ' · Wrackgut treibt im Wasser!' : ''}`;
            if (m.revenge) { pvp.show('RACHE!', `${victim} versenkt · ${sub}`, 'violet'); soundRef?.sfx('revenge'); }
            else if (m.claimed) { pvp.show('KOPFGELD KASSIERT', `${victim} war gesucht · ${sub}`, 'gold'); soundRef?.sfx('coin'); }
            else { pvp.show(`${victim} versenkt!`, sub, 'teal'); soundRef?.sfx('elite'); }
            if (st === WANTED_AT) { pvp.show('DU BIST GESUCHT', `Alle sehen dich auf der Karte · ${m.head} Gold auf deinen Kopf`, 'red'); soundRef?.sfx('wanted'); }
            else if (st > WANTED_AT) pvp.show(`${streakTitle(st)} · Serie ${st}`, `Kopfgeld auf dich: ${m.head} Gold`, 'red');
            else if (st === 2) pvp.show('Doppelschlag', `Noch eine Versenkung bis «gesucht»`, 'gold');
            addRuhm(m.ruhm ?? 0);
          }
          saveProgress(prog);
        }
        if (me && m.by) {
          prog.pvp.deaths++;
          pvp.nemesis.set(m.by, Date.now() + REVENGE_MS);
          // Wrackgut: Ladung abziehen, die jetzt im Wasser treibt (Gold ist schon mit dem Schiff versunken)
          if (m.crate && pendingWreck) {
            for (const [k, n] of Object.entries(pendingWreck.res)) prog.res[k as keyof typeof prog.res] = Math.max(0, prog.res[k as keyof typeof prog.res] - n);
            glimmer.count = Math.max(0, glimmer.count - pendingWreck.glimmer); lootN.textContent = String(glimmer.count);
          }
          pvp.show(`Versenkt von ${killer}`, m.gank ? '' : `Rache bringt 5 Minuten lang +50 % Kopfgeld${m.crate ? ' · dein Wrackgut treibt im Wasser' : ''}`, 'red');
          saveProgress(prog);
        }
        if (me) pendingWreck = null;
        if (me && (m.ended ?? 0) >= WANTED_AT) toast(m.by ? 'Deine Serie ist vorbei – das Kopfgeld auf dich ist kassiert' : 'Deine Serie ist vorbei – das Kopfgeld ist mit dir untergegangen');
        if (!mine && !me && m.by && !m.gank && st === WANTED_AT) { pvp.show(`${killer} ist GESUCHT`, `${m.head} Gold auf den Kopf – Position auf der Karte`, 'red'); soundRef?.sfx('wanted', 0.7); }
        if (killer) mp.say(`${killer} ${mine ? 'hast' : 'hat'} ${me ? 'dich' : victim} versenkt${m.revenge ? ' – Rache!' : ''}${m.claimed ? ` · ${m.claimed} Gold Kopfgeld` : ''}${st >= 2 && !m.gank ? ` · Serie ${st}` : ''}`, 'kill');
        else if (!me && (m.ended ?? 0) >= WANTED_AT) mp.say(`${victim} ist gesunken – das Kopfgeld ist mit untergegangen`, 'sys');
        break;
      }
      case 'crate':
        combat.loot.spawnNet(m.id, m.x, m.z, m.kind);
        if (m.kind === 'chest') soundRef?.sfx('elite', 0.6);
        break;
      case 'crategone': {
        combat.loot.removeNet(m.id, m.by !== 0, sparks);
        if (m.by === net.myId && m.w) {
          const w = m.w;
          grant({ gold: w.gold, xp: 0, glimmer: w.glimmer, res: w.res as QuestReward['res'] });
          if (m.kind === 'chest') { prog.pvp.chests++; pvp.show('SCHATZTRUHE GEBORGEN', fmtW(w), 'gold'); soundRef?.sfx('elite'); }
          else { prog.pvp.wrecks++; pvp.show('Wrackgut geborgen', fmtW(w), 'gold'); soundRef?.sfx('coin'); }
          saveProgress(prog);
        } else if (m.by) mp.say(`${net.remotes.get(m.by)?.info.name ?? '?'} hat ${m.kind === 'chest' ? 'die Schatztruhe der Goldgaleone' : 'Wrackgut'} geborgen`, 'kill');
        break;
      }
      case 'board': pvp.setBoard(m.rows); mp.status(net.status); break;
      case 'chat': mp.say(m.text, 'chat', m.name); soundRef?.sfx('tab', 0.4); break;
      case 'welcome':
        mp.status(net.status);
        if (net.myName.endsWith('(Gast)')) toast('Dieser Name gehört einem Konto – du segelst als Gast. Anmelden: Mehrspieler-Menü');
        break;
      case 'join': case 'leave': mp.status(net.status); break;
      case 'sys': mp.say(m.text, 'sys'); break;
      case 'deny': toast(m.reason); break;
      case 'full': toast('Der Server ist voll – bitte später nochmal'); break;
    }
  };
  // eigene Angaben (Schiff, Stufe, Gilde) bei Änderung schicken
  setInterval(() => {
    if (!net.online) return;
    const i = myInfo(), k = JSON.stringify(i);
    if (k !== infoKey) { infoKey = k; net.send({ t: 'info', info: i }); }
  }, 2000);
  // automatisch verbinden, wenn das Spiel vom Flutwerk-Server kommt und ein Name bekannt ist
  if (!params.has('shot') && mp.name && (params.has('server') || (location.port !== '5173' && location.protocol.startsWith('http') && !location.hostname.endsWith('claude.ai') && !location.hostname.endsWith('claudeusercontent.com')))) {
    setTimeout(() => net.connect(mp.url, myInfo()), 800);
  }
  if (params.has('mp')) setTimeout(() => { netName = params.get('name') || ''; net.connect(params.get('server') || mp.url, myInfo()); infoKey = JSON.stringify(myInfo()); }, 300);
  let wasAliveNet = true;
  combat.onChange = () => syncNames();
  syncNames();
  $('btnLog').addEventListener('click', () => menu.toggle());
  $('slotHarp').addEventListener('click', () => combat.harpoon());
  $('slotRep').addEventListener('click', () => combat.repair());
  $('slotBomb').addEventListener('click', (ev) => {
    if ((ev.target as HTMLElement).id === 'bombNext') {
      const have = BOMB_ORDER.filter((k) => prog.bombResearch[k]);
      combat.selectBomb(have[(have.indexOf(prog.bomb) + 1) % have.length]);
      return;
    }
    combat.throwBomb();
  });
  // Welt-Events: Hinweis rechts, Meldung beim Start, Ort des Tiefenkalmars
  const evChip = $('evChip');
  let evKey = '';
  const evTick = () => {
    const now = Date.now(), runs = activeEvents(now);
    combat.krakenSpot = krakenSpotFor((x, z) => hm.heightAt(x, z), Math.floor(now / SLOT));
    const main: EventRun | undefined = runs.find((r) => r.def.id !== 'flutfest') ?? runs[0];
    evChip.hidden = !main;
    if (!main) { evKey = ''; return; }
    evChip.style.setProperty('--ev', main.def.color);
    $('evName').textContent = main.def.name + (runs.length > 1 && main.def.id !== 'flutfest' ? ' + Flutfest' : '');
    $('evInfo').textContent = main.def.short;
    $('evLeft').textContent = `noch ${fmtLeft(main.end - now)}`;
    const key = runs.map((r) => `${r.def.id}${r.start}`).join();
    if (key !== evKey) {
      if (evKey || main.start > now - 60000) {
        toast(`Event: ${main.def.name} – ${main.def.short}${main.def.id === 'kalmar' ? ' (Seekarte: M)' : ''}`);
        soundRef?.chime(3);
      }
      evKey = key;
    }
  };
  evTick();
  setInterval(evTick, 5000);
  evChip.addEventListener('click', () => menu.open('events'));
  const clockPanel = $('clockPanel');
  $('clockChip').addEventListener('click', () => { clockPanel.hidden = !clockPanel.hidden; });

  // Seekarte
  const minimap = new Minimap($('minimap') as unknown as HTMLCanvasElement, hm);

  // Lotse: Kurs mit Wegpunkten um Inseln herum
  const nav = new Navigator(hm);
  let route: { x: number; z: number }[] = [];
  let routeVec: unknown = null, routeName = '';
  const navigate = (x: number, z: number, name: string) => {
    const r = nav.route(ship.x, ship.z, x, z);
    if (!r || !r.length) { toast('Dorthin führt kein Seeweg'); return false; }
    route = r; routeName = name;
    setCourse(new THREE.Vector3(r[0].x, 0, r[0].z), true);
    routeVec = ship.target;
    toast(`Kurs auf ${name} · ${Math.round(routeLength(ship.x, ship.z, r))} m`);
    return true;
  };
  minimap.onPick = (x, z) => {
    if (Math.hypot(x - ship.x, z - ship.z) < 50 && nav.clear(ship.x, ship.z, x, z)) { route = []; setCourse(new THREE.Vector3(x, 0, z), true); toast('Kurs gesetzt'); }
    else navigate(x, z, `${zn.name} ${cellOf(x, z)}`);
  };

  // Grosse Seekarte (M)
  let chartMarkers: () => ChartMarker[] = () => [];
  const chart = new SeaChart(minimap.base, $('app'));
  chart.state = () => {
    const boss = combat.enemies.find((e) => e.boss && e.alive);
    // PvP und Goldflotte: Gesuchte, Goldgaleone, Wrackgut
    const extra: ChartMarker[] = [
      ...remotes.list().filter((u) => pvp.wanted(u.netId) > 0).map((u) => ({ x: u.x, z: u.z, label: `GESUCHT: ${u.name} · ${pvp.wanted(u.netId)} G`, color: '#ff5a4a', cell: cellOf(u.x, u.z) })),
      ...combat.enemies.filter((e) => e.galleon && e.alive).map((e) => ({ x: e.x, z: e.z, r: 30, label: 'Goldgaleone', color: '#ffc23a', cell: cellOf(e.x, e.z) })),
      ...combat.loot.netCrates().map((k) => ({ x: k.x, z: k.z, label: k.chest ? 'Schatztruhe' : 'Wrackgut', color: k.chest ? '#ffe08a' : '#ff8a5a', cell: cellOf(k.x, k.z) })),
    ];
    return { ship: { x: ship.x, z: ship.z, heading: ship.heading }, route, players: remotes.list().map((u) => ({ x: u.x, z: u.z, name: u.name })),
      markers: [...chartMarkers(), ...extra], boss: boss ? { x: boss.x, z: boss.z, name: boss.name } : null, swarm: glimmer.swarm };
  };
  chart.onCourse = (x, z, name) => { if (navigate(x, z, name)) chart.close(); };
  $('gridpos').addEventListener('click', () => chart.toggle());
  const gpCell = $('gpCell'), gpZone = $('gpZone'), gpRing = $('gpRing'), gpRoute = $('gpRoute');
  gpZone.textContent = zn.name;
  let lastCell = '', lastRing = -1, chartT = 0;

  // --- Erkundung: Orte, Durchsuchen, Proben, Flaschenpost, Schätze
  const riddleDlg = new RiddleDialog($('app'));
  const deepWater = (x: number, z: number) => hm.heightAt(x, z) < -4.5 && nav.clear(x, z, x + 1, z + 1);
  riddleDlg.onChange = () => { saveProgress(prog); renderQuests(); };
  riddleDlg.onSolved = (rd, firstTry) => {
    prog.explore.riddles++;
    const xp = rd.peeked ? 0 : Math.round(((firstTry ? 90 : 45) + prog.level * (firstTry ? 22 : 10)) * (prog.crew.includes('edda') ? 1.25 : 1));
    if (xp) grant({ gold: 0, xp });
    toast(`Rätsel gelöst${xp ? ` · +${xp} EP` : ''}: Die Kiste liegt in ${ALLZONES[rd.zone as ZoneId]?.name ?? ''} ${rd.cell}`);
    soundRef?.sfx('level', 0.5);
  };
  const explore = new Explore(hm, prog, {
    toast, grant,
    sound: (n) => (n === 'chime' ? soundRef?.chime(1) : soundRef?.sfx(n, 0.6)),
    quest: (k, ctx) => onQuest?.(k, 1, undefined, ctx),
    bottle: () => {
      if (prog.riddles.filter((r) => !r.solved).length >= 3) {
        const g = 40 + prog.level * 12;
        grant({ gold: g, xp: 0, glimmer: 3 });
        toast(`Die Flasche enthält nur ein paar Münzen: +${g} Gold, +3 Glimmer (erst offene Rätsel lösen)`);
        return;
      }
      const rd = makeRiddle(++prog.riddleN, zn.id, zn.loc, prog.level, deepWater);
      if (!rd) return;
      prog.riddles.push(rd);
      saveProgress(prog);
      renderQuests();
      riddleDlg.open(rd);
    },
    treasure: (rd) => {
      toast(`Schatz gehoben in ${rd.cell}! Gold, Glimmer und Rohstoffe an Bord`);
      prog.riddles = prog.riddles.filter((r) => !r.found);
      renderQuests();
    },
    relic: () => {
      const it = rollRelic(prog);
      onQuest?.('relic');
      setTimeout(() => { toast(`Relikt gefunden: ${it.name}! (${prog.collected[it.id]}× im Album)`); soundRef?.chime(2); }, 900);
      saveProgress(prog);
    },
    save: () => saveProgress(prog),
  }, hud);
  scene.add(explore.group);
  chartMarkers = () => {
    const out: ChartMarker[] = [];
    for (const q of prog.quests) {
      if (q.zone !== zn.id || q.have >= q.need || q.x === undefined) continue;
      if (q.kind === 'survey') {
        for (const c of q.cells ?? []) if (!q.got?.includes(c)) { const p = cellCenter(c)!; out.push({ x: p.x, z: p.z, r: 45, label: `Lotung ${c}`, color: q.seal, cell: c }); }
      } else out.push({ x: q.x, z: q.z!, r: q.kind === 'probe' || q.kind === 'hunt' ? 45 : 0, label: q.short, color: q.seal, cell: q.cell });
    }
    for (const e of combat.enemies) {
      if (!e.alive || !(e.legend || (e.shiny && Math.hypot(e.x - ship.x, e.z - ship.z) < 300))) continue;
      out.push({ x: e.x, z: e.z, r: e.legend ? 40 : 0, label: e.name, color: e.legend ? '#ffd24a' : '#ff9cf2', cell: cellOf(e.x, e.z) });
    }
    for (const r of prog.riddles) {
      if (!r.solved || r.found || r.zone !== zn.id) continue;
      const c = cellCenter(r.cell)!;
      out.push({ x: c.x, z: c.z, r: 48, label: `Schatz ${r.cell}`, color: '#ffd77a', cell: r.cell });
    }
    return out;
  };
  chart.isFound = (id) => prog.found.includes(id);
  // Kurs mit Wegpunkten abfahren (ein eigener Klick oder Tastensteuerung beendet ihn)
  const routeTick = () => {
    if (!route.length) return;
    if (ship.target !== routeVec) {
      if (!ship.target && route.length === 1 && Math.hypot(ship.x - route[0].x, ship.z - route[0].z) < 8) toast(`Angekommen: ${routeName}`);
      route = [];
    } else if (route.length > 1 && Math.hypot(ship.x - route[0].x, ship.z - route[0].z) < 18) {
      route.shift();
      setCourse(new THREE.Vector3(route[0].x, 0, route[0].z), false);
      routeVec = ship.target;
    }
  };

  // Ton
  const sound = new Sound();
  try { sound.musicOn = localStorage.getItem('flutwerk-music') !== '0'; } catch { /* kein Speicher */ }
  soundRef = sound;
  let muted = false;
  try { muted = localStorage.getItem('flutwerk-muted') === '1'; } catch { /* kein Speicher */ }
  const btnSound = $('btnSound');
  const syncSound = () => {
    $('icoSound').toggleAttribute('hidden', muted);
    $('icoMute').toggleAttribute('hidden', !muted);
    btnSound.setAttribute('aria-label', muted ? 'Ton an' : 'Ton aus');
    sound.setMuted(muted);
  };
  syncSound();
  const toggleSound = () => {
    muted = !muted;
    try { localStorage.setItem('flutwerk-muted', muted ? '1' : '0'); } catch { /* egal */ }
    sound.start();
    syncSound();
  };
  btnSound.addEventListener('click', toggleSound);
  // Anzeige einklappen: lässt nur Lebensbalken, Beute, Mini-Karte, Schnellleiste und Logbuch stehen
  const btnFold = $('btnFold');
  const setCompact = (on: boolean, save = true) => {
    hud.classList.toggle('compact', on);
    const t = on ? 'Anzeige ausklappen' : 'Anzeige einklappen';
    btnFold.setAttribute('aria-label', t);
    btnFold.setAttribute('aria-expanded', on ? 'false' : 'true');
    btnFold.title = `${t} (K)`;
    if (save) try { localStorage.setItem('flutwerk-hud-compact', on ? '1' : '0'); } catch { /* egal */ }
  };
  let compactStart = params.get('hud') === 'compact';
  try { compactStart ||= localStorage.getItem('flutwerk-hud-compact') === '1'; } catch { /* kein Speicher */ }
  setCompact(compactStart, false);
  const toggleCompact = () => setCompact(!hud.classList.contains('compact'));
  btnFold.addEventListener('click', toggleCompact);
  menu.settings = {
    get: () => ({ music: sound.musicOn, sound: !muted, quality }),
    set: (k) => {
      if (k === 'sound') toggleSound();
      else if (k === 'quality') btnQuality.click();
      else { sound.start(); sound.setMusic(!sound.musicOn); try { localStorage.setItem('flutwerk-music', sound.musicOn ? '1' : '0'); } catch { /* egal */ } }
    },
    reset: () => {
      try { localStorage.removeItem('flutwerk-save-v1'); } catch { /* egal */ }
      addEventListener('pagehide', () => { try { localStorage.removeItem('flutwerk-save-v1'); } catch { /* egal */ } });
      resetting = true;
      location.reload();
    },
  };
  const unlockAudio = () => { if (!params.has('shot')) { sound.start(); sound.setMuted(muted); } };
  addEventListener('pointerdown', unlockAudio, { once: true });
  addEventListener('keydown', unlockAudio, { once: true });
  const syncPlay = () => {
    $('icoPause').toggleAttribute('hidden', !dayNight.running);
    $('icoPlay').toggleAttribute('hidden', dayNight.running);
    btnPlay.setAttribute('aria-label', dayNight.running ? 'Zeit anhalten' : 'Zeit laufen lassen');
  };
  syncPlay();
  btnPlay.addEventListener('click', () => { dayNight.running = !dayNight.running; syncPlay(); });
  btnSpeed.addEventListener('click', () => {
    const fast = dayNight.speed < 0.1;
    dayNight.speed = fast ? 1 : 1 / 30;
    btnSpeed.textContent = fast ? '30×' : '1×';
    btnSpeed.classList.toggle('on', fast);
    if (fast && !dayNight.running) { dayNight.running = true; syncPlay(); }
  });
  hourInput.addEventListener('input', () => { dayNight.hour = Number(hourInput.value); });
  document.querySelectorAll<HTMLButtonElement>('.presets .btn').forEach((b) =>
    b.addEventListener('click', () => { dayNight.hour = Number(b.dataset.h); }),
  );
  btnQuality.addEventListener('click', () => {
    quality = quality === 'hoch' ? 'mittel' : 'hoch';
    btnQuality.textContent = `Grafik: ${quality === 'hoch' ? 'Hoch' : 'Mittel'}`;
    post.tilt = quality === 'hoch' ? 1 : 0;
    post.setQuality(quality === 'hoch');
    LIGHTS.max = quality === 'hoch' ? MAX_LIGHTS : 6;
    U.uQuality.value = quality === 'hoch' ? 1 : 0;
    dayNight.sun.shadow.mapSize.setScalar(quality === 'hoch' ? 2048 : 1024);
    dayNight.sun.shadow.map?.dispose();
    (dayNight.sun.shadow as any).map = null;
    resize();
  });
  if (params.get('ui') === '0') hud.classList.add('hidden');

  // --- Eingabe ---
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  const pick = (cx: number, cy: number) => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), rig.camera);
    return ray.ray.intersectPlane(plane, hit) ? hit.clone() : null;
  };
  const setCourse = (p: THREE.Vector3 | null, showRing: boolean) => {
    if (!p) return;
    ship.setTarget(p.x, p.z);
    marker.position.set(ship.target!.x, 0.25, ship.target!.y);
    marker.visible = true;
    if (showRing) markerT = 0;
  };
  const pointers = new Map<number, { x: number; y: number }>();
  let downAt = { x: 0, y: 0, t: 0, button: 0 };
  let holding = false;
  let pinch = 0;
  const stopHolding = () => { holding = false; ship.holding = false; };
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    downAt = { x: e.clientX, y: e.clientY, t: performance.now(), button: e.button };
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
      stopHolding();
      return;
    }
    if (e.button === 0) {
      // Gegner angeklickt? Dann Ziel erfassen statt Kurs setzen
      const r = canvas.getBoundingClientRect();
      const en = combat.pick(e.clientX - r.left, e.clientY - r.top, rig.camera, r.width, r.height);
      if (en) { combat.lock(en); return; }
      if (!ship.alive) return;
      // Sofort Kurs setzen; solange gedrückt, folgt das Schiff dem Zeiger
      setCourse(pick(e.clientX, e.clientY), true);
      holding = true;
      ship.holding = true;
    }
  });
  // Zeiger über einem Gegner: Hand-Cursor
  let hoverT = 0;
  canvas.addEventListener('pointermove', (e) => {
    if (pointers.size || performance.now() - hoverT < 90) return;
    hoverT = performance.now();
    const r = canvas.getBoundingClientRect();
    canvas.style.cursor = combat.pick(e.clientX - r.left, e.clientY - r.top, rig.camera, r.width, r.height) ? 'pointer' : 'crosshair';
  });
  canvas.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    if (pointers.size === 2) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0) rig.zoom(Math.log(pinch / d));
      pinch = d;
      return;
    }
    if (downAt.button === 2) rig.rotate(-(e.clientX - prev.x) * 0.006);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  const endPointer = (e: PointerEvent) => {
    if (!pointers.has(e.pointerId)) return;
    const multi = pointers.size > 1;
    pointers.delete(e.pointerId);
    if (multi) { pinch = 0; return; }
    if (holding) {
      // Loslassen: das Schiff fährt noch zum letzten Punkt unter dem Zeiger
      setCourse(pick(e.clientX, e.clientY), false);
      stopHolding();
    }
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  const keys = new Set<string>();
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); rig.zoom(clamp(e.deltaY, -200, 200) * 0.0012); }, { passive: false });
  addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT' && e.key !== 'Escape') return;
    const k = e.key.toLowerCase();
    if (k === 'b' || k === 'i') { menu.toggle(); return; }
    if (k === 'enter' && !menu.isOpen) { if (mp.openChat()) { e.preventDefault(); return; } }
    if (menu.isOpen) { if (k === 'escape') menu.back(); return; }
    if (chart.isOpen && k === 'escape') { chart.close(); return; }
    if (riddleDlg.isOpen) { if (k === 'escape') riddleDlg.close(); return; }
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys.add(k); e.preventDefault(); return; }
    if (k === 'q') rig.rotate(0.5);
    else if (k === 'e') rig.rotate(-0.5);
    else if (k === '+' || k === '=') rig.zoom(-0.15);
    else if (k === '-') rig.zoom(0.15);
    else if (k === 't') { dayNight.running = !dayNight.running; syncPlay(); }
    else if (k === 'h') hud.classList.toggle('hidden');
    else if (k === 'k') toggleCompact();
    else if (k === 'm') chart.toggle();
    else if (k === 'f') explore.interact();
    else if (k === 'l') toggleSound();
    else if (k === 'n') {
      sound.setMusic(!sound.musicOn);
      try { localStorage.setItem('flutwerk-music', sound.musicOn ? '1' : '0'); } catch { /* egal */ }
      toast(sound.musicOn ? 'Musik an (N)' : 'Musik aus (N)');
    }
    else if (['1', '2', '3', '4', '5', '6'].includes(k)) combat.selectAmmo(AMMO_ORDER[Number(k) - 1]);
    else if (['7', '8', '9', '0'].includes(k)) combat.selectBomb(BOMB_ORDER[k === '0' ? 3 : Number(k) - 7]);
    else if (k === 'g') combat.throwBomb();
    else if (k === ' ') { e.preventDefault(); combat.harpoon(); }
    else if (k === 'r') combat.repair();
    else if (k === 'tab') { e.preventDefault(); combat.cycleTarget(); }
    else if (k === 'p') { if (net.online) pvp.showBoard(!pvp.boardOpen); else toast('Rangliste: nur im Mehrspieler'); }
    else if (k === 'escape') combat.lock(null);
  });

  // Zustand für Neuladen merken
  window.claude?.hot?.snapshot?.(() => ({ hour: dayNight.hour, glimmer: glimmer.count, x: ship.x, z: ship.z, heading: ship.heading,
    gold: combat.gold, level: combat.player.level, xp: combat.xp, fire: combat.fireAmmo }));

  // Hilfen für automatische Tests und Screenshots
  window.__fw = { storm: rain, post, sound, zone: zn.id, barks, net, ship, rig, dayNight, glimmer, renderer, scene, combat, setCourse: (x: number, z: number) => ship.setTarget(x, z), navigate: (x: number, z: number) => navigate(x, z, 'Test'), pois: zn.pois, route: () => route, __routeTick: routeTick, chart, explore, riddleDlg, prog, pvp, account, ready: false };

  await step(100, 'Leinen los!');
  let t = Number(params.get('t') ?? 0);
  let last = performance.now();
  let fpsAcc = 0, fpsN = 0, slowTime = 0, autoDone = false, mapTick = 0;
  let first = true;
  const focus = new THREE.Vector3();

  // Glimmerschwarm: alle paar Minuten funkelt irgendwo eine Ansammlung Glimmer
  let swarmT = params.has('swarm') ? 0.5 : 90 + Math.random() * 60;
  const startSwarm = () => {
    for (let k = 0; k < 30; k++) {
      const a = Math.random() * Math.PI * 2, r = params.has('swarm') ? 30 : 60 + Math.random() * 70;
      const x = ship.x + Math.sin(a) * r, z = ship.z + Math.cos(a) * r;
      if (Math.abs(x) > HALF - 40 || Math.abs(z) > HALF - 40 || hm.heightAt(x, z) > -4 || combat.safe(x, z)) continue;
      if (glimmer.startSwarm(x, z)) {
        toast('Ein Glimmerschwarm funkelt in der Nähe – schnell, er hält nur eine Minute! (Seekarte)');
        soundRef?.chime(1);
        return;
      }
    }
  };
  // Sturm: alle paar Minuten zieht Wetter auf – Regen, Blitze, hohe Wellen, mehr Elite-Gegner
  let stormNext = params.has('storm') ? 0 : 240 + Math.random() * 240, stormLeft = 0, storm = params.has('storm') ? 1 : 0, boltT = 3;
  let sailAcc = 0;
  let wasHarbor = combat.safe(ship.x, ship.z), harborT = 0;
  const announced = new Set<number>();
  $('btnLog').classList.toggle('harbor', wasHarbor);
  const simulate = (dt: number) => {
    t += dt;
    if (!menu.isOpen && (swarmT -= dt) <= 0) { swarmT = 150 + Math.random() * 120; startSwarm(); }
    harborT += dt;
    if (harborT > 0.4) {
      harborT = 0;
      const inH = ship.alive && combat.safe(ship.x, ship.z);
      if (inH !== wasHarbor) {
        wasHarbor = inH;
        $('btnLog').classList.toggle('harbor', inH);
        if (inH) {
          const at = safeAt(zn, ship.x, ship.z);
          toast(at && at.name !== zn.port ? `Aussenposten ${at.name} – sicher, Werft, Labor und Kneipe sind offen (B)` : zn.harbor ? 'Willkommen in Ankerstadt – Werft, Labor und Kneipe sind offen (B)' : `${zn.port} – Werft, Labor und Kneipe sind offen (B)`);
          barks.say('harbor', 0.7);
        }
        syncNames();
      }
      // Crew meldet besondere Gegner und kritischen Rumpf
      if (ship.alive && ship.hp < ship.maxHp * 0.3) barks.say('lowhp');
      for (const en of combat.enemies) {
        if (!en.alive || announced.has(en.id) || !(en.elite || en.ghost || en.boss)) continue;
        if (Math.hypot(en.x - ship.x, en.z - ship.z) < (en.ghost ? 110 : 70)) { announced.add(en.id); barks.say(en.boss ? 'boss' : en.ghost ? 'ghost' : 'elite', 1, en.name); }
      }
    }
    if (ship.alive && !menu.isOpen) { sailAcc += ship.speed * dt; if (sailAcc >= 20) { onQuest?.('sail', Math.floor(sailAcc)); sailAcc -= Math.floor(sailAcc); } }
    U.uTime.value = t;
    U.uCloudTime.value = t;

    // Mehrspieler: Uhr und Wetter kommen vom Server
    if (net.online && world.hour >= 0) {
      dayNight.running = false;
      dayNight.hour = (world.hour + (performance.now() - world.at) / 60000) % 24;
      stormLeft = 0; stormNext = 1e9;
      storm += Math.sign(world.storm - storm) * Math.min(Math.abs(world.storm - storm), dt / 3);
    }
    if (net.online) foes.update(dt);
    // Wetter
    if (stormLeft > 0) stormLeft -= dt;
    else if ((stormNext -= dt) <= 0) {
      stormLeft = 100 + Math.random() * 60; stormNext = 420 + Math.random() * 300;
      toast('Der Himmel verdunkelt sich – ein Sturm zieht auf! Elite-Gegner wagen sich hervor.');
    }
    const stormGoal = Math.max(zn.stormMin ?? 0, stormLeft > 0 || combat.mods.storm ? 1 : 0);
    if (!(net.online && world.hour >= 0)) storm += Math.sign(stormGoal - storm) * Math.min(Math.abs(stormGoal - storm), dt / 14);
    SEA.amp = 1 + storm * 1.15;
    U.uWaveAmp.value = SEA.amp;
    dayNight.storm = storm;
    rain.amount = storm;
    combat.storm = storm;
    dayNight.flash = Math.max(0, dayNight.flash - dt * (dayNight.flash > 0.5 ? 2 : 3.4));
    if (storm > 0.6 && (boltT -= dt) <= 0) {
      boltT = 3 + Math.random() * 7;
      const a = Math.random() * Math.PI * 2, r = 70 + Math.random() * 90;
      rain.strike(ship.x + Math.cos(a) * r, ship.z + Math.sin(a) * r);
      dayNight.flash = 1;
      const delay = r / 340 * 1000 * 4;
      setTimeout(() => soundRef?.sfx('thunder', Math.max(0.4, 1.2 - r / 200)), delay);
    }
    soundRef?.setRain(storm);

    // Gedrückt halten = Schiff folgt laufend dem Zeiger
    if (holding && pointers.size === 1) {
      const p = [...pointers.values()][0];
      setCourse(pick(p.x, p.y), false);
    }
    // Tastatur
    const kd = (a: string, b: string) => keys.has(a) || keys.has(b);
    const throttle = (kd('w', 'arrowup') ? 1 : 0) - (kd('s', 'arrowdown') ? 1 : 0);
    const turn = (kd('a', 'arrowleft') ? 1 : 0) - (kd('d', 'arrowright') ? 1 : 0);
    ship.manual = throttle || turn ? { throttle, turn } : null;
    if (ship.manual) marker.visible = false;

    // Kamera schaut etwas in Fahrtrichtung voraus
    const lead = ship.speed * 0.75;
    focus.set(ship.x + Math.sin(ship.heading) * lead, 0, ship.z + Math.cos(ship.heading) * lead);
    dayNight.update(dt, rig.target);
    const mood = dayNight.mood;
    // Farben des Seegebiets (Rostsee rostbraun, Schwefelgraben giftig gelbgrün, Leuchtalgen-Meer tiefblau)
    if (zonePal) {
      const k = zn.palette.mix;
      U.uDeep.value.lerp(zonePal.water[0], k); U.uMid.value.lerp(zonePal.water[1], k); U.uShallow.value.lerp(zonePal.water[2], k * 0.8);
      // auch der gespiegelte Himmel nimmt die Zonenfarbe an – sonst bleibt das Wasser blau
      if (zonePal.fog) { U.uSkyColor.value.lerp(zonePal.fog, k * 0.65); U.uHorizonColor.value.lerp(zonePal.fog, k * 0.75); }
      if (zonePal.fog) {
        const fog = scene.fog as THREE.FogExp2;
        fog.color.lerp(zonePal.fog, k * 0.7 * (1 - mood.night * 0.6));
        U.uFogColor.value.copy(fog.color);
        (scene.background as THREE.Color).copy(fog.color);
      }
    }
    // Nebel beim Herauszoomen dünner, damit die Übersicht klar bleibt
    const fogK = Math.pow(70 / rig.viewDist, 0.85);
    U.uFogDensity.value *= fogK;
    (scene.fog as THREE.FogExp2).density *= fogK;
    if (!ship.alive) { ship.manual = null; stopHolding(); }
    ship.update(dt, t, hm, mood.lamps, smoke, spray);
    combat.update(dt, t, mood.lamps, mood.night);
    remotes.update(dt, t, hm, mood.lamps, rig.camera, prog.level, combat.target?.id ?? null);
    if (net.online) {
      if (wasAliveNet && !ship.alive) {
        const lp = combat.lastPvp;
        const by = lp && combat.pvpRecent() ? lp.id : null;
        // von einem Spieler versenkt: ein Teil der Ladung treibt als Wrackgut im Wasser
        pendingWreck = by ? wreckOf(combat.lastLoss, prog.res, glimmer.count) : null;
        net.send({ t: 'sunk', by, ...(pendingWreck ? { wreck: pendingWreck } : {}) });
      }
      net.update(dt, myState());
    }
    wasAliveNet = ship.alive;
    U.uShip.value.set(ship.x, ship.z, ship.heading, ship.speed / ship.maxSpeed);
    U.uShipDim.value.set(ship.halfB + 0.1, ship.halfL);
    wake.update(dt, ship.x, ship.z, ship.heading, ship.speed / ship.maxSpeed, ship.sternOffset);
    // Magnetspule: Radius wächst mit dem Ausbau und mit dem Sichtfeld grosser Schiffe
    const magR = combat.stats.magnet * rig.size;
    glimmer.magnet = magR; combat.loot.magnet = magR + 2; explore.magnet = magR;
    glimmer.update(dt, t, ship.x, ship.z, mood.night, sparks);
    town.update(t, mood.lamps);
    marks.update(t, mood.lamps, ship.x, ship.z);
    life.update(dt, t, mood.night, ship.x, ship.z, spray);
    sparks.update(dt); smoke.update(dt); spray.update(dt); debris.update(dt);
    rain.update(dt, t, rig.target, rig.camera.position, 0.35 + 0.65 * (1 - mood.night) + dayNight.flash);
    motes?.update(rig.target, mood.night);
    LIGHTS.update(dt, t, mood.lamps, rig.target.x, rig.target.z, Math.max(70, rig.viewDist * 1.05));
    dayNight.setReach(Math.round(clamp(rig.viewDist * 1.15, 70, 170) / 10) * 10);
    // Regentropfen spritzen auf dem Wasser rund ums Schiff
    if (storm > 0.2) for (let k = 0; k < Math.floor(storm * 6); k++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 40;
      spray.emit({ x: ship.x + Math.cos(a) * r, y: 0.2, z: ship.z + Math.sin(a) * r, vy: 1.2 + Math.random(), grav: 9, max: 0.35, s0: 0.25, s1: 0.5, r: 1, g: 1, b: 1, a: 0.5 * storm, fadeIn: 0.02 });
    }

    rig.size += (clamp(ship.design.shape.L / 21, 1, 1.75) - rig.size) * (first ? 1 : Math.min(1, dt * 2));
    rig.update(dt, focus, first);
    first = false;
    const ws = 760 / 300;
    water.position.set(Math.round(rig.target.x / ws) * ws, 0, Math.round(rig.target.z / ws) * ws);

    // Zielmarkierung
    if (!ship.target) marker.visible = false;
    if (marker.visible) {
      markerT += dt;
      const pulse = markerT < 0.6 ? markerT / 0.6 : 1;
      ring.scale.setScalar(markerT < 0.6 ? 2.4 - pulse * 1.4 : 1 + Math.sin(t * 4) * 0.06);
      ringMat.opacity = markerT < 0.6 ? 0.95 : 0.55 + Math.sin(t * 4) * 0.15;
      ringMat.color.setRGB(1, 0.89, 0.65).multiplyScalar(1 + mood.lamps * 1.5);
    }
    return mood;
  };

  // vorberechnete Zonenfarben
  const zonePal = zn.palette.water ? { water: zn.palette.water.map((h) => new THREE.Color(h)), fog: zn.palette.fog ? new THREE.Color(zn.palette.fog) : null } : null;
  // Testhilfe: Simulation ohne Bild vorspulen (für automatische Durchspieltests)
  (window as any).__fw.step = (sec: number) => { for (let k = 0; k < sec * 30; k++) simulate(1 / 30); };

  // Für Screenshots: Simulation vorspulen
  const warp = num('warp') ?? 0;
  for (let k = 0; k < warp * 30; k++) simulate(1 / 30);

  /** Frühnebel zwischen fünf und halb neun */
  const mistMorning = (h: number) => Math.max(0, 1 - Math.abs(h - 6.7) / 1.9);
  let scaleT = 0;
  const frame = (now: number) => {
    const real = (now - last) / 1000;
    const dt = Math.min(real, 0.05);
    last = now;
    if (menu.isOpen) { requestAnimationFrame(frame); return; }
    const mood = simulate(dt);

    // Himmelsspiegelung der Metalle folgt der Tageszeit
    scene.environmentIntensity = 0.12 + 0.34 * (1 - mood.night) * (1 - storm * 0.5);
    post.exposure = mood.exposure;
    post.bloom = 0.28 + mood.bloom * 0.62;
    post.tint.copy(mood.tint);
    post.look.mist = Math.min(1, zn.look.mist + storm * 0.3 + mistMorning(dayNight.hour) * 0.3);
    post.render(dt);
    dayNight.shareShadow();

    routeTick();
    explore.update(dt, t, { x: ship.x, z: ship.z, speed: ship.speed, alive: ship.alive });
    // Koordinate, Gewässer-Ring und Kurs unter der Mini-Karte
    const cellNow = cellOf(ship.x, ship.z);
    if (cellNow !== lastCell) { lastCell = cellNow; gpCell.textContent = cellNow; }
    const ringNow = ringOf(ship.x, ship.z);
    if (ringNow !== lastRing) {
      if (lastRing >= 0) toast(ringNow > lastRing ? `${RING_NAME[ringNow]}: ${RING_NOTE[ringNow]}` : `Zurück in den ${RING_NAME[ringNow]}`);
      lastRing = ringNow;
      gpRing.textContent = ringNow ? RING_NAME[ringNow] : '';
      gpRing.hidden = !ringNow;
    }
    if (route.length) {
      gpRoute.hidden = false;
      const end = route[route.length - 1];
      gpRoute.textContent = `→ ${cellOf(end.x, end.z)} · ${Math.round(routeLength(ship.x, ship.z, route))} m`;
    } else gpRoute.hidden = true;
    if (chart.isOpen && (chartT -= dt) <= 0) { chartT = 0.2; chart.refresh(t); }

    // Seekarte (jedes zweite Bild reicht) und Ton
    if ((mapTick = (mapTick + 1) % 2) === 0) {
      minimap.draw(ship.x, ship.z, ship.heading, rig.yaw, (glimmer as any).items.map((g: any) => ({ x: g.x, z: g.z, kind: g.kind, alive: g.state === 'alive' })), ship.target, t,
        combat.enemies.filter((en) => en.alive).map((en) => ({ x: en.x, z: en.z, hostile: en.aggro, raider: en.kind === 'raider', target: en === combat.target, elite: en.elite, ghost: en.ghost, boss: en.boss, gold: en.galleon })), glimmer.swarm,
        remotes.list().map((u) => ({ x: u.x, z: u.z, target: u === combat.target, wanted: pvp.wanted(u.netId) > 0, nemesis: pvp.isNemesis(u.netId) })), combat.loot.netCrates());
    }
    sound.gewicht = Math.min(1, Math.max(0, (ship.design.shape.L - 7) / 40));
    sound.update(ship.speed / ship.maxSpeed, mood.night, combat.enemies.some((en) => en.alive && en.aggro && en.boss) ? 2 : combat.target || combat.enemies.some((en) => en.alive && en.aggro) ? 1 : 0);

    // UI
    const hh = Math.floor(dayNight.hour), mm = Math.floor((dayNight.hour - hh) * 60);
    clockTime.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    const isDay = dayNight.hour > 6 && dayNight.hour < 19.8;
    clockIcon.className = `clock-icon ${isDay ? 'sun' : 'moon'}`;
    $('clockIconChip').className = `clock-icon ${isDay ? 'sun' : 'moon'}`;
    $('clockTimeChip').textContent = clockTime.textContent;
    combatHud.update(combat, rig.camera);
    if (document.activeElement !== hourInput) hourInput.value = String(dayNight.hour);
    fpsAcc += real; fpsN++;
    if (fpsAcc > 0.5) {
      const fps = fpsN / fpsAcc;
      fpsEl.textContent = `${Math.round(fps)} fps`;
      fpsAcc = 0; fpsN = 0;
      // Läuft es auf diesem Gerät zu langsam, einmal automatisch auf "Mittel" schalten
      // zuerst Auflösung senken (kaum sichtbar), bei Luft wieder anheben
      if (!params.has('shot') && t > 4 && (scaleT += 1) >= 4) {
        const want = fps < 42 ? Math.max(0.6, resScale - 0.13) : fps > 57 && resScale < 1 ? Math.min(1, resScale + 0.08) : resScale;
        if (want !== resScale) { resScale = want; scaleT = fps < 42 ? 0 : -8; resize(); }
      }
      if (!params.has('shot') && quality === 'hoch' && !autoDone) {
        slowTime = fps < 34 && resScale < 0.75 ? slowTime + 0.5 : 0;
        if (slowTime >= 3) { autoDone = true; btnQuality.click(); toast('Grafik auf Mittel gestellt – läuft flüssiger'); }
      }
    }

    window.__fw.ready = true;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame((n) => { last = n; frame(n); });
  setTimeout(() => $('loader').classList.add('done'), 150);
  if (!params.has('zoom') && !params.has('shot')) {
    // Kamerafahrt: von hoch oben langsam aufs Schiff zu
    rig.dist = 150;
    rig.zoomSpeed = 0.9;
    setTimeout(() => { rig.zoomSpeed = 6; }, 3500);
  }
  setTimeout(() => toast('Klick aufs Wasser, um Kurs zu setzen'), 1200);
  setTimeout(() => toast('Neu: das Logbuch (B) – Werft, Labor, Crew und Gilde'), 5200);
  if (params.has('menu')) setTimeout(() => menu.open(params.get('menu') as any || undefined), 300);
}

const boot = (data?: Saved) => start(data ?? {}).catch((err) => {
  console.error(err);
  const sub = document.getElementById('loaderSub');
  if (sub) sub.textContent = 'Fehler beim Laden: WebGL 2 wird benötigt.';
});
const go = () => {
  if (window.claude?.hot?.ready) window.claude.hot.ready(boot);
  else boot(window.claude?.hot?.data ?? {});
};
// mit Konto: erst den Cloud-Stand prüfen (höchstens ~3,5 s), dann starten
if (account.on && !params.has('shot') && !params.has('demo')) preSync(account).then((r) => { accSync = r; }).catch(() => { /* offline */ }).finally(go);
else go();
