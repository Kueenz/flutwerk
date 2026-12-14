// Spielfortschritt und Wirtschaft: Rohstoffe, Upgrades, Labor, Crew, Talente, Gilde, Bestiarium.
import type { Riddle } from './riddles';
import type { Quest } from './quests';
// Alle Kampfwerte werden hier aus dem Fortschritt abgeleitet (computeStats).

export type ResKey = 'schwefel' | 'kalk' | 'salz' | 'schrott' | 'algen' | 'perlmutt' | 'kupfer' | 'salpeter';
export type AmmoKey = 'iron' | 'fire' | 'acid' | 'lime' | 'frost' | 'chain';
export type BombKey = 'splitter' | 'thermit' | 'natrium' | 'phosphor';
export type UpKey = 'hull' | 'armor' | 'sails' | 'pumps' | 'salvage' | 'cannons' | 'reload' | 'range' | 'powder' | 'harpoonDmg' | 'harpoonHold' | 'harpoonCd';
export type ShipKey = 'floss' | 'kutter' | 'schoner' | 'fregatte' | 'panzerbarke' | 'sturmvogel' | 'flutbrecher' | 'glimmerklipper' | 'irrlicht' | 'nebelgaleone' | 'nebelkaiserin' | 'schillerschoner' | 'kalmarjaeger';
export type EnemyKind = 'jelly' | 'serpent' | 'raider' | 'crab' | 'worm' | 'kraken';
export type Cost = Partial<Record<ResKey | 'gold' | 'glimmer', number>>;

export const RES: Record<ResKey, { name: string; desc: string; from: string }> = {
  schwefel: { name: 'Schwefel', desc: 'Gelbe Kristalle aus den Vulkanquellen. Brennt mit blauer Flamme.', from: 'Plünderer, später der Schwefelgraben' },
  kalk: { name: 'Kalk', desc: 'Aus Muschelschalen und Aal-Schuppen gebrannt. Stark basisch.', from: 'Schlammaale, Riffe' },
  salz: { name: 'Salz', desc: 'Aus Meerwasser gesiedet. Grundstoff für viele Reaktionen.', from: 'Quallen, Aale, Plünderer' },
  schrott: { name: 'Metallschrott', desc: 'Bleche, Nieten, alte Rohre – Rohmaterial für die Werft.', from: 'Plünderer, Wracks' },
  algen: { name: 'Algenextrakt', desc: 'Öliger Auszug aus Leuchtalgen. Haftet, brennt, leuchtet.', from: 'Leuchtquallen' },
  perlmutt: { name: 'Perlmutt', desc: 'Schimmernde Schalenstücke. Hart, leicht und bricht kaum – ideal für Tuch, Visier und Seil.', from: 'Leuchtalgen-Meer (jeder Sieg dort)' },
  kupfer: { name: 'Kupferblech', desc: 'Grün angelaufene Platten aus versunkenen Wracks. Rostet nicht – darum baut die Werft damit.', from: 'Rostsee (jeder Sieg dort)' },
  salpeter: { name: 'Salpeter', desc: 'Weisse Kristallkrusten von den heissen Schloten. Der Kern jedes guten Schwarzpulvers.', from: 'Schwefelgraben (jeder Sieg dort)' },
};
/** Seltene Rohstoffe: nur in einem bestimmten Seegebiet zu finden */
export const ZONE_RES: Record<string, ResKey> = { leucht: 'perlmutt', rost: 'kupfer', schwefel: 'salpeter' };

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
  chain: { name: 'Kettenkugel', short: 'Kette', dmg: 30, color: '#6a6e74', desc: 'Zwei Halbkugeln an einer Kette: ×1,4 gegen Schiffe, zerfetzt die Takelage – das Ziel ist 4 Sekunden lang 40 % langsamer.', effect: '×1,4 gegen Schiffe, bremst',
    research: { gold: 900, glimmer: 12, level: 5 }, recipe: { schrott: 2, gold: 15 }, batch: 6,
    why: 'Die beiden Hälften drehen sich um ihren gemeinsamen Schwerpunkt. Der Drehimpuls bleibt erhalten – die Kette spannt sich und reisst Tauwerk und Segel mit.' },
};
export const AMMO_ORDER: AmmoKey[] = ['iron', 'fire', 'acid', 'lime', 'frost', 'chain'];

