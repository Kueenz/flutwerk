// Spielfortschritt und Wirtschaft: Rohstoffe, Upgrades, Labor, Crew, Talente, Gilde, Bestiarium.
import type { Quest } from './quests';
// Alle Kampfwerte werden hier aus dem Fortschritt abgeleitet (computeStats).

export type ResKey = 'schwefel' | 'kalk' | 'salz' | 'schrott' | 'algen';
export type AmmoKey = 'iron' | 'fire' | 'acid' | 'lime' | 'frost';
export type UpKey = 'hull' | 'armor' | 'sails' | 'cannons' | 'reload' | 'range' | 'harpoonDmg' | 'harpoonHold' | 'harpoonCd';
export type ShipKey = 'floss' | 'kutter' | 'schoner' | 'fregatte' | 'panzerbarke' | 'irrlicht';
export type EnemyKind = 'jelly' | 'serpent' | 'raider' | 'crab' | 'worm';
export type Cost = Partial<Record<ResKey | 'gold' | 'glimmer', number>>;

export const RES: Record<ResKey, { name: string; desc: string; from: string }> = {
  schwefel: { name: 'Schwefel', desc: 'Gelbe Kristalle aus den Vulkanquellen. Brennt mit blauer Flamme.', from: 'Plünderer, später der Schwefelgraben' },
  kalk: { name: 'Kalk', desc: 'Aus Muschelschalen und Aal-Schuppen gebrannt. Stark basisch.', from: 'Schlammaale, Riffe' },
  salz: { name: 'Salz', desc: 'Aus Meerwasser gesiedet. Grundstoff für viele Reaktionen.', from: 'Quallen, Aale, Plünderer' },
  schrott: { name: 'Metallschrott', desc: 'Bleche, Nieten, alte Rohre – Rohmaterial für die Werft.', from: 'Plünderer, Wracks' },
  algen: { name: 'Algenextrakt', desc: 'Öliger Auszug aus Leuchtalgen. Haftet, brennt, leuchtet.', from: 'Leuchtquallen' },
};

export interface AmmoDef {
  name: string; short: string; dmg: number; color: string; desc: string; effect: string;
  research: Cost & { level?: number }; recipe: Cost; batch: number; why: string; soon?: boolean;
}

export const AMMO_DEFS: Record<AmmoKey, AmmoDef> = {
  iron: { name: 'Eisenkugel', short: 'Eisen', dmg: 34, color: '#3a3e44', desc: 'Gegossenes Eisen. Unbegrenzt vorrätig.', effect: 'Grundschaden',
    research: {}, recipe: {}, batch: 0, why: 'Dichte macht Wucht: Eisen (7,9 g/cm³) trägt viel Bewegungsenergie ins Ziel – E = ½·m·v².' },
  fire: { name: 'Brandkugel', short: 'Brand', dmg: 24, color: '#ff8a3a', desc: 'Setzt Ziele in Brand: 6 Schaden pro Sekunde, 6 Sekunden lang.', effect: 'Brand: Schaden über Zeit',
    research: {}, recipe: { schwefel: 2, algen: 1, gold: 10 }, batch: 6,
    why: 'Schwefel verbrennt mit Luftsauerstoff zu Schwefeldioxid: S + O₂ → SO₂, stark exotherm. Das ölige Algenextrakt hält die Glut am Holz fest.' },
  acid: { name: 'Säurekugel', short: 'Säure', dmg: 26, color: '#8fdc3a', desc: 'Zerfrisst Panzerung: Das Ziel nimmt 6 Sekunden lang 25 % mehr Schaden.', effect: 'Korrosion: +25 % Schaden',
    research: { gold: 250, glimmer: 6, level: 2 }, recipe: { schwefel: 2, salz: 1, gold: 15 }, batch: 6,
    why: 'Aus Schwefel entsteht über SO₃ Schwefelsäure. Sie löst Eisen auf: Fe + H₂SO₄ → FeSO₄ + H₂ – das Metall wird mürbe.' },
  lime: { name: 'Kalkkugel', short: 'Kalk', dmg: 22, color: '#f2ede2', desc: 'Gegen Wesen fast doppelt so stark (×1,8).', effect: '×1,8 gegen Wesen',
    research: { gold: 320, glimmer: 8, level: 3 }, recipe: { kalk: 3, gold: 10 }, batch: 6,
    why: 'Gebrannter Kalk reagiert heftig mit Wasser: CaO + H₂O → Ca(OH)₂ + Wärme. Die heisse Lauge neutralisiert die Säure im Gewebe der Wesen.' },
  frost: { name: 'Frostkugel', short: 'Frost', dmg: 22, color: '#8fd8ff', desc: 'Verlangsamt das Ziel 3 Sekunden lang um die Hälfte.', effect: 'Verlangsamung 50 %',
    research: { gold: 420, glimmer: 10, level: 4 }, recipe: { salz: 2, algen: 1, schrott: 1, gold: 15 }, batch: 6,
    why: 'Ammoniumnitrat löst sich endotherm: Die Lösung entzieht der Umgebung Wärme – das Prinzip des Kältepacks.' },
};
export const AMMO_ORDER: AmmoKey[] = ['iron', 'fire', 'acid', 'lime', 'frost'];

export interface UpDef { name: string; group: 'werft' | 'waffen'; desc: string; per: string; base: number; res: Cost; max: number }
export const UPGRADES: Record<UpKey, UpDef> = {
  hull: { name: 'Rumpfplanken', group: 'werft', desc: 'Dickere Planken, mehr Lebenspunkte.', per: '+12 % Rumpf', base: 120, res: { schrott: 2 }, max: 5 },
  armor: { name: 'Panzerplatten', group: 'werft', desc: 'Aufgenietete Bleche schlucken Treffer.', per: '−6 % Schaden', base: 150, res: { schrott: 3 }, max: 5 },
  sails: { name: 'Segeltuch', group: 'werft', desc: 'Leichteres, dichteres Tuch fängt mehr Wind.', per: '+5 % Tempo', base: 110, res: { glimmer: 2 }, max: 5 },
  cannons: { name: 'Kanonenrohre', group: 'waffen', desc: 'Längere Rohre, mehr Druck, mehr Wucht.', per: '+10 % Schaden', base: 140, res: { schrott: 2 }, max: 5 },
  reload: { name: 'Lafetten', group: 'waffen', desc: 'Schnellere Ladeläufe an den Geschützen.', per: '−8 % Nachladezeit', base: 160, res: { glimmer: 2 }, max: 5 },
  range: { name: 'Richtvisier', group: 'waffen', desc: 'Messingvisier für weite Schüsse.', per: '+3 m Reichweite', base: 120, res: { glimmer: 1, salz: 1 }, max: 5 },
  harpoonDmg: { name: 'Harpunenspitze', group: 'waffen', desc: 'Widerhaken aus gehärtetem Stahl.', per: '+20 % Harpunenschaden', base: 100, res: { schrott: 1, kalk: 1 }, max: 5 },
  harpoonHold: { name: 'Stahlseil', group: 'waffen', desc: 'Stärkeres Seil hält Beute länger fest.', per: '+0,6 s Haltezeit', base: 100, res: { algen: 1 }, max: 5 },
  harpoonCd: { name: 'Federwinde', group: 'waffen', desc: 'Schnelleres Nachladen der Harpune.', per: '−0,7 s Abklingzeit', base: 120, res: { schrott: 1 }, max: 5 },
};