/** Bomben für den Mörser (Taste G): fliegen im hohen Bogen und treffen alles im Umkreis */
export interface BombDef {
  name: string; short: string; dmg: number; radius: number; color: string; desc: string; effect: string;
  research: Cost & { level?: number }; recipe: Cost; batch: number; why: string; formula: string;
}
export const BOMB_DEFS: Record<BombKey, BombDef> = {
  splitter: { name: 'Splitterbombe', short: 'Splitter', dmg: 110, radius: 9, color: '#3a3e44', desc: 'Schwarzpulver in einer Eisenhülle. Trifft alles im Umkreis von 9 m.', effect: 'Flächenschaden',
    research: {}, recipe: { schrott: 2, schwefel: 1, gold: 20 }, batch: 3, formula: '2 KNO₃ + S + 3 C → K₂S + N₂ + 3 CO₂',
    why: 'Aus wenig festem Pulver wird in Millisekunden sehr viel heisses Gas – das Volumen wächst um das Tausendfache und sprengt die Hülle.' },
  thermit: { name: 'Thermitbombe', short: 'Thermit', dmg: 70, radius: 8, color: '#ff7a2a', desc: 'Brennt mit 2500 °C: setzt alles im Umkreis 8 Sekunden lang in Brand (10 Schaden pro Sekunde).', effect: 'Fläche + starker Brand',
    research: { gold: 1500, glimmer: 20, level: 6 }, recipe: { schrott: 3, kupfer: 1, gold: 40 }, batch: 3, formula: 'Fe₂O₃ + 2 Al → Al₂O₃ + 2 Fe',
    why: 'Aluminium entreisst dem Rost den Sauerstoff. Die Reaktion ist so stark exotherm, dass flüssiges Eisen entsteht – sie braucht keine Luft und brennt sogar unter Wasser weiter.' },
  natrium: { name: 'Natriumbombe', short: 'Natrium', dmg: 150, radius: 11, color: '#e8e4d8', desc: 'Platzt beim Aufprall aufs Wasser. Grosser Radius, gegen Wesen ×1,3.', effect: 'grosse Fläche, ×1,3 gegen Wesen',
    research: { gold: 2200, glimmer: 30, level: 8 }, recipe: { salz: 4, kupfer: 1, gold: 45 }, batch: 3, formula: '2 Na + 2 H₂O → 2 NaOH + H₂↑',
    why: 'Natrium gibt sein Aussenelektron sofort ab. Die Wärme entzündet den Wasserstoff – deshalb lagert man Natrium unter Petroleum. Zurück bleibt Natronlauge.' },
  phosphor: { name: 'Phosphorbombe', short: 'Phosphor', dmg: 40, radius: 13, color: '#f4fff0', desc: 'Grellweisser Rauch: Gegner im Umkreis verlieren dich 6 Sekunden aus den Augen, werden langsamer und nehmen 25 % mehr Schaden.', effect: 'blendet, bremst, +25 % Schaden',
    research: { gold: 2800, glimmer: 35, level: 10 }, recipe: { kalk: 3, salpeter: 1, gold: 35 }, batch: 3, formula: 'P₄ + 5 O₂ → P₄O₁₀',
    why: 'Weisser Phosphor entzündet sich an der Luft von selbst. Das Oxid zieht Wasser an und bildet Phosphorsäure – ein dichter, weisser Nebel.' },
};
export const BOMB_ORDER: BombKey[] = ['splitter', 'thermit', 'natrium', 'phosphor'];
/** Mörser ab dieser Kapitänsstufe */
export const MORTAR_LEVEL = 3;
export const bombCd = (p: Progress) => 8 * (p.crew.includes('oskar') ? 0.8 : 1);

/** Ausbaustufen: 1–5 mit Grundstoffen, 6–10 zusätzlich mit seltenen Rohstoffen aus den fernen Gewässern */
export interface UpDef { name: string; group: 'werft' | 'waffen'; desc: string; per: string; per2?: string; base: number; res: Cost; rare: ResKey; max: number }
export const UP_MAX = 10;
export const UPGRADES: Record<UpKey, UpDef> = {
  hull: { name: 'Rumpfplanken', group: 'werft', desc: 'Dickere Planken, mehr Lebenspunkte.', per: '+12 % Rumpf', base: 120, res: { schrott: 2 }, rare: 'kupfer', max: UP_MAX },
  armor: { name: 'Panzerplatten', group: 'werft', desc: 'Aufgenietete Bleche schlucken Treffer.', per: '−6 % Schaden', per2: '−3 % Schaden', base: 150, res: { schrott: 3 }, rare: 'kupfer', max: UP_MAX },
  sails: { name: 'Segeltuch', group: 'werft', desc: 'Leichteres, dichteres Tuch fängt mehr Wind.', per: '+5 % Tempo', per2: '+3 % Tempo', base: 110, res: { glimmer: 2 }, rare: 'perlmutt', max: UP_MAX },
  pumps: { name: 'Lenzpumpen', group: 'werft', desc: 'Pumpen das Wasser aus dem Rumpf – das Schiff flickt sich auf See langsam selbst.', per: '+0,05 % Rumpf pro Sekunde', base: 180, res: { schrott: 2, salz: 1 }, rare: 'kupfer', max: UP_MAX },
  salvage: { name: 'Bergungsnetz', group: 'werft', desc: 'Ein feinmaschiges Netz am Heck fischt mehr aus jedem Wrack.', per: '+6 % Gold und Rohstoffe', base: 150, res: { algen: 2 }, rare: 'perlmutt', max: UP_MAX },
  cannons: { name: 'Kanonenrohre', group: 'waffen', desc: 'Längere Rohre, mehr Druck, mehr Wucht.', per: '+10 % Schaden', base: 140, res: { schrott: 2 }, rare: 'salpeter', max: UP_MAX },
  reload: { name: 'Lafetten', group: 'waffen', desc: 'Schnellere Ladeläufe an den Geschützen.', per: '−8 % Nachladezeit', per2: '−4 % Nachladezeit', base: 160, res: { glimmer: 2 }, rare: 'kupfer', max: UP_MAX },
  range: { name: 'Richtvisier', group: 'waffen', desc: 'Messingvisier für weite Schüsse.', per: '+3 m Reichweite', per2: '+2 m Reichweite', base: 120, res: { glimmer: 1, salz: 1 }, rare: 'perlmutt', max: UP_MAX },
  powder: { name: 'Pulvermischung', group: 'waffen', desc: 'Feiner gekörntes Schwarzpulver brennt gleichmässiger ab – mehr Volltreffer.', per: '+2 % Volltreffer-Chance', base: 200, res: { schwefel: 2 }, rare: 'salpeter', max: UP_MAX },
  harpoonDmg: { name: 'Harpunenspitze', group: 'waffen', desc: 'Widerhaken aus gehärtetem Stahl.', per: '+20 % Harpunenschaden', base: 100, res: { schrott: 1, kalk: 1 }, rare: 'kupfer', max: UP_MAX },
  harpoonHold: { name: 'Stahlseil', group: 'waffen', desc: 'Stärkeres Seil hält Beute länger fest.', per: '+0,6 s Haltezeit', per2: '+0,3 s Haltezeit', base: 100, res: { algen: 1 }, rare: 'perlmutt', max: UP_MAX },
  harpoonCd: { name: 'Federwinde', group: 'waffen', desc: 'Schnelleres Nachladen der Harpune.', per: '−0,7 s Abklingzeit', per2: '−0,2 s Abklingzeit', base: 120, res: { schrott: 1 }, rare: 'salpeter', max: UP_MAX },
};
/** Kapitänsstufe, ab der eine Ausbaustufe möglich ist (Index = Zielstufe) */
export const UP_REQ = [0, 1, 1, 1, 1, 1, 6, 8, 10, 12, 14];

export interface ShipDef { name: string; role: string; hp: number; speed: number; dmg: number; armor: number; slots: number; cost: Cost; trophies?: Record<string, number>;
  /** Meilenstein: so viele Stück insgesamt gesammelt (werden nicht verbraucht) */
  need?: { item: string; n: number };
  /** Belohnung für ein vollständiges Album-Set */
  album?: string;
  level: number; scale: number; event?: string; retired?: boolean; desc: string; masts: number }
export const SHIPS: Record<ShipKey, ShipDef> = {
  floss: { name: 'Treibholz-Floss', role: 'Startschiff', hp: 500, speed: 12, dmg: 0.6, armor: 0, slots: 1, cost: {}, level: 1, scale: 0.7, retired: true, desc: 'Damit fing alles an. Liegt jetzt als Erinnerung am Steg.', masts: 1 },
  kutter: { name: 'Kutter', role: 'Allrounder', hp: 1000, speed: 17, dmg: 1, armor: 0, slots: 3, cost: {}, level: 1, scale: 1, desc: 'Wendig, robust, aus Schrott und Liebe gebaut.', masts: 2 },
  schoner: { name: 'Schoner', role: 'Schnell und wendig', hp: 1150, speed: 19.5, dmg: 1.05, armor: 0, slots: 4, cost: { gold: 1500, schrott: 8 }, level: 3, scale: 1.06, desc: 'Schlanker Rumpf, hohe Masten. Der Jäger unter den Schiffen.', masts: 2 },
  fregatte: { name: 'Fregatte', role: 'Stark in allem', hp: 1600, speed: 16, dmg: 1.15, armor: 0.05, slots: 5, cost: { gold: 4000, schrott: 16, glimmer: 20 }, level: 5, scale: 1.15, desc: 'Drei Masten, doppelte Geschützreihe. Respekt auf allen Zonen.', masts: 3 },
  panzerbarke: { name: 'Panzerbarke', role: 'Schwer, viele Kanonen', hp: 2400, speed: 13.5, dmg: 1.25, armor: 0.15, slots: 6, cost: { gold: 8000, schrott: 30, glimmer: 40 }, level: 8, scale: 1.22, desc: 'Eine schwimmende Festung mit Stahlbug. Langsam, aber nicht zu versenken.', masts: 3 },
  sturmvogel: { name: 'Sturmvogel', role: 'Korvette · schneller Jäger', hp: 2000, speed: 21, dmg: 1.32, armor: 0.08, slots: 5, cost: { gold: 12000, kupfer: 14, perlmutt: 10, glimmer: 60 }, level: 10, scale: 1.12, desc: 'Schlank, schnell, vier Geschütze pro Seite. Holt jeden Plünderer ein – und entkommt jedem Boss.', masts: 3 },
  flutbrecher: { name: 'Flutbrecher', role: 'Linienschiff · schwimmende Festung', hp: 3600, speed: 14.5, dmg: 1.5, armor: 0.22, slots: 7, cost: { gold: 24000, kupfer: 30, salpeter: 16, glimmer: 90 }, level: 13, scale: 1.3, desc: 'Stahlrumpf, fünf Geschütze pro Seite und ein Rammsporn. Wenn der Flutbrecher kommt, drehen ganze Flotten ab.', masts: 3 },
  glimmerklipper: { name: 'Glimmerklipper', role: 'Kristallsegler · Legende', hp: 3000, speed: 23, dmg: 1.55, armor: 0.14, slots: 6, cost: { gold: 30000, perlmutt: 25, salpeter: 15, glimmer: 150 }, trophies: { bosskrone: 3 }, level: 15, scale: 1.2, desc: 'Segel, die von innen leuchten. Glimmerkristalle im Kiel geben Fahrt, wenn der Wind schläft. Nur wer drei Herrscher der fernen Gewässer bezwungen hat, darf ihn steuern.', masts: 3 },
  irrlicht: { name: 'Irrlicht', role: 'Geisterschiff', hp: 1400, speed: 21, dmg: 1.12, armor: 0.05, slots: 4, cost: {}, level: 1, scale: 1.08, event: 'Nebelnacht', desc: 'Halb durchsichtig, leuchtet nachts. Zehn Nebelmarken vom Nebelfahrer rufen es herbei.', masts: 2 },
  nebelgaleone: { name: 'Nebelgaleone', role: 'Geistergaleone · Meilenstein', hp: 4400, speed: 18, dmg: 1.7, armor: 0.18, slots: 7, cost: { gold: 18000, glimmer: 80 }, need: { item: 'nebelmarke', n: 100 }, level: 8, scale: 1.35, event: 'Nebelnacht', desc: 'Drei Masten aus Nebel und Mondlicht. Wer hundert Nebelmarken gesammelt hat, dem gehorcht sie.', masts: 3 },
  nebelkaiserin: { name: 'Nebelkaiserin', role: 'Geister-Flaggschiff · Meilenstein', hp: 6800, speed: 18.5, dmg: 2.1, armor: 0.26, slots: 8, cost: { gold: 60000, glimmer: 300 }, need: { item: 'nebelmarke', n: 1000 }, level: 14, scale: 1.7, event: 'Nebelnacht', desc: 'Vier Masten, sieben Geschütze pro Seite, ein Rumpf so lang wie ein Hafenbecken. Nur für Kapitäne mit tausend Nebelmarken.', masts: 4 },
  schillerschoner: { name: 'Schillerschoner', role: 'Regenbogensegler · Album', hp: 2600, speed: 22, dmg: 1.4, armor: 0.1, slots: 6, cost: {}, album: 'schiller', level: 6, scale: 1.1, desc: 'Segel aus schillernden Schuppen. Belohnung für das vollständige Album «Schillernde Wesen».', masts: 2 },
  kalmarjaeger: { name: 'Kalmarjäger', role: 'Walfänger · Event', hp: 3800, speed: 17.5, dmg: 1.6, armor: 0.2, slots: 7, cost: { gold: 20000, kupfer: 20 }, trophies: { kalmartinte: 5 }, level: 10, scale: 1.25, event: 'Tiefenkalmar', desc: 'Eisenbeschlagener Bug, Harpunengeschütze an Deck. Gebaut aus fünf Fässern Kalmartinte.', masts: 3 },
};
export const SHIP_ORDER: ShipKey[] = ['floss', 'kutter', 'schoner', 'fregatte', 'panzerbarke', 'sturmvogel', 'flutbrecher', 'glimmerklipper', 'schillerschoner', 'kalmarjaeger', 'irrlicht', 'nebelgaleone', 'nebelkaiserin'];