export interface ShipDef { name: string; role: string; hp: number; speed: number; dmg: number; armor: number; slots: number; cost: Cost; level: number; scale: number; event?: string; retired?: boolean; desc: string; masts: number }
export const SHIPS: Record<ShipKey, ShipDef> = {
  floss: { name: 'Treibholz-Floss', role: 'Startschiff', hp: 500, speed: 12, dmg: 0.6, armor: 0, slots: 1, cost: {}, level: 1, scale: 0.7, retired: true, desc: 'Damit fing alles an. Liegt jetzt als Erinnerung am Steg.', masts: 1 },
  kutter: { name: 'Kutter', role: 'Allrounder', hp: 1000, speed: 17, dmg: 1, armor: 0, slots: 3, cost: {}, level: 1, scale: 1, desc: 'Wendig, robust, aus Schrott und Liebe gebaut.', masts: 2 },
  schoner: { name: 'Schoner', role: 'Schnell und wendig', hp: 1150, speed: 19.5, dmg: 1.05, armor: 0, slots: 4, cost: { gold: 1500, schrott: 8 }, level: 3, scale: 1.06, desc: 'Schlanker Rumpf, hohe Masten. Der Jäger unter den Schiffen.', masts: 2 },
  fregatte: { name: 'Fregatte', role: 'Stark in allem', hp: 1600, speed: 16, dmg: 1.15, armor: 0.05, slots: 5, cost: { gold: 4000, schrott: 16, glimmer: 20 }, level: 5, scale: 1.15, desc: 'Drei Masten, doppelte Geschützreihe. Respekt auf allen Zonen.', masts: 3 },
  panzerbarke: { name: 'Panzerbarke', role: 'Schwer, viele Kanonen', hp: 2400, speed: 13.5, dmg: 1.25, armor: 0.15, slots: 6, cost: { gold: 8000, schrott: 30, glimmer: 40 }, level: 8, scale: 1.22, desc: 'Eine schwimmende Festung mit Stahlbug. Langsam, aber nicht zu versenken.', masts: 3 },
  irrlicht: { name: 'Irrlicht', role: 'Geisterschiff', hp: 1400, speed: 21, dmg: 1.12, armor: 0.05, slots: 4, cost: {}, level: 1, scale: 1.08, event: 'Nebelnacht', desc: 'Halb durchsichtig, leuchtet nachts. Zehn Nebelmarken vom Nebelfahrer rufen es herbei.', masts: 2 },
};
export const SHIP_ORDER: ShipKey[] = ['floss', 'kutter', 'schoner', 'fregatte', 'panzerbarke', 'irrlicht'];

export interface SailDef { name: string; top: string; bottom: string; stripe: string; patch: string[]; cost: Cost }
export const SAILS: Record<string, SailDef> = {
  klassisch: { name: 'Klassisch', top: '#f4ead2', bottom: '#e3d4b2', stripe: 'rgba(42,138,135,0.75)', patch: ['#d8c39a', '#cdb7a0'], cost: {} },
  lagune: { name: 'Lagune', top: '#e8fbf6', bottom: '#9fe3d8', stripe: 'rgba(20,110,120,0.8)', patch: ['#c8f0ea', '#b0e6de'], cost: { glimmer: 12 } },
  mitternacht: { name: 'Mitternacht', top: '#2c3a66', bottom: '#151d3a', stripe: 'rgba(214,178,106,0.9)', patch: ['#33427a', '#243058'], cost: { glimmer: 18 } },
  sonnenaufgang: { name: 'Sonnenaufgang', top: '#ffd9a0', bottom: '#f08a6a', stripe: 'rgba(160,50,70,0.75)', patch: ['#ffc890', '#f4a080'], cost: { glimmer: 18 } },
  glimmergold: { name: 'Glimmergold', top: '#fff0b8', bottom: '#e6b43c', stripe: 'rgba(120,80,10,0.8)', patch: ['#ffe490', '#f0c860'], cost: { glimmer: 30 } },
};

export type CrewRole = 'Kanonierin' | 'Harpunier' | 'Navigatorin' | 'Zimmermann' | 'Chemikerin' | 'Ausguck' | 'Steuerfrau' | 'Smutje';
export interface CrewDef { id: string; name: string; nick: string; role: CrewRole; bonus: string; cost: number; seed: number; quote: string }
export const CREW: CrewDef[] = [
  { id: 'jola', name: 'Jola Brenner', nick: 'Funke', role: 'Kanonierin', bonus: '+10 % Kanonenschaden', cost: 300, seed: 11, quote: 'Ich zähle bis drei. Die Kanonen zählen bis zwei.' },
  { id: 'ivo', name: 'Ivo Tiefgang', nick: 'Haken', role: 'Harpunier', bonus: '+25 % Harpunenschaden, +0,5 s Haltezeit', cost: 280, seed: 23, quote: 'Was ich einmal festhalte, lass ich nicht mehr los.' },
  { id: 'mara', name: 'Mara Windspiel', nick: 'Kompass', role: 'Navigatorin', bonus: '+7 % Tempo', cost: 260, seed: 37, quote: 'Der Wind lügt nie. Nur Karten tun das.' },
  { id: 'bodo', name: 'Bodo Hobel', nick: 'Spund', role: 'Zimmermann', bonus: '+8 % Rumpf, Reparatur +30 %', cost: 320, seed: 41, quote: 'Ein Leck ist nur ein Loch mit Ehrgeiz.' },
  { id: 'lina', name: 'Lina Kolben', nick: 'Dr. Kolben', role: 'Chemikerin', bonus: '+2 Kugeln pro Herstellung, Forschung −15 %', cost: 350, seed: 53, quote: 'Alles ist Chemie. Auch das Glück.' },
  { id: 'kalle', name: 'Kalle Krähennest', nick: 'Fernglas', role: 'Ausguck', bonus: '+4 m Reichweite', cost: 240, seed: 61, quote: 'Ich sehe die Wolke, bevor sie weiss, dass sie regnet.' },
  { id: 'ronja', name: 'Ronja Ruder', nick: 'Kurve', role: 'Steuerfrau', bonus: '+12 % Wendigkeit', cost: 250, seed: 73, quote: 'Halt dich fest. Nein, fester.' },
  { id: 'fenna', name: 'Fenna Pfeffer', nick: 'Smutje', role: 'Smutje', bonus: 'Heilt 1 % Rumpf pro 5 s auf See', cost: 200, seed: 89, quote: 'Mit vollem Bauch segelt sich jeder Sturm.' },
];