export interface SailDef { name: string; top: string; bottom: string; stripe: string; patch: string[]; cost: Cost;
  /** nur als Belohnung (Album-Set) */
  reward?: string;
  /** nur als Belohnung für einen PvP-Rang (shared/pvp.ts RANKS) */
  rank?: number }
export const SAILS: Record<string, SailDef> = {
  klassisch: { name: 'Klassisch', top: '#f4ead2', bottom: '#e3d4b2', stripe: 'rgba(42,138,135,0.75)', patch: ['#d8c39a', '#cdb7a0'], cost: {} },
  lagune: { name: 'Lagune', top: '#e8fbf6', bottom: '#9fe3d8', stripe: 'rgba(20,110,120,0.8)', patch: ['#c8f0ea', '#b0e6de'], cost: { glimmer: 12 } },
  mitternacht: { name: 'Mitternacht', top: '#2c3a66', bottom: '#151d3a', stripe: 'rgba(214,178,106,0.9)', patch: ['#33427a', '#243058'], cost: { glimmer: 18 } },
  sonnenaufgang: { name: 'Sonnenaufgang', top: '#ffd9a0', bottom: '#f08a6a', stripe: 'rgba(160,50,70,0.75)', patch: ['#ffc890', '#f4a080'], cost: { glimmer: 18 } },
  glimmergold: { name: 'Glimmergold', top: '#fff0b8', bottom: '#e6b43c', stripe: 'rgba(120,80,10,0.8)', patch: ['#ffe490', '#f0c860'], cost: { glimmer: 30 } },
  jaeger: { name: 'Trophäenjäger', top: '#3a2a22', bottom: '#1e1410', stripe: 'rgba(214,80,50,0.9)', patch: ['#4a3428', '#2e201a'], cost: {}, reward: 'Trophäen der Meere' },
  nebel: { name: 'Nebelflor', top: '#e8fffa', bottom: '#7fe8d8', stripe: 'rgba(30,120,120,0.6)', patch: ['#c8f6ee', '#a8eee2'], cost: {}, reward: 'Kronen und Säbel' },
  regenbogen: { name: 'Regenbogen', top: '#ffd6f4', bottom: '#9cd8ff', stripe: 'rgba(255,190,60,0.85)', patch: ['#c8ffd8', '#fff2a0'], cost: {}, reward: 'Schillernde Wesen' },
  perlmutt: { name: 'Perlmutt', top: '#fffaf4', bottom: '#e8dcf0', stripe: 'rgba(160,120,200,0.7)', patch: ['#f4ecff', '#ffeef6'], cost: {}, reward: 'Legenden der Tiefe' },
  seekarte: { name: 'Seekarte', top: '#f4e6c4', bottom: '#d8c090', stripe: 'rgba(60,90,120,0.8)', patch: ['#ead8a8', '#e0cc98'], cost: {}, reward: 'Relikte der Alten Welt' },
  kaperbrief: { name: 'Kaperbrief', top: '#efe4cc', bottom: '#b89a6a', stripe: 'rgba(150,40,30,0.85)', patch: ['#e2d2b0', '#c8b088'], cost: {}, rank: 1 },
  freibeuter: { name: 'Freibeuter', top: '#2a2a2e', bottom: '#121216', stripe: 'rgba(240,230,210,0.9)', patch: ['#3a3a40', '#26262c'], cost: {}, rank: 2 },
  seewolf: { name: 'Seewolf', top: '#9aa8b8', bottom: '#4a5868', stripe: 'rgba(255,154,74,0.9)', patch: ['#8a98a8', '#6a7888'], cost: {}, rank: 3 },
  blutmond: { name: 'Blutmond', top: '#7a1a18', bottom: '#2a0808', stripe: 'rgba(255,200,90,0.9)', patch: ['#8a2a22', '#5a1210'], cost: {}, rank: 4 },
  admiral: { name: 'Admiral der Tiefe', top: '#2a1a4a', bottom: '#0e0820', stripe: 'rgba(255,214,110,0.95)', patch: ['#3a2a62', '#1e1238'], cost: {}, rank: 5 },
};

export type CrewRole = 'Kanonierin' | 'Harpunier' | 'Navigatorin' | 'Zimmermann' | 'Chemikerin' | 'Ausguck' | 'Steuerfrau' | 'Smutje'
  | 'Taucherin' | 'Sprengmeister' | 'Kartografin' | 'Bootsmann' | 'Alchemistin' | 'Geisterseher' | 'Perlentaucherin' | 'Kalmarjägerin';
export type Rarity = 'gewöhnlich' | 'selten' | 'episch' | 'legendär';
export interface CrewDef { id: string; name: string; nick: string; role: CrewRole; bonus: string; cost: number; seed: number; quote: string;
  rarity?: Rarity; level?: number; glimmer?: number;
  /** wie man sie anheuern kann, wenn nicht einfach für Gold: Album-Set oder Trophäen */
  unlock?: { album?: string; item?: string; n?: number; text: string } }
export const CREW: CrewDef[] = [
  { id: 'jola', name: 'Jola Brenner', nick: 'Funke', role: 'Kanonierin', bonus: '+10 % Kanonenschaden', cost: 300, seed: 11, quote: 'Ich zähle bis drei. Die Kanonen zählen bis zwei.' },
  { id: 'ivo', name: 'Ivo Tiefgang', nick: 'Haken', role: 'Harpunier', bonus: '+25 % Harpunenschaden, +0,5 s Haltezeit', cost: 280, seed: 23, quote: 'Was ich einmal festhalte, lass ich nicht mehr los.' },
  { id: 'mara', name: 'Mara Windspiel', nick: 'Kompass', role: 'Navigatorin', bonus: '+7 % Tempo', cost: 260, seed: 37, quote: 'Der Wind lügt nie. Nur Karten tun das.' },
  { id: 'bodo', name: 'Bodo Hobel', nick: 'Spund', role: 'Zimmermann', bonus: '+8 % Rumpf, Reparatur +30 %', cost: 320, seed: 41, quote: 'Ein Leck ist nur ein Loch mit Ehrgeiz.' },
  { id: 'lina', name: 'Lina Kolben', nick: 'Dr. Kolben', role: 'Chemikerin', bonus: '+2 Kugeln pro Herstellung, Forschung −15 %', cost: 350, seed: 53, quote: 'Alles ist Chemie. Auch das Glück.' },
  { id: 'kalle', name: 'Kalle Krähennest', nick: 'Fernglas', role: 'Ausguck', bonus: '+4 m Reichweite', cost: 240, seed: 61, quote: 'Ich sehe die Wolke, bevor sie weiss, dass sie regnet.' },
  { id: 'ronja', name: 'Ronja Ruder', nick: 'Kurve', role: 'Steuerfrau', bonus: '+12 % Wendigkeit', cost: 250, seed: 73, quote: 'Halt dich fest. Nein, fester.' },
  { id: 'fenna', name: 'Fenna Pfeffer', nick: 'Smutje', role: 'Smutje', bonus: 'Heilt 1 % Rumpf pro 5 s auf See', cost: 200, seed: 89, quote: 'Mit vollem Bauch segelt sich jeder Sturm.' },
  { id: 'nele', name: 'Nele Tiefsee', nick: 'Kieme', role: 'Taucherin', rarity: 'selten', level: 4, bonus: '+15 % Rohstoffe, Durchsuchen geht doppelt so schnell', cost: 900, seed: 97, quote: 'Unten ist es still. Da hört man die Wracks erzählen.' },
  { id: 'oskar', name: 'Oskar Lunte', nick: 'Zündholz', role: 'Sprengmeister', rarity: 'selten', level: 5, bonus: 'Bomben +25 % Schaden, Mörser lädt 20 % schneller', cost: 1100, seed: 103, quote: 'Ich mach keinen Lärm. Ich mach Ergebnisse. Laute.' },
  { id: 'edda', name: 'Edda Kreide', nick: 'Zirkel', role: 'Kartografin', rarity: 'selten', level: 6, bonus: 'Orte 50 % früher wieder durchsuchbar, +25 % EP aus Rätseln und Entdeckungen', cost: 1000, seed: 109, quote: 'Jede Karte ist falsch. Meine nur weniger.' },
  { id: 'bjarne', name: 'Bjarne Bugwelle', nick: 'Bulle', role: 'Bootsmann', rarity: 'episch', level: 9, glimmer: 40, bonus: '+10 % Rumpf, −5 % Schaden, Reparatur +20 %', cost: 3200, seed: 113, quote: 'An Deck wird nicht gejammert. Gejammert wird in der Kombüse.' },
  { id: 'selma', name: 'Selma Glimmerglas', nick: 'Funkel', role: 'Alchemistin', rarity: 'episch', level: 11, glimmer: 60, bonus: '+20 % Glimmer, +1 Kugel und +1 Bombe pro Herstellung', cost: 4200, seed: 127, quote: 'Gold machen? Langweilig. Ich mache Glimmer.' },
  { id: 'wendelin', name: 'Wendelin Nebelauge', nick: 'Nebelauge', role: 'Geisterseher', rarity: 'legendär', bonus: 'Nebelfahrer kommen öfter, +1 Nebelmarke pro Geisterschiff', cost: 2500, seed: 131, quote: 'Sie sind nicht tot. Sie sind nur … unterwegs.',
    unlock: { item: 'nebelmarke', n: 50, text: '50 Nebelmarken gesammelt' } },
  { id: 'perla', name: 'Perla Schillerling', nick: 'Perle', role: 'Perlentaucherin', rarity: 'legendär', bonus: '+8 % Schaden und Tempo, schillernde Wesen doppelt so häufig', cost: 5000, seed: 137, quote: 'Alles, was glänzt, hat eine Geschichte. Meistens eine nasse.',
    unlock: { album: 'legenden', text: 'Album «Legenden der Tiefe» vollständig' } },
  { id: 'ada', name: 'Ada Kalmarbann', nick: 'Tinte', role: 'Kalmarjägerin', rarity: 'legendär', bonus: '+20 % Schaden gegen Bosse, Legenden und den Tiefenkalmar', cost: 6000, seed: 149, quote: 'Acht Arme. Ich habe zwei. Und eine Harpune.',
    unlock: { item: 'kalmartinte', n: 3, text: '3 Kalmartinte gesammelt' } },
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
  /** Erkundung: entdeckte Orte (Ort-IDs), letzte Durchsuchung je Ort (ms), Flaschenpost-Rätsel */
  found: string[];
  searched: Record<string, number>;
  riddles: Riddle[]; riddleN: number;
  /** Zähler fürs Logbuch */
  explore: { searches: number; riddles: number; treasures: number; bottles: number };
  /** Sammlung: insgesamt gesammelte Stücke (werden nie verbraucht) und abgeholte Album-Belohnungen */
  collected: Record<string, number>;
  albumClaimed: string[];
  /** Mörser: Bomben im Laderaum, erforschte Bomben, gewählte Bombe */
  bombs: Record<BombKey, number>;
  bombResearch: Record<BombKey, boolean>;
  bomb: BombKey;
  /** Event-Statistik: besiegte Weltbosse, gesehene Legenden */
  seen: string[];
  /** PvP (Mehrspieler): Ruhm (sinkt nie), Zähler und Bestwerte */
  pvp: PvpStats;
  /** wann sich der Spielstand zuletzt geändert hat (ms) – entscheidet beim Abgleich mit dem Konto */
  savedAt: number;
}
export interface PvpStats { ruhm: number; kills: number; deaths: number; best: number; bounty: number; heads: number; revenges: number; wrecks: number; chests: number }
export const newPvp = (): PvpStats => ({ ruhm: 0, kills: 0, deaths: 0, best: 0, bounty: 0, heads: 0, revenges: 0, wrecks: 0, chests: 0 });