export interface TalentDef { id: string; tree: 'Kanonier' | 'Harpunier' | 'Navigator' | 'Chemiker'; name: string; desc: string }
export const TALENTS: TalentDef[] = [
  { id: 'k1', tree: 'Kanonier', name: 'Ruhige Hand', desc: '+5 % Kanonenschaden' },
  { id: 'k2', tree: 'Kanonier', name: 'Pulverkammer', desc: '−5 % Nachladezeit' },
  { id: 'k3', tree: 'Kanonier', name: 'Glutnest', desc: 'Brand dauert 2 s länger' },
  { id: 'h1', tree: 'Harpunier', name: 'Fischerblut', desc: '+15 % Harpunenschaden' },
  { id: 'h2', tree: 'Harpunier', name: 'Eiserner Griff', desc: '+0,5 s Haltezeit' },
  { id: 'h3', tree: 'Harpunier', name: 'Schnellwurf', desc: '−0,5 s Abklingzeit' },
  { id: 'n1', tree: 'Navigator', name: 'Rückenwind', desc: '+4 % Tempo' },
  { id: 'n2', tree: 'Navigator', name: 'Scharfe Wende', desc: '+10 % Wendigkeit' },
  { id: 'n3', tree: 'Navigator', name: 'Haken schlagen', desc: 'Gegner streuen 12 % weiter' },
  { id: 'c1', tree: 'Chemiker', name: 'Saubere Charge', desc: '+1 Kugel pro Herstellung' },
  { id: 'c2', tree: 'Chemiker', name: 'Gute Notizen', desc: 'Forschung −10 %' },
  { id: 'c3', tree: 'Chemiker', name: 'Glimmerkunde', desc: '+10 % Glimmer aus Beute' },
];

export interface GuildDef { id: string; name: string; tag: string; focus: string; members: number; cap: number; level: number; bonus: string; desc: string; color: string; color2: string; symbol: Sym; minLevel: number }
export type Sym = 'anchor' | 'wave' | 'flame' | 'star' | 'gear' | 'harpoons' | 'kraken' | 'compass';
export const GUILDS: GuildDef[] = [
  { id: 'lfk', name: 'Leuchtflut-Kompanie', tag: 'LFK', focus: 'Monsterjagd · PvE', members: 38, cap: 50, level: 4, bonus: '+5 % Gold', desc: 'Wir jagen, was im Dunkeln leuchtet. Neue Kapitäne willkommen, jeden Abend Konvoi-Fahrten.', color: '#1f8a87', color2: '#e8fbf6', symbol: 'wave', minLevel: 1 },
  { id: 'rk', name: 'Die Rostkrähen', tag: 'RK', focus: 'Seegefechte · PvP', members: 22, cap: 40, level: 5, bonus: '+5 % Kanonenschaden', desc: 'Wer uns sieht, sieht rot. Aufnahme nach Probefahrt im Schwefelgraben.', color: '#2a1e1c', color2: '#d9573c', symbol: 'harpoons', minLevel: 2 },
  { id: 'abg', name: 'Ankerstädter Bergungsgilde', tag: 'ABG', focus: 'Handel · Schatzsuche', members: 45, cap: 60, level: 6, bonus: '+10 % Rohstoffe', desc: 'Wracks, Ruinen, Kartenfragmente: Wir holen hoch, was die Flut verschluckt hat.', color: '#6b4a2e', color2: '#e8c878', symbol: 'anchor', minLevel: 1 },
  { id: 'sgs', name: 'Schwefelgraben-Syndikat', tag: 'SGS', focus: 'Gesetzlose Zonen', members: 12, cap: 30, level: 3, bonus: '+8 % Erfahrung', desc: 'Wo andere umkehren, fängt unser Feierabend an.', color: '#3a2e10', color2: '#f2c230', symbol: 'flame', minLevel: 3 },
];