export function newProgress(): Progress {
  return {
    v: 1, gold: 600, level: 1, xp: 0,
    res: { schwefel: 4, kalk: 2, salz: 3, schrott: 4, algen: 2, perlmutt: 0, kupfer: 0, salpeter: 0 },
    ammo: { iron: Infinity, fire: 12, acid: 0, lime: 0, frost: 0, chain: 0 },
    research: { iron: true, fire: true, acid: false, lime: false, frost: false, chain: false },
    up: { hull: 0, armor: 0, sails: 0, pumps: 0, salvage: 0, cannons: 0, reload: 0, range: 0, powder: 0, harpoonDmg: 0, harpoonHold: 0, harpoonCd: 0 },
    ships: ['floss', 'kutter'], ship: 'kutter',
    sails: ['klassisch'], sail: 'klassisch',
    crew: [], talents: [], guild: null, ownGuild: null, gq: 0,
    kills: { jelly: 0, serpent: 0, raider: 0, crab: 0, worm: 0, kraken: 0 },
    zone: 'bucht',
    trophies: {},
    stats: { goldEarned: 0, shotsFired: 0, hits: 0, sunk: 0, crafted: 0, ghosts: 0, elites: 0, bosses: 0, glimmer: 0, crits: 0 },
    achievements: [],
    quests: [], questN: 0, questsDone: 0, glimmer: 0,
    found: [], searched: {}, riddles: [], riddleN: 0,
    explore: { searches: 0, riddles: 0, treasures: 0, bottles: 0 },
    collected: {}, albumClaimed: [],
    bombs: { splitter: 3, thermit: 0, natrium: 0, phosphor: 0 },
    bombResearch: { splitter: true, thermit: false, natrium: false, phosphor: false },
    bomb: 'splitter', seen: [], pvp: newPvp(), savedAt: 0,
  };
}

export const SAVE_KEY = 'flutwerk-save-v1';
const KEY = SAVE_KEY;
/** zuletzt gespeicherter Inhalt (ohne Zeitstempel): savedAt ändert sich nur, wenn sich wirklich etwas geändert hat */
let lastBody = '';
const bodyOf = (p: Progress) => JSON.stringify({ ...p, savedAt: 0, ammo: { ...p.ammo, iron: 0 } });
export const readSave = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const writeSave = (s: string) => { try { localStorage.setItem(KEY, s); } catch { /* egal */ } };
/** Kurzinfo eines Spielstands (für die Auswahl beim Anmelden) */
export function saveSummary(raw: string | null) {
  try { const s = JSON.parse(raw ?? 'null'); return s ? { level: Number(s.level) || 1, gold: Number(s.gold) || 0, ship: String(s.ship ?? 'kutter'), savedAt: Number(s.savedAt) || 0, earned: Number(s.stats?.goldEarned) || 0 } : null; } catch { return null; }
}
export function loadProgress(): Progress {
  const p = newProgress();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      Object.assign(p, s, {
        res: { ...p.res, ...s.res }, ammo: { ...p.ammo, ...s.ammo, iron: Infinity }, research: { ...p.research, ...s.research },
        up: { ...p.up, ...s.up }, kills: { ...p.kills, ...s.kills }, stats: { ...p.stats, ...s.stats }, explore: { ...p.explore, ...s.explore },
        bombs: { ...p.bombs, ...s.bombs }, bombResearch: { ...p.bombResearch, ...s.bombResearch }, collected: { ...p.collected, ...s.collected },
        pvp: { ...p.pvp, ...s.pvp },
      });
      // ältere Spielstände: bisherige Trophäen zählen als gesammelt
      for (const [k, n] of Object.entries(p.trophies)) p.collected[k] = Math.max(p.collected[k] ?? 0, n as number);
    }
  } catch { /* kein Speicher verfügbar – neues Spiel */ }
  lastBody = bodyOf(p);
  return p;
}
export function saveProgress(p: Progress) {
  const b = bodyOf(p);
  if (b !== lastBody) { lastBody = b; p.savedAt = Date.now(); }
  try { localStorage.setItem(KEY, JSON.stringify({ ...p, ammo: { ...p.ammo, iron: 0 } })); } catch { /* egal */ }
}