export interface Progress {
  v: number;
  gold: number; level: number; xp: number;
  res: Record<ResKey, number>;
  ammo: Record<AmmoKey, number>;
  research: Record<AmmoKey, boolean>;
  up: Record<UpKey, number>;
  ships: ShipKey[]; ship: ShipKey;
  sails: string[]; sail: string;
  crew: string[];
  talents: string[];
  guild: string | null;
  /** Gildenauftrag: besiegte Gegner seit Beitritt */
  gq: number;
  ownGuild: { name: string; tag: string; color: string; color2: string; symbol: Sym } | null;
  kills: Record<EnemyKind, number>;
  /** aktuelles Seegebiet (world/zones.ts) */
  zone: string;
  trophies: Record<string, number>;
  stats: { goldEarned: number; shotsFired: number; hits: number; sunk: number; crafted: number; ghosts: number; elites: number; bosses: number; glimmer: number; crits: number };
  achievements: string[];
  /** offene Aufträge vom Kopfgeld-Brett */
  quests: Quest[]; questN: number; questsDone: number;
  /** eingesammelte Glimmer (Kristalle) */
  glimmer: number;
}

export function newProgress(): Progress {
  return {
    v: 1, gold: 600, level: 1, xp: 0,
    res: { schwefel: 4, kalk: 2, salz: 3, schrott: 4, algen: 2 },
    ammo: { iron: Infinity, fire: 12, acid: 0, lime: 0, frost: 0 },
    research: { iron: true, fire: true, acid: false, lime: false, frost: false },
    up: { hull: 0, armor: 0, sails: 0, cannons: 0, reload: 0, range: 0, harpoonDmg: 0, harpoonHold: 0, harpoonCd: 0 },
    ships: ['floss', 'kutter'], ship: 'kutter',
    sails: ['klassisch'], sail: 'klassisch',
    crew: [], talents: [], guild: null, ownGuild: null, gq: 0,
    kills: { jelly: 0, serpent: 0, raider: 0, crab: 0, worm: 0 },
    zone: 'bucht',
    trophies: {},
    stats: { goldEarned: 0, shotsFired: 0, hits: 0, sunk: 0, crafted: 0, ghosts: 0, elites: 0, bosses: 0, glimmer: 0, crits: 0 },
    achievements: [],
    quests: [], questN: 0, questsDone: 0, glimmer: 0,
  };
}

const KEY = 'flutwerk-save-v1';
export function loadProgress(): Progress {
  const p = newProgress();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      Object.assign(p, s, {
        res: { ...p.res, ...s.res }, ammo: { ...p.ammo, ...s.ammo, iron: Infinity }, research: { ...p.research, ...s.research },
        up: { ...p.up, ...s.up }, kills: { ...p.kills, ...s.kills }, stats: { ...p.stats, ...s.stats },
      });
    }
  } catch { /* kein Speicher verfügbar – neues Spiel */ }
  return p;
}
export function saveProgress(p: Progress) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...p, ammo: { ...p.ammo, iron: 0 } })); } catch { /* egal */ }
}