// --- Kosten -------------------------------------------------------------
export function upgradeCost(k: UpKey, lvl: number): Cost {
  const d = UPGRADES[k];
  // bis Stufe 5 steil, danach flacher – dafür braucht es seltene Rohstoffe
  const g = lvl < 5 ? d.base * Math.pow(1.75, lvl) : d.base * Math.pow(1.75, 5) * Math.pow(1.3, lvl - 5);
  const c: Cost = { gold: Math.round(g / 10) * 10 };
  for (const [r, n] of Object.entries(d.res)) c[r as ResKey] = (n as number) * Math.min(lvl + 1, 6);
  if (lvl >= 5) c[d.rare] = (c[d.rare] ?? 0) + (lvl - 4) * 2;
  return c;
}
/** Wert einer Ausbaulinie: Stufen 1–5 voll, ab 6 der kleinere Zuwachs (per2) */
const upv = (n: number, a: number, b = a) => Math.min(n, 5) * a + Math.max(0, n - 5) * b;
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
export const craftBatch = (p: Progress, k: AmmoKey) => AMMO_DEFS[k].batch + (p.crew.includes('lina') ? 2 : 0) + (p.talents.includes('c1') ? 1 : 0) + (p.crew.includes('selma') ? 1 : 0);
export const bombBatch = (p: Progress, k: BombKey) => BOMB_DEFS[k].batch + (p.crew.includes('selma') ? 1 : 0);
export function bombResearchCost(p: Progress, k: BombKey): Cost {
  const r = BOMB_DEFS[k].research;
  const mul = (p.crew.includes('lina') ? 0.85 : 1) * (p.talents.includes('c2') ? 0.9 : 1);
  return { gold: Math.round((r.gold ?? 0) * mul), glimmer: Math.round((r.glimmer ?? 0) * mul) };
}
/** Sammel-Zähler erhöhen (Trophäen, Relikte, schillernde Stücke) */
export function collect(p: Progress, item: string, n = 1) { p.collected[item] = (p.collected[item] ?? 0) + n; }
export const crewSlots = (p: Progress) => SHIPS[p.ship].slots;
export const talentPoints = (p: Progress) => Math.max(0, p.level - 1) - p.talents.length;

// --- Abgeleitete Kampfwerte ------------------------------------------------
export interface Stats {
  maxHp: number; armor: number; speed: number; turn: number;
  reload: number; range: number; dmgMul: number;
  harpoonMul: number; harpoonHold: number; harpoonCd: number;
  repairMul: number; goldMul: number; xpMul: number; resMul: number; glimmerMul: number;
  burnTime: number; enemySpread: number; seaRegen: number; scale: number; crit: number;
  bombMul: number; bossMul: number; searchMul: number; shinyMul: number;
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
    maxHp: Math.round(ship.hp * lvl * (1 + 0.12 * p.up.hull) * (crew('bodo') ? 1.08 : 1) * (crew('bjarne') ? 1.1 : 1)),
    armor: Math.min(0.6, ship.armor + upv(p.up.armor, 0.06, 0.03) + (crew('bjarne') ? 0.05 : 0)),
    speed: ship.speed * (1 + upv(p.up.sails, 0.05, 0.03)) * (crew('mara') ? 1.07 : 1) * (tal('n1') ? 1.04 : 1) * (crew('perla') ? 1.08 : 1),
    turn: (crew('ronja') ? 1.12 : 1) * (tal('n2') ? 1.1 : 1),
    reload: 3.0 * Math.pow(0.92, Math.min(p.up.reload, 5)) * Math.pow(0.96, Math.max(0, p.up.reload - 5)) * (tal('k2') ? 0.95 : 1),
    range: 40 + upv(p.up.range, 3, 2) + (crew('kalle') ? 4 : 0),
    dmgMul: lvl * ship.dmg * (1 + 0.1 * p.up.cannons) * (crew('jola') ? 1.1 : 1) * (tal('k1') ? 1.05 : 1) * (g === 'rk' ? 1.05 : 1) * (crew('perla') ? 1.08 : 1),
    harpoonMul: lvl * (1 + 0.2 * p.up.harpoonDmg) * (crew('ivo') ? 1.25 : 1) * (tal('h1') ? 1.15 : 1),
    harpoonHold: 3 + upv(p.up.harpoonHold, 0.6, 0.3) + (crew('ivo') ? 0.5 : 0) + (tal('h2') ? 0.5 : 0),
    harpoonCd: Math.max(1.5, 6 - upv(p.up.harpoonCd, 0.7, 0.2) - (tal('h3') ? 0.5 : 0)),
    repairMul: (crew('bodo') ? 1.3 : 1) * (crew('bjarne') ? 1.2 : 1),
    goldMul: (g === 'lfk' ? 1.05 : 1) * (own ? 1.03 : 1) * (1 + 0.06 * p.up.salvage),
    xpMul: g === 'sgs' ? 1.08 : 1,
    resMul: (g === 'abg' ? 1.1 : 1) * (1 + 0.06 * p.up.salvage) * (crew('nele') ? 1.15 : 1),
    glimmerMul: (tal('c3') ? 1.1 : 1) * (crew('selma') ? 1.2 : 1),
    burnTime: 6 + (tal('k3') ? 2 : 0),
    enemySpread: tal('n3') ? 1.12 : 1,
    seaRegen: (crew('fenna') ? 0.002 : 0) + 0.0005 * p.up.pumps,
    scale: ship.scale,
    crit: 0.1 + 0.02 * p.up.powder,
    bombMul: lvl * (1 + 0.05 * p.up.cannons) * (crew('oskar') ? 1.25 : 1),
    bossMul: crew('ada') ? 1.2 : 1,
    searchMul: crew('nele') ? 0.5 : 1,
    shinyMul: crew('perla') ? 2 : 1,
    beast: Object.fromEntries((['jelly', 'serpent', 'raider', 'crab', 'worm', 'kraken'] as EnemyKind[]).map((k) => [k, bestiaryTier(p.kills[k] ?? 0) >= 3 ? 1.05 : 1])) as Record<EnemyKind, number>,
  };
}

export const xpNext = (level: number) => Math.round(100 * Math.pow(level, 1.5));