// --- Kosten -------------------------------------------------------------
export function upgradeCost(k: UpKey, lvl: number): Cost {
  const d = UPGRADES[k];
  const c: Cost = { gold: Math.round(d.base * Math.pow(1.75, lvl) / 10) * 10 };
  for (const [r, n] of Object.entries(d.res)) c[r as ResKey] = (n as number) * (lvl + 1);
  return c;
}
export function researchCost(p: Progress, k: AmmoKey): Cost {
  const r = AMMO_DEFS[k].research;
  const mul = (p.crew.includes('lina') ? 0.85 : 1) * (p.talents.includes('c2') ? 0.9 : 1);
  return { gold: Math.round((r.gold ?? 0) * mul), glimmer: Math.round((r.glimmer ?? 0) * mul) };
}
export function have(p: Progress, glimmer: number, c: Cost) {
  for (const [k, n] of Object.entries(c)) {
    if (!n) continue;
    const own = k === 'gold' ? p.gold : k === 'glimmer' ? glimmer : p.res[k as ResKey];
    if (own < (n as number)) return false;
  }
  return true;
}
/** Kosten abziehen; Glimmer wird über die Rückgabe verrechnet */
export function pay(p: Progress, c: Cost): number {
  let gl = 0;
  for (const [k, n] of Object.entries(c)) {
    if (!n) continue;
    if (k === 'gold') p.gold -= n as number;
    else if (k === 'glimmer') gl += n as number;
    else p.res[k as ResKey] -= n as number;
  }
  return gl;
}
export const craftBatch = (p: Progress, k: AmmoKey) => AMMO_DEFS[k].batch + (p.crew.includes('lina') ? 2 : 0) + (p.talents.includes('c1') ? 1 : 0);
export const crewSlots = (p: Progress) => SHIPS[p.ship].slots;
export const talentPoints = (p: Progress) => Math.max(0, p.level - 1) - p.talents.length;

// --- Abgeleitete Kampfwerte ------------------------------------------------
export interface Stats {
  maxHp: number; armor: number; speed: number; turn: number;
  reload: number; range: number; dmgMul: number;
  harpoonMul: number; harpoonHold: number; harpoonCd: number;
  repairMul: number; goldMul: number; xpMul: number; resMul: number; glimmerMul: number;
  burnTime: number; enemySpread: number; seaRegen: number; scale: number;
  beast: Record<EnemyKind, number>;
}

export function bestiaryTier(kills: number) { return kills >= 10 ? 3 : kills >= 5 ? 2 : kills >= 1 ? 1 : 0; }

export function computeStats(p: Progress): Stats {
  const ship = SHIPS[p.ship];
  const lvl = Math.pow(1.08, p.level - 1);
  const crew = (id: string) => p.crew.includes(id);
  const tal = (id: string) => p.talents.includes(id);
  const g = p.guild;
  const own = !!p.ownGuild && g === 'own';
  return {
    maxHp: Math.round(ship.hp * lvl * (1 + 0.12 * p.up.hull) * (crew('bodo') ? 1.08 : 1)),
    armor: Math.min(0.55, ship.armor + 0.06 * p.up.armor),
    speed: ship.speed * (1 + 0.05 * p.up.sails) * (crew('mara') ? 1.07 : 1) * (tal('n1') ? 1.04 : 1),
    turn: (crew('ronja') ? 1.12 : 1) * (tal('n2') ? 1.1 : 1),
    reload: 3.0 * Math.pow(0.92, p.up.reload) * (tal('k2') ? 0.95 : 1),
    range: 40 + 3 * p.up.range + (crew('kalle') ? 4 : 0),
    dmgMul: lvl * ship.dmg * (1 + 0.1 * p.up.cannons) * (crew('jola') ? 1.1 : 1) * (tal('k1') ? 1.05 : 1) * (g === 'rk' ? 1.05 : 1),
    harpoonMul: lvl * (1 + 0.2 * p.up.harpoonDmg) * (crew('ivo') ? 1.25 : 1) * (tal('h1') ? 1.15 : 1),
    harpoonHold: 3 + 0.6 * p.up.harpoonHold + (crew('ivo') ? 0.5 : 0) + (tal('h2') ? 0.5 : 0),
    harpoonCd: Math.max(2.5, 6 - 0.7 * p.up.harpoonCd - (tal('h3') ? 0.5 : 0)),
    repairMul: crew('bodo') ? 1.3 : 1,
    goldMul: (g === 'lfk' ? 1.05 : 1) * (own ? 1.03 : 1),
    xpMul: g === 'sgs' ? 1.08 : 1,
    resMul: g === 'abg' ? 1.1 : 1,
    glimmerMul: tal('c3') ? 1.1 : 1,
    burnTime: 6 + (tal('k3') ? 2 : 0),
    enemySpread: tal('n3') ? 1.12 : 1,
    seaRegen: crew('fenna') ? 0.002 : 0,
    scale: ship.scale,
    beast: Object.fromEntries((['jelly', 'serpent', 'raider', 'crab', 'worm'] as EnemyKind[]).map((k) => [k, bestiaryTier(p.kills[k] ?? 0) >= 3 ? 1.05 : 1])) as Record<EnemyKind, number>,
  };
}

export const xpNext = (level: number) => Math.round(100 * Math.pow(level, 1.5));
