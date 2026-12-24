// Logbuch der Flutwerk: Kapitän, Laderaum, Werft, Waffenkammer, Labor, Crew, Gilde, Bestiarium, Seekarte.
import { big } from '../shared/num';
import './menu.css';
import {
  Progress, RES, ResKey, AMMO_DEFS, AMMO_ORDER, AmmoKey, UPGRADES, UpKey, SHIPS, SHIP_ORDER, ShipKey, SAILS, CREW, TALENTS, TALENT_TREES, ROW_NEED, tr, talentSpent, talentOpen, respecCost, GUILDS, Sym,
  Cost, upgradeCost, UP_REQ, ShipDef, researchCost, have, pay, craftBatch, crewSlots, talentPoints, computeStats, xpNext, bestiaryTier, saveProgress, Stats,
  BOMB_DEFS, BOMB_ORDER, BombKey, bombBatch, bombResearchCost, MORTAR_LEVEL, CrewDef, Rarity,
} from '../game/progress';
import { ITEMS, SETS, MEDAL, ItemGroup, itemsOf, count, setDone, setClaimed, tierClaimed, tierReward, claimable, albumProgress } from '../game/album';
import { iconBomb, iconEvent, bannerArt2, iconRank } from './art2';
import { RANKS, rankOf, WANTED_AT, GANK_GAP } from '../shared/pvp';
import { activeEvents, upcomingEvents, fmtLeft, EVENTS, EventMods } from '../shared/events';
import { LEGENDS } from '../shared/collect';
import { ZONES as WORLD_ZONES } from '../world/zones';
import { iconGold, iconGlimmer, iconRes, iconAmmo, iconTrophy, iconUp, portrait, crest, shipProfile, monster, worldChart, ZoneInfo, bannerArt, medal, RAR_COL } from './art';
import { ShipPreview } from './preview';
import { ACHIEVEMENTS } from '../game/achievements';
import { Quest, QuestKind, QuestReward, makeQuest, questDone } from '../game/quests';
import { zone } from '../world/zones';

// Was ein Ausbau an den Werten ändert: Anzeige «jetzt → danach»
const UP_SHOW: Record<UpKey, (s: Stats) => string> = {
  hull: (s) => fmt(s.maxHp), armor: (s) => s.armor >= 0.6 ? `60 % · ${fmt(s.maxHp)} Rumpf` : `${Math.round(s.armor * 100)} %`, sails: (s) => `${s.speed.toFixed(1)} kn`,
  cannons: (s) => fmt(34 * 3 * s.dmgMul), reload: (s) => `${s.reload.toFixed(2)} s`, range: (s) => `${s.range.toFixed(1)} m`,
  harpoonDmg: (s) => fmt(120 * s.harpoonMul), harpoonHold: (s) => `${s.harpoonHold.toFixed(1)} s`, harpoonCd: (s) => `${s.harpoonCd.toFixed(1)} s`,
  pumps: (s) => `${(s.seaRegen * 100).toFixed(2)} %/s`, salvage: (s) => `+${Math.round((s.resMul - 1) * 100)} %`, powder: (s) => `${Math.round(s.crit * 100)} %`,
  magnet: (s) => `${Math.round(s.magnet)} m`,
  shield: (s) => s.shield ? fmt(s.shield) : 'keiner', tesla: (s) => s.zap ? `${fmt(s.zap)} × ${s.zapN}` : 'keine', critDmg: (s) => `×${s.critMul.toFixed(2)}`,
};
const UP_LABEL: Record<UpKey, string> = { hull: 'Rumpf', armor: 'Panzerung', sails: 'Tempo', cannons: 'Breitseite', reload: 'Nachladen', range: 'Reichweite', harpoonDmg: 'Harpune', harpoonHold: 'Haltezeit', harpoonCd: 'Abklingzeit', pumps: 'Selbstreparatur', salvage: 'Mehr Beute', powder: 'Volltreffer', magnet: 'Anziehung', shield: 'Schildpunkte', tesla: 'Schaden × Ziele', critDmg: 'Wucht der Volltreffer' };

export interface MenuDeps {
  prog: Progress;
  glimmer: { get(): number; set(n: number): void };
  inHarbor(): boolean;
  goHarbor(): void;
  applied(): void;
  sound(name: string): void;
  toast(t: string): void;
  onOpenChange(open: boolean): void;
  quest(k: QuestKind, n: number): void;
  /** in ein anderes Seegebiet reisen */
  travel(id: string): void;
  /** aktuelles Seegebiet */
  zoneId: string;
  grant(r: QuestReward): void;
  /** Tiefenkalmar: Feld im aktuellen Seegebiet und Kurs dorthin */
  krakenCell?(): string | null;
  goKraken?(): void;
  /** PvP: verbunden? Raum und Rangliste dieser Fahrt */
  /** Bestenliste aller Konten auf dem Server (null: kein Server) */
  topList?(): Promise<{ name: string; level: number; ruhm: number; ship: string; kills: number; me: boolean }[] | null>;
  pvpBoard?(): { online: boolean; room: number; rows: { name: string; level: number; rank: number; kills: number; deaths: number; streak: number; head: number; mine: boolean }[] };
}

export type Tab = 'kapitaen' | 'auftraege' | 'laderaum' | 'werft' | 'waffen' | 'labor' | 'crew' | 'gilde' | 'bestiarium' | 'karte' | 'sammlung' | 'events' | 'ruhm';
const TABS: { id: Tab; name: string; icon: string; grp: string }[] = [
  { id: 'kapitaen', grp: 'Kommando', name: 'Kapitän', icon: '<path d="M4 15 Q12 6 20 15 Z" /><path d="M3 15 H21" /><circle cx="12" cy="11" r="1.6" />' },
  { id: 'crew', grp: 'Kommando', name: 'Crew', icon: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M2 20 Q8 13 14 20 M10 20 Q16 13 22 20"/>' },
  { id: 'auftraege', grp: 'Kommando', name: 'Aufträge', icon: '<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M8 9 H16 M8 13 H16 M8 17 H12"/><circle cx="12" cy="4" r="1.6"/>' },
  { id: 'werft', grp: 'Schiff', name: 'Werft', icon: '<path d="M3 15 H21 L18 20 H6 Z"/><path d="M12 15 V3 M12 4 Q18 8 12 13"/>' },
  { id: 'waffen', grp: 'Schiff', name: 'Waffenkammer', icon: '<rect x="4" y="10" width="13" height="5" rx="2.5"/><circle cx="8" cy="18" r="2.2"/><path d="M17 12.5 H21"/>' },
  { id: 'labor', grp: 'Schiff', name: 'Labor', icon: '<path d="M9 3 H15 M10 3 V9 L5 19 Q5 21 7 21 H17 Q19 21 19 19 L14 9 V3"/><path d="M7.5 15 H16.5"/>' },
  { id: 'laderaum', grp: 'Schiff', name: 'Laderaum', icon: '<rect x="4" y="8" width="16" height="12" rx="1.5"/><path d="M4 12 H20 M10 8 V12 M14 8 V12"/>' },
  { id: 'karte', grp: 'See', name: 'Seekarte', icon: '<path d="M3 6 L9 4 L15 6 L21 4 V18 L15 20 L9 18 L3 20 Z"/><path d="M9 4 V18 M15 6 V20"/>' },
  { id: 'events', grp: 'See', name: 'Events', icon: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10 H21 M8 3 V7 M16 3 V7"/><path d="M12 13 l1.2 2.4 2.6 .4 -1.9 1.8 .5 2.6 -2.4 -1.3 -2.4 1.3 .5 -2.6 -1.9 -1.8 2.6 -.4 Z"/>' },
  { id: 'sammlung', grp: 'Sammlung', name: 'Album', icon: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 3 V21"/><path d="M14 8 l1 2 2 .3 -1.5 1.4 .4 2 -1.9 -1 -1.9 1 .4 -2 -1.5 -1.4 2 -.3 Z"/>' },
  { id: 'bestiarium', grp: 'Sammlung', name: 'Bestiarium', icon: '<path d="M4 5 Q8 3 12 5 Q16 3 20 5 V19 Q16 17 12 19 Q8 17 4 19 Z"/><path d="M12 5 V19"/>' },
  { id: 'gilde', grp: 'Gemeinschaft', name: 'Gilde', icon: '<path d="M5 4 H19 V11 Q19 18 12 21 Q5 18 5 11 Z"/><path d="M9 11 L12 8 L15 11 L12 14 Z"/>' },
  { id: 'ruhm', grp: 'Gemeinschaft', name: 'Ruhm', icon: '<path d="M4 4 L18 18 M15 21 L21 15 M20 4 L6 18 M3 15 L9 21"/>' },
];
const RAR_ORDER: Rarity[] = ['gewöhnlich', 'selten', 'episch', 'legendär'];
const RAR_CLS: Record<Rarity, string> = { 'gewöhnlich': 'common', selten: 'rare', episch: 'epic', 'legendär': 'leg' };
const GHOSTS = new Set<ShipKey>(['irrlicht', 'nebelgaleone', 'nebelkaiserin']);
const MOD_TEXT: [keyof EventMods, (v: number | boolean) => string | null][] = [
  ['glimmer', (v) => v !== 1 ? `Glimmer ×${v}` : null], ['shiny', (v) => v !== 1 ? `Schillernde ×${v}` : null], ['legend', (v) => v !== 1 ? `Legenden ×${v}` : null],
  ['marks', (v) => v !== 1 ? `Nebelmarken ×${v}` : null], ['xp', (v) => v !== 1 ? `EP ×${v}` : null], ['gold', (v) => v !== 1 ? `Gold ×${v}` : null],
  ['eliteAdd', (v) => v ? `+${Math.round((v as number) * 100)} % Elite` : null], ['ghosts', (v) => v ? 'Nebelfahrer auch am Tag' : null], ['storm', (v) => v ? 'Sturm' : null],
  ['kraken', (v) => v ? 'Weltboss' : null], ['raiderLoot', (v) => v !== 1 ? `Plünderer-Beute ×${v}` : null],
  ['galleon', (v) => v ? 'Goldgaleone' : null], ['pvp', (v) => v !== 1 ? `Kopfgeld und Ruhm ×${v}` : null],
];

const RES_ORDER: ResKey[] = ['schwefel', 'kalk', 'salz', 'schrott', 'algen', 'perlmutt', 'kupfer', 'salpeter', 'silber', 'kryolith', 'mangan', 'neodym', 'titan', 'iridium'];
// Chemie hinter jedem Gegenstand (Formel und ein Satz dazu)
const CHEM: Record<string, [string, string]> = {
  schwefel: ['S₈', 'Gelbe Kristalle aus ringförmigen Molekülen mit acht Schwefelatomen. Schmilzt bei 115 °C.'],
  kalk: ['CaCO₃ → CaO + CO₂', 'Kalkstein wird gebrannt: Bei rund 900 °C entweicht Kohlendioxid, zurück bleibt Branntkalk.'],
  salz: ['NaCl', 'Ein Ionengitter aus Na⁺ und Cl⁻ – deshalb die würfelförmigen Kristalle.'],
  schrott: ['Fe, Fe₂O₃·nH₂O', 'Eisen rostet, wenn Sauerstoff und Wasser zusammenkommen – Salzwasser beschleunigt das als Elektrolyt.'],
  algen: ['(C₆H₇NaO₆)ₙ', 'Natriumalginat aus Braunalgen: ein Polysaccharid, das mit Wasser zäh und klebrig wird.'],
  perlmutt: ['CaCO₃ (Aragonit) + Conchiolin', 'Hauchdünne Kalkplättchen, verklebt mit Eiweiss – wie Ziegel mit Mörtel. Darum ist Perlmutt 3000-mal bruchfester als reiner Kalk.'],
  kupfer: ['2 Cu + O₂ + CO₂ + H₂O → Cu₂(OH)₂CO₃', 'Kupfer rostet nicht, es bildet Patina: eine grüne Schutzschicht aus basischem Kupfercarbonat, die das Metall darunter schützt.'],
  salpeter: ['KNO₃', 'Kaliumnitrat liefert den Sauerstoff im Schwarzpulver: 75 % Salpeter, 15 % Holzkohle, 10 % Schwefel – es brennt sogar ohne Luft.'],
  kryolith: ['Na₃AlF₆', 'Hall-Héroult-Verfahren: Geschmolzener Kryolith löst Aluminiumoxid schon bei rund 960 °C statt über 2000 °C – erst dadurch wird Aluminium-Elektrolyse bezahlbar.'],
  mangan: ['MnO₂ · Fe-Mn-Oxide', 'Manganknollen wachsen auf dem Tiefseeboden nur wenige Millimeter pro Million Jahre. Mit 12 % Mangan wird Stahl zum Hartmanganstahl: Er härtet sich bei Schlägen selbst.'],
  neodym: ['Nd₂Fe₁₄B', 'Neodym-Eisen-Bor: Das tetragonale Kristallgitter richtet die magnetischen Momente fest aus – die stärksten Dauermagnete der Welt, Herz von Elektromotoren.'],
  silber: ['4 Ag + 2 H₂S + O₂ → 2 Ag₂S + 2 H₂O', 'Der beste elektrische Leiter aller Metalle. Es läuft schwarz an, weil es mit Schwefelwasserstoff aus der Luft Silbersulfid bildet.'],
  titan: ['TiCl₄ + 2 Mg → Ti + 2 MgCl₂', 'Kroll-Verfahren: Magnesium entreisst dem Titan das Chlor. Fest wie Stahl, aber fast halb so schwer – eine hauchdünne TiO₂-Haut schützt es vor Salzwasser.'],
  iridium: ['Ir', 'Dichte 22,6 g/cm³, korrosionsfester als Gold. Auf der Erde extrem selten, in Meteoriten häufiger: Eine iridiumreiche Tonschicht verriet den Einschlag vor 66 Millionen Jahren.'],
  zitterorgan: ['Na⁺ / K⁺', 'Tausende Zellen, jede liefert rund 0,15 Volt. Hintereinandergeschaltet addieren sich die Spannungen – wie Batterien in einer Taschenlampe.'],
  drachenschuppe: ['C₆H₆O₂ + H₂O₂ → C₆H₄O₂ + 2 H₂O', 'Hydrochinon und Wasserstoffperoxid: getrennt gelagert harmlos, mit Enzymen gemischt kochend heiss. So schiesst der Bombardierkäfer – und der Glutdrache.'],
  'ammo-iron': ['Fe', 'Dichte 7,9 g/cm³ – schwer und billig.'],
  'ammo-fire': ['S + O₂ → SO₂', 'Exotherm: Die Verbrennung setzt Wärme frei.'],
  'ammo-acid': ['H₂SO₄', 'Schwefelsäure, über SO₂ → SO₃ aus Schwefel gewonnen.'],
  'ammo-lime': ['CaO + H₂O → Ca(OH)₂', 'Löschen von Branntkalk – das Wasser kann dabei kochen.'],
  'ammo-frost': ['NH₄NO₃ (aq)', 'Endotherm: Beim Lösen sinkt die Temperatur deutlich.'],
  aalzahn: ['Ca₅(PO₄)₃(OH)', 'Hydroxylapatit – derselbe Stoff wie in deinen Zähnen.'],
  quallenkern: ['Luciferin + O₂ → Licht', 'Biolumineszenz: Das Enzym Luciferase gibt die Energie als Licht ab.'],
  plundererflagge: ['Fe₂O₃', 'Rostrotes Pigment – Hämatit, eines der ältesten Farbmittel der Welt.'],
  rostzahnsaebel: ['4 Fe + 3 O₂ + n H₂O → 2 Fe₂O₃·nH₂O', 'Rost: Eisen oxidiert in feuchter, salziger Luft – die Klinge ist mehr Rost als Stahl.'],
  krebsschere: ['CaCO₃ + Chitin', 'Kalkpanzer mit Chitin verstärkt – Säure löst ihn: CaCO₃ + 2 H⁺ → Ca²⁺ + H₂O + CO₂.'],
  saeuredruese: ['H₂SO₄ (verd.)', 'Der Wurm frisst Schwefelbakterien – die oxidieren H₂S zu Schwefelsäure, die er in der Drüse sammelt.'],
  bosskrone: ['Au + Cu', 'Rotgold: Kupfer macht Gold härter und färbt es rötlich – ideal für eine Krone, die Kämpfe übersteht.'],
  nebelmarke: ['P₂H₄ + PH₃', 'Selbstentzündliche Phosphorwasserstoffe – die Chemie hinter Irrlichtern.'],
  glimmer: ['?', 'Niemand weiss genau, woraus Glimmer bestehen. Prof. Q arbeitet daran.'],
  gold: ['Au', 'Edel: reagiert kaum mit Sauerstoff, deshalb glänzt es auch nach Jahren im Meer.'],
};
const RARITY: Record<string, [string, string]> = { gold: ['gold', 'Währung'], common: ['common', 'Gewöhnlich'], uncommon: ['uncommon', 'Ungewöhnlich'], rare: ['rare', 'Selten'], epic: ['epic', 'Episch'], legend: ['legend', 'Legendär'] };
const BEASTS = [
  { kind: 'jelly', name: 'Leuchtqualle', level: 1, zone: 'Startbucht, Leuchtalgen-Meer',
    t1: 'Treibt an der Oberfläche und hält Abstand. Spuckt Nesselkugeln, die man durch Wenden ausweichen kann.',
    t2: 'Schwach gegen Kalkkugeln und Harpunen – der Schirm platzt leicht.',
    t3: 'Leuchtet durch Biolumineszenz: Das Enzym Luciferase oxidiert Luciferin, die Energie wird als Licht frei statt als Wärme.' },
  { kind: 'serpent', name: 'Schlammaal', level: 2, zone: 'Brackwasser-Delta',
    t1: 'Zieht mit Buckeln durchs Wasser, jagt Schiffe und schiesst auf kurze Distanz plötzlich vor.',
    t2: 'Harpune hält ihn fest und unterbricht den Sprint. Kalk wirkt fast doppelt.',
    t3: 'Seine Schuppen sind aus Calciumcarbonat (CaCO₃) – gebrannt ergeben sie Kalk für das Labor.' },
  { kind: 'raider', name: 'Plünderer', level: 3, zone: 'Ruinen, offene See',
    t1: 'Schrottschiffe mit rostroten Segeln. Umkreisen ihr Ziel und zeigen ihm die Breitseite.',
    t2: 'Säurekugeln machen ihre Panzerbleche mürbe. Wer eng wendet, weicht ihren Salven aus.',
    t3: 'Ihre Segel sind mit Eisenoxid (Rost, Fe₂O₃) gefärbt – billig, wetterfest und weithin sichtbar.' },
  { kind: 'crab', name: 'Rostkrebs', level: 4, zone: 'Rostsee, Schwefelgraben',
    t1: 'Läuft schnell auf dich zu, hebt die Scheren kurz an – dann kneift er zu. Wer im richtigen Moment abdreht, entkommt.',
    t2: 'Eisenkugeln prallen am Panzer ab. Säure frisst sich hindurch: über anderthalbfacher Schaden.',
    t3: 'Der Panzer ist Calciumcarbonat mit eingelagertem Eisenoxid. Säure löst Kalk unter Aufschäumen: CaCO₃ + 2 H⁺ → Ca²⁺ + H₂O + CO₂↑.' },
  { kind: 'worm', name: 'Säurewurm', level: 6, zone: 'Schwefelgraben',
    t1: 'Hält Abstand und spuckt ätzende Säure. Kommst du zu nah, beisst er zu. Fahr auf ihn zu, statt ihn zu umkreisen.',
    t2: 'Kalkkugeln neutralisieren seine Säure – und treffen ihn schwer. Frost bremst ihn aus.',
    t3: 'Neutralisation: Ca(OH)₂ + H₂SO₄ → CaSO₄ + 2 H₂O. Aus Säure und Lauge entstehen Gips und Wasser – darum hilft Kalk.' },
  { kind: 'ray', name: 'Sturmrochen', level: 13, zone: 'Nebelmeer, Mahlstrom, Sternenmeer',
    t1: 'Kreist schnell um dich und ruft Blitze auf deinen Kurs. Blaue Kreise zeigen, wo es einschlägt – wer Tempo oder Richtung ändert, entkommt.',
    t2: 'Er leitet Strom ab: Die Blitzspule kitzelt ihn nur. Kanonen und Harpune wirken normal, er hat wenig Rumpf.',
    t3: 'Zitterrochen gibt es wirklich. Ihre Elektrozyten sind wie kleine Batterien gestapelt: je rund 0,15 Volt aus Na⁺- und K⁺-Gefälle, zusammen bis über 200 Volt.' },
  { kind: 'drake', name: 'Glutdrache', level: 14, zone: 'Schwefelgraben, Glutsee, Sternenmeer',
    t1: 'Bäumt sich auf, dann speit er einen Feuerkegel nach vorn. Raus aus dem Kegel, am besten hinter ihn – dort trifft er dich nicht.',
    t2: 'Feuer macht ihm nichts aus. Frostkugeln wirken fast doppelt.',
    t3: 'Vorbild ist der Bombardierkäfer: Hydrochinon und Wasserstoffperoxid reagieren in einer Kammer mit Enzymen – das Gemisch schiesst mit rund 100 °C heraus.' },
];
const ZONES: (ZoneInfo & { pvp: string; foes: string; chem: string })[] = [
  { id: 'anker', name: 'Ankerstadt', x: 170, y: 250, r: 55, color: '#3fb7b0', danger: 'Sicher', level: 1, open: true, pvp: 'Kein PvP', foes: 'Händler, Werft, Labor', chem: '–' },
  { id: 'delta', name: 'Startbucht', x: 320, y: 200, r: 75, color: '#62b07a', danger: 'Niedrig', level: 1, open: true, pvp: 'Offen (Neulingsschutz bis Stufe 3)', foes: 'Leuchtquallen, Schlammaale, Plünderer', chem: 'Brackwasser: Salz trifft Süss' },
  { id: 'leucht', name: 'Leuchtalgen-Meer', x: 470, y: 120, r: 70, color: '#4a7aff', danger: 'Mittel', level: 4, open: false, pvp: 'Offen', foes: 'Quallenschwärme, Plünderer · Boss: Admiralin Nesselfang', chem: 'Biolumineszenz' },
  { id: 'rost', name: 'Rostsee', x: 560, y: 290, r: 70, color: '#c2562f', danger: 'Mittel bis hoch', level: 6, open: false, pvp: 'Offen', foes: 'Rostkrebse, Plünderer-Flotten · Boss: Der Schrottkönig', chem: 'Eisenoxid, Korrosion' },
  { id: 'schwefel', name: 'Schwefelgraben', x: 420, y: 390, r: 60, color: '#e0b02a', danger: 'Hoch · gesetzlos', level: 10, open: false, pvp: 'Offen, kein Schutz', foes: 'Säurewürmer, Rostkrebse, schwere Plünderer · Boss: Die Schwefelhexe', chem: 'Säure, pH-Wert' },
  { id: 'nebel', name: 'Nebelmeer', x: 262, y: 408, r: 58, color: '#7a9aa8', danger: 'Hoch · keine Sicht', level: 13, open: false, pvp: 'Offen, kein Schutz', foes: 'Sturmrochen, Geisterflotten, Quallen · Boss: Die Graue Kapitänin', chem: 'Nebel, Silber, Elektrozyten' },
  { id: 'eis', name: 'Eismeer', x: 590, y: 420, r: 62, color: '#9ad8f0', danger: 'Sehr hoch', level: 16, open: false, pvp: 'Offen, kein Schutz', foes: 'Frostquallen, Packeiskrebse, Eispiraten · Boss: Der Eiskaiser', chem: 'Gefrierpunkt, Kryolith' },
  { id: 'abgrund', name: 'Der Abgrund', x: 700, y: 250, r: 60, color: '#6a3aaa', danger: 'Extrem', level: 24, open: false, pvp: 'Offen, kein Schutz', foes: 'Tiefseewürmer, Abgrundquallen, Korsaren · Boss: Die Tiefenmutter', chem: 'Druck, Chemosynthese, Mangan' },
  { id: 'mahlstrom', name: 'Der Mahlstrom', x: 670, y: 95, r: 64, color: '#8a9aaa', danger: 'Tödlich · ewiger Sturm', level: 32, open: false, pvp: 'Offen, kein Schutz', foes: 'Kaperflotten, Strudelkrebse · Boss: Admiral Mahlstrom', chem: 'Blitze, Ozon, Neodym-Magnete' },
  { id: 'glut', name: 'Die Glutsee', x: 868, y: 168, r: 66, color: '#e0501e', danger: 'Tödlich · Feuer', level: 40, open: false, pvp: 'Offen, kein Schutz', foes: 'Glutdrachen, Schlackenkrebse, Glutbrecher · Boss: Der Schlackenfürst', chem: 'Magma, Schwarze Raucher, Titan' },
  { id: 'sternen', name: 'Das Sternenmeer', x: 878, y: 372, r: 68, color: '#6a4aff', danger: 'Jenseits aller Karten', level: 50, open: false, pvp: 'Offen, kein Schutz', foes: 'Glutdrachen, Sturmrochen, Sternenflotten · Boss: Der Sternenfresser', chem: 'Meteoriten, Iridium' },
];
const MEMBERS = [['Kapitänin Rhea', 'Admiralin', 1], ['Torge Salzbart', 'Offizier', 1], ['Mila Funkenflug', 'Offizierin', 0], ['Jasper Dunst', 'Matrose', 1], ['Ylva Tang', 'Matrosin', 0], ['Okko Wellenreiter', 'Matrose', 1], ['Nele Kompass', 'Rekrutin', 0]] as const;
const CHAT = [['Torge Salzbart', 'Konvoi um 20 Uhr ab Ankerstadt – wer kommt mit?'], ['Mila Funkenflug', 'Hab 3 Säurekugeln übrig, falls wer gegen Plünderer will.'], ['Kapitänin Rhea', 'Willkommen an Bord! Der Gildenauftrag läuft diese Woche.'], ['Jasper Dunst', 'Im Delta treiben grad zwei Blauglimmer, schnell sein!']] as const;
const SYMS: Sym[] = ['anchor', 'wave', 'flame', 'star', 'gear', 'harpoons', 'kraken', 'compass'];
const COLORS = ['#1f8a87', '#2a3a66', '#7a2a1a', '#2a1e1c', '#6b4a2e', '#3a5a2a', '#5a2a6a', '#a8742a'];
const COLORS2 = ['#e8fbf6', '#e8c878', '#d9573c', '#f2c230', '#9fe4ff', '#ffffff'];

const fmt = (n: number) => big(n);
// kleine Symbole für die Rekorde
const RI = {
  kills: '<svg viewBox="0 0 24 24"><path d="M4 20 L14 10 M10 6 L18 14 M14 4 L20 10 L17 13 L11 7 Z" stroke="#e8c878" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  aim: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" stroke="#7fe8d8" stroke-width="2" fill="none"/><circle cx="12" cy="12" r="3" fill="#7fe8d8"/><path d="M12 1 V5 M12 19 V23 M1 12 H5 M19 12 H23" stroke="#7fe8d8" stroke-width="2"/></svg>',
  sunk: '<svg viewBox="0 0 24 24"><path d="M4 9 H20 L17 15 H7 Z" fill="#8a6a3e"/><path d="M12 9 V2 M12 3 Q17 5 12 8" stroke="#d6b26a" stroke-width="1.6" fill="none"/><path d="M2 17 Q6 15 10 17 T18 17 T24 17 M2 21 Q6 19 10 21 T18 21 T24 21" stroke="#6fb8ff" stroke-width="1.6" fill="none"/></svg>',
};

/** Länge des längsten Worts: die Handy-Tafel wählt danach die Schriftgrösse, damit kein Name mitten im Wort umbricht */
const longest = (t: string) => `style="--n:${Math.max(...t.split(/[\s-]+/).map((w) => w.length))}"`;
interface HoldItem { k: string; name: string; n: string; icon: string; desc: string; from: string; use: string; dim?: boolean; rar: string }

export class Menu {
  private root: HTMLElement;
  private body: HTMLElement;
  private tab: Tab = 'kapitaen';
  private sel: string | null = null;
  private guildDraft = { name: '', tag: '', color: COLORS[0], color2: COLORS2[0], symbol: 'anchor' as Sym };
  private preview = new ShipPreview();
  /** Einstellungen (von aussen gesetzt, sobald Ton und Grafik bereit sind) */
  settings: { get(): { music: boolean; sound: boolean; quality: 'hoch' | 'mittel' }; set(k: 'music' | 'sound' | 'quality'): void; reset(): void } | null = null;
  private resetArmed = false;
  private shown = { gold: -1, glimmer: -1 };
  private fx: HTMLElement;
  /** Handy und schmale Fenster: Schiff, Gegenstand oder Sammelstück kommt als Tafel von unten, sobald man es antippt */
  private small = matchMedia('(max-width: 900px), (max-height: 500px)');
  private sheet: HTMLElement;
  private sheetOn = false;
  private sheetTimer = 0;
  isOpen = false;

  constructor(private d: MenuDeps) {
    this.root = document.createElement('div');
    this.root.className = 'menu';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Logbuch');
    this.root.innerHTML = `
      <div class="m-backdrop" data-act="close"></div>
      <div class="m-frame">
        <header class="m-head">
          <div class="m-title"><span class="m-crest" id="mCrest"></span><div><h2>Logbuch der Flutwerk</h2><p id="mWhere"></p></div></div>
          <div class="m-purse" id="mPurse"></div>
          <button class="m-close m-gear" data-act="settings" aria-label="Einstellungen" title="Einstellungen"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5 V5 M12 19 V21.5 M2.5 12 H5 M19 12 H21.5 M5.3 5.3 L7 7 M17 17 L18.7 18.7 M5.3 18.7 L7 17 M17 7 L18.7 5.3"/></svg></button>
          <div class="m-set" id="mSet" hidden></div>
          <button class="m-close" data-act="close" aria-label="Logbuch schliessen" title="Schliessen (Esc)"><svg viewBox="0 0 24 24"><path d="M6 6 L18 18 M18 6 L6 18"/></svg></button>
        </header>
        <nav class="m-tabs" id="mTabs">${TABS.map((t, i) => `${i === 0 || TABS[i - 1].grp !== t.grp ? `<span class="m-grp">${t.grp}</span>` : ''}<button class="m-tab" data-act="tab" data-k="${t.id}"><svg viewBox="0 0 24 24">${t.icon}</svg><span>${t.name}</span><i class="m-badge" hidden></i></button>`).join('')}
          <div class="m-me" id="mMe"></div></nav>
        <main class="m-body" id="mBody"></main>
        <i class="m-orn tl"></i><i class="m-orn tr"></i><i class="m-orn bl"></i><i class="m-orn br"></i>
        <div class="m-sheet-w" id="mSheet" hidden></div>
        <div class="m-fx" id="mFx"></div>
      </div>`;
    document.getElementById('app')!.appendChild(this.root);
    this.body = this.root.querySelector('#mBody') as HTMLElement;
    this.fx = this.root.querySelector('#mFx') as HTMLElement;
    this.sheet = this.root.querySelector('#mSheet') as HTMLElement;
    this.small.addEventListener('change', () => { if (this.isOpen) this.render(); });
    this.root.addEventListener('click', (e) => this.onClick(e));
    this.root.addEventListener('input', (e) => this.onInput(e));
  }

  toggle(tab?: Tab) { if (this.isOpen && (!tab || tab === this.tab)) this.close(); else this.open(tab); }
  open(tab?: Tab) {
    if (tab) this.tab = tab;
    const was = this.isOpen;
    this.isOpen = true;
    this.root.hidden = false;
    this.render();
    if (!was) this.d.sound('open');
    this.d.onOpenChange(true);
    requestAnimationFrame(() => this.root.classList.add('in'));
  }
  close() {
    if (this.isOpen) this.d.sound('close');
    this.isOpen = false;
    this.showSheet(false);
    this.preview.hide();
    this.root.classList.remove('in');
    setTimeout(() => { if (!this.isOpen) this.root.hidden = true; }, 220);
    saveProgress(this.d.prog);
    this.d.onOpenChange(false);
  }

  /** Esc: zuerst die Tafel, dann das Logbuch */
  back() { if (this.sheetOn) this.showSheet(false); else this.close(); }

  /** Inhalt der Tafel je Reiter: Schiff, Gegenstand im Laderaum oder Stück im Album */
  private sheetView(): { name: string; back: string; html: string } | null {
    if (this.tab === 'werft') return { name: SHIPS[this.pickedShip()].name, back: 'Zurück zur Flotte', html: this.showcase() };
    if (this.tab === 'laderaum') { const it = this.sel && this.holdGroups().flatMap(([, l]) => l).find((x) => x.k === this.sel); return it ? { name: it.name, back: 'Zurück zum Laderaum', html: this.holdDetail(it) } : null; }
    if (this.tab === 'sammlung') { const it = this.sel ? ITEMS[this.sel] : undefined; return it ? { name: this.itemName(it), back: 'Zurück zum Album', html: this.albDetail(it) } : null; }
    return null;
  }

  private showSheet(on: boolean) {
    const v = on && this.isOpen && this.small.matches ? this.sheetView() : null;
    on = !!v;
    const was = this.sheetOn;
    this.sheetOn = on;
    if (v) {
      clearTimeout(this.sheetTimer);
      this.sheet.innerHTML = `<div class="m-sheet-bg" data-act="sheetclose"></div>
        <section class="m-sheet" role="dialog" aria-label="${v.name}">
          <button class="m-close" data-act="sheetclose" aria-label="${v.back}"><svg viewBox="0 0 24 24"><path d="M6 6 L18 18 M18 6 L6 18"/></svg></button>
          <div class="m-sheet-in">${v.html}</div>
        </section>`;
      this.sheet.hidden = false;
      void this.sheet.offsetWidth;
      this.sheet.classList.add('in');
      this.mountPreview();
    } else if (was) {
      this.sheet.classList.remove('in');
      this.sheetTimer = window.setTimeout(() => { this.sheet.hidden = true; this.sheet.innerHTML = ''; this.mountPreview(); }, 240);
    }
  }

  // ------------------------------------------------------------------ Hilfen
  private get p() { return this.d.prog; }
  private gl() { return this.d.glimmer.get(); }
  private can(c: Cost) { return have(this.p, this.gl(), c); }
  private spend(c: Cost) { const g = pay(this.p, c); if (g) this.d.glimmer.set(this.gl() - g); }
  private costChips(c: Cost) {
    return `<span class="chips">${Object.entries(c).filter(([, n]) => n).map(([k, n]) => {
      const own = k === 'gold' ? this.p.gold : k === 'glimmer' ? this.gl() : this.p.res[k as ResKey];
      const icon = k === 'gold' ? iconGold() : k === 'glimmer' ? iconGlimmer() : iconRes(k);
      return `<span class="cchip ${own >= (n as number) ? '' : 'short'}" title="${k === 'gold' ? 'Gold' : k === 'glimmer' ? 'Glimmer' : RES[k as ResKey].name}: ${fmt(own)} vorhanden">${icon}${fmt(n as number)}</span>`;
    }).join('')}</span>`;
  }
  /** Schiff kaufbar: Kosten und (beim Glimmerklipper) Herrscherkronen */
  private canShip(s: ShipDef) {
    return this.can(s.cost) && Object.entries(s.trophies ?? {}).every(([k, n]) => (this.p.trophies[k] ?? 0) >= n)
      && (!s.need || count(this.p, s.need.item) >= s.need.n) && (!s.album || setClaimed(this.p, s.album as ItemGroup));
  }
  private trophyChips(t?: Record<string, number>) {
    return t ? Object.entries(t).map(([k, n]) => `<span class="cchip ${(this.p.trophies[k] ?? 0) >= n ? '' : 'short'}" title="${ITEMS[k]?.name ?? k}: ${this.p.trophies[k] ?? 0} vorhanden">${iconTrophy(k)}${n}</span>`).join('') : '';
  }
  private harborLock() { return this.d.inHarbor() ? '' : `disabled title="Nur im sicheren Hafen (${zone().port})"`; }
  private origin: DOMRect | null = null;
  private lastKey = '';
  private done(msg: string, snd = 'coin', burst: 'coin' | 'spark' | 'none' = 'coin') {
    this.d.sound(snd);
    if (snd === 'coin') setTimeout(() => this.d.sound('level'), 120);
    saveProgress(this.p);
    this.d.applied();
    this.render();
    this.d.toast(msg);
    if (burst !== 'none' && this.origin) this.burst(this.origin, burst);
    // die betroffene Karte kurz aufleuchten lassen
    const el = this.body.querySelector(`[data-k="${CSS.escape(this.lastKey)}"]`)?.closest('.card, .tal');
    if (el) { el.classList.remove('flash'); void (el as HTMLElement).offsetWidth; el.classList.add('flash'); }
  }

  /** Münzen bzw. Funken springen aus dem Knopf */
  private burst(r: DOMRect, kind: 'coin' | 'spark') {
    const fr = this.fx.getBoundingClientRect();
    const cx = r.left + r.width / 2 - fr.left, cy = r.top + r.height / 2 - fr.top;
    const n = kind === 'coin' ? 14 : 18;
    for (let i = 0; i < n; i++) {
      const el = document.createElement('i');
      el.className = `fxp ${kind}`;
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = 50 + Math.random() * 90;
      el.style.cssText = `left:${cx}px;top:${cy}px;--dx:${Math.cos(a) * v}px;--dy:${Math.sin(a) * v}px;--r:${(Math.random() - 0.5) * 720}deg;animation-delay:${Math.random() * 0.08}s`;
      this.fx.appendChild(el);
      setTimeout(() => el.remove(), 1100);
    }
    const ring = document.createElement('i');
    ring.className = 'fxring';
    ring.style.cssText = `left:${cx}px;top:${cy}px`;
    this.fx.appendChild(ring);
    setTimeout(() => ring.remove(), 700);
  }

  private renderSettings() {
    const box = this.root.querySelector('#mSet') as HTMLElement;
    const st = this.settings?.get() ?? { music: true, sound: true, quality: 'hoch' as const };
    const row = (k: string, label: string, hint: string, on: boolean, txt?: string) =>
      `<button class="set-row" data-act="set" data-k="${k}"><span><b>${label}</b><small>${hint}</small></span><i class="tog ${on ? 'on' : ''}">${txt ?? ''}</i></button>`;
    box.innerHTML = `<h4>Einstellungen</h4>
      ${row('music', 'Musik', 'Bordkapelle auf See, Trommeln im Kampf · Taste N', st.music)}
      ${row('sound', 'Ton', 'Meer, Kanonen, Klänge · Taste L', st.sound)}
      ${row('quality', 'Grafik', st.quality === 'hoch' ? 'Hoch: alle Effekte' : 'Mittel: flüssiger auf schwachen Geräten', st.quality === 'hoch', st.quality === 'hoch' ? 'Hoch' : 'Mittel')}
      <div class="set-sep"></div>
      <button class="set-reset ${this.resetArmed ? 'armed' : ''}" data-act="reset">${this.resetArmed ? 'Wirklich? Alles geht verloren – nochmal klicken' : 'Spielstand zurücksetzen'}</button>
      <p class="set-note">Der Spielstand liegt nur in diesem Browser.</p>`;
  }

  /** Wie viele Dinge gerade auf dich warten (Punkt am Logbuch-Knopf) */
  attention() {
    const p = this.p;
    return talentPoints(p) + p.quests.filter(questDone).length + ((p.trophies.nebelmarke ?? 0) >= 10 && !p.ships.includes('irrlicht') ? 1 : 0) + claimable(p);
  }
  private badges(): Partial<Record<Tab, number>> {
    const p = this.p, harbor = this.d.inHarbor();
    const upOk = (keys: UpKey[]) => harbor ? keys.filter((k) => p.up[k] < UPGRADES[k].max && p.level >= UP_REQ[p.up[k] + 1] && this.can(upgradeCost(k, p.up[k]))).length : 0;
    const res = harbor ? AMMO_ORDER.filter((k) => !p.research[k] && p.level >= (AMMO_DEFS[k].research.level ?? 1) && this.can(researchCost(p, k))).length
      + (p.level >= MORTAR_LEVEL ? BOMB_ORDER.filter((k) => !p.bombResearch[k] && p.level >= (BOMB_DEFS[k].research.level ?? 1) && this.can(bombResearchCost(p, k))).length : 0) : 0;
    const ships = harbor ? SHIP_ORDER.filter((k) => !p.ships.includes(k) && k !== 'irrlicht' && !SHIPS[k].retired && !SHIPS[k].album && p.level >= SHIPS[k].level && this.canShip(SHIPS[k])).length
      + ((p.trophies.nebelmarke ?? 0) >= 10 && !p.ships.includes('irrlicht') ? 1 : 0) : 0;
    return {
      kapitaen: talentPoints(p), werft: upOk(['hull', 'armor', 'sails', 'pumps', 'salvage', 'magnet', 'shield']) + ships, waffen: upOk(['cannons', 'reload', 'range', 'powder', 'critDmg', 'tesla', 'harpoonDmg', 'harpoonHold', 'harpoonCd']),
      auftraege: p.quests.filter(questDone).length,
      labor: res, gilde: !p.guild && GUILDS.some((g) => p.level >= g.minLevel) ? 1 : 0,
      sammlung: claimable(p),
    };
  }

  // ------------------------------------------------------------------ Ereignisse
  private onClick(e: Event) {
    const el = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (!el || (el as HTMLButtonElement).disabled) return;
    const act = el.dataset.act!, k = el.dataset.k ?? '';
    const p = this.p;
    this.origin = el.getBoundingClientRect();
    this.lastKey = k;
    switch (act) {
      case 'close': this.close(); return;
      case 'travel': this.close(); this.d.travel(k); return;
      case 'settings': {
        const box = this.root.querySelector('#mSet') as HTMLElement;
        box.hidden = !box.hidden;
        this.resetArmed = false;
        if (!box.hidden) this.renderSettings();
        this.d.sound('tab');
        return;
      }
      case 'set': this.settings?.set(k as 'music'); this.renderSettings(); this.d.sound('tab'); return;
      case 'reset':
        if (!this.resetArmed) { this.resetArmed = true; this.renderSettings(); this.d.sound('deny'); return; }
        this.settings?.reset(); return;
      case 'tab': if (k !== this.tab) { this.d.sound('tab'); this.tab = k as Tab; this.sel = null; this.render(); this.body.scrollTop = 0; } return;
      case 'pick':
        this.d.sound('tab'); this.sel = k;
        if (!this.small.matches) { this.render(); return; }
        this.body.querySelectorAll<HTMLElement>('.ship').forEach((c) => c.classList.toggle('picked', c.dataset.k === k));
        this.showSheet(true);
        return;
      case 'sheetclose': this.d.sound('tab'); this.showSheet(false); return;
      case 'harbor': this.close(); this.d.goHarbor(); return;
      case 'item':
        this.d.sound('tab'); this.sel = k;
        if (!this.small.matches) { this.render(); return; }
        this.body.querySelectorAll<HTMLElement>('.islot, .alb-item').forEach((c) => c.classList.toggle('sel', (c.dataset.k ?? c.querySelector<HTMLElement>('.alb-ic')?.dataset.k) === k));
        this.showSheet(true);
        return;
      case 'up': {
        const key = k as UpKey, lvl = p.up[key], c = upgradeCost(key, lvl);
        if (lvl >= UPGRADES[key].max || p.level < UP_REQ[lvl + 1] || !this.can(c)) return;
        this.spend(c); p.up[key]++;
        this.done(`${UPGRADES[key].name} auf Stufe ${p.up[key]} ausgebaut`);
        return;
      }
      case 'research': {
        const key = k as AmmoKey, c = researchCost(p, key);
        if (!this.can(c)) return;
        this.spend(c); p.research[key] = true; p.ammo[key] += craftBatch(p, key);
        this.done(`${AMMO_DEFS[key].name} erforscht – die erste Charge liegt bereit`, 'craft', 'spark');
        return;
      }
      case 'craft': {
        const key = k as AmmoKey, c = AMMO_DEFS[key].recipe;
        if (!this.can(c)) return;
        this.spend(c); const n = craftBatch(p, key); p.ammo[key] += n; p.stats.crafted += n;
        this.d.quest('craft', n);
        this.done(`${n} ${AMMO_DEFS[key].name}n hergestellt`, 'craft', 'spark');
        return;
      }
      case 'buyship': {
        const key = k as ShipKey, c = SHIPS[key].cost;
        if (!this.canShip(SHIPS[key]) || p.level < SHIPS[key].level || p.ships.includes(key)) return;
        this.spend(c); p.ships.push(key); p.ship = key;
        for (const [t, n] of Object.entries(SHIPS[key].trophies ?? {})) p.trophies[t] -= n;
        if (p.crew.length > crewSlots(p)) p.crew.length = crewSlots(p);
        this.done(`Die ${SHIPS[key].name} gehört dir – sie liegt seeklar am Steg`);
        return;
      }
      case 'ghostship': {
        if ((p.trophies.nebelmarke ?? 0) < 10 || p.ships.includes('irrlicht')) return;
        p.trophies.nebelmarke -= 10; p.ships.push('irrlicht'); p.ship = 'irrlicht';
        if (p.crew.length > crewSlots(p)) p.crew.length = crewSlots(p);
        this.done('Das Irrlicht gleitet aus dem Nebel an deinen Steg – es gehört dir', 'elite', 'spark');
        return;
      }
      case 'useship': p.ship = k as ShipKey; if (p.crew.length > crewSlots(p)) p.crew.length = crewSlots(p); this.done(`Du segelst jetzt die ${SHIPS[k as ShipKey].name}`, 'level', 'spark'); return;
      case 'buysail': {
        const c = SAILS[k].cost;
        if (SAILS[k].reward || SAILS[k].rank !== undefined || p.sails.includes(k) || !this.can(c)) return;
        this.spend(c); p.sails.push(k); p.sail = k;
        this.done(`Neue Segel: ${SAILS[k].name}`);
        return;
      }
      case 'usesail': p.sail = k; this.done(`Segel gewechselt: ${SAILS[k].name}`, 'tab', 'none'); return;
      case 'hire': {
        const c = CREW.find((x) => x.id === k)!;
        if (p.crew.length >= crewSlots(p) || p.crew.includes(k) || !this.crewOpen(c) || !this.can(this.crewCost(c))) return;
        this.spend(this.crewCost(c)); p.crew.push(k);
        this.done(`${c.name} heuert an: «${c.quote}»`, 'coin', c.rarity === 'legendär' || c.rarity === 'episch' ? 'spark' : 'coin');
        return;
      }
      case 'goship': this.d.sound('tab'); this.tab = 'werft'; this.sel = k; this.sheetOn = this.small.matches; this.render(); this.body.querySelector(this.sheetOn ? `.ship[data-k="${k}"]` : '.showcase')?.scrollIntoView({ block: this.sheetOn ? 'center' : 'start' }); return;
      case 'gotab': this.d.sound('tab'); this.tab = k as Tab; this.sel = null; this.render(); this.body.scrollTop = 0; return;
      case 'gokraken': this.close(); this.d.goKraken?.(); return;
      case 'bresearch': {
        const key = k as BombKey, c = bombResearchCost(p, key);
        if (p.bombResearch[key] || p.level < (BOMB_DEFS[key].research.level ?? 1) || !this.can(c)) return;
        this.spend(c); p.bombResearch[key] = true; p.bombs[key] += bombBatch(p, key); p.bomb = key;
        this.done(`${BOMB_DEFS[key].name} erforscht – die ersten ${bombBatch(p, key)} liegen beim Mörser`, 'craft', 'spark');
        return;
      }
      case 'bcraft': {
        const key = k as BombKey, c = BOMB_DEFS[key].recipe;
        if (!p.bombResearch[key] || !this.can(c)) return;
        this.spend(c); const n = bombBatch(p, key); p.bombs[key] += n; p.stats.crafted += n;
        this.d.quest('craft', n);
        this.done(`${n} ${BOMB_DEFS[key].name}n gefüllt`, 'craft', 'spark');
        return;
      }
      case 'aclaim': {
        const [id, ks] = k.split(':'), t = Number(ks), it = ITEMS[id];
        if (!it || count(p, id) < it.tiers[t] || tierClaimed(p, id, t)) return;
        const r = tierReward(it, t);
        p.gold += r.gold; this.d.glimmer.set(this.gl() + r.glimmer); p.albumClaimed.push(`${id}:${t}`);
        this.done(`${['Bronze', 'Silber', 'Gold'][t]}-Medaille «${it.name}»: +${fmt(r.gold)} Gold, +${r.glimmer} Glimmer`, 'coin', 'spark');
        return;
      }
      case 'sclaim': {
        const set = SETS.find((x) => x.id === k);
        if (!set || !setDone(p, set.id) || setClaimed(p, set.id)) return;
        const r = set.reward;
        if (r.gold) p.gold += r.gold;
        if (r.glimmer) this.d.glimmer.set(this.gl() + r.glimmer);
        if (r.sail && !p.sails.includes(r.sail)) p.sails.push(r.sail);
        if (r.ship && !p.ships.includes(r.ship)) p.ships.push(r.ship);
        p.albumClaimed.push(`set:${set.id}`);
        this.done(`Album «${set.name}» vollständig! ${r.text}${r.crew ? ' – sie wartet in der Hafenkneipe' : ''}`, 'elite', 'spark');
        return;
      }
      case 'dismiss': p.crew = p.crew.filter((x) => x !== k); this.done('Abschied am Steg – man sieht sich in der Kneipe', 'close', 'none'); return;
      case 'talent': {
        const t = TALENTS.find((x) => x.id === k)!;
        if (talentPoints(p) <= 0 || !talentOpen(p, t)) return;
        p.tal[k] = tr(p, k) + 1;
        this.done(t.row === 3 ? `Schlussstein gelernt: ${t.name}!` : `${t.name} – Rang ${p.tal[k]} von ${t.max}`, 'level', 'spark');
        return;
      }
      case 'respec': {
        const c = respecCost(p);
        if (!this.d.inHarbor() || p.gold < c || !talentSpent(p)) return;
        p.gold -= c; p.tal = {};
        this.done('Talente zurückgesetzt – alle Punkte sind wieder frei', 'close', 'none');
        return;
      }
      case 'join': {
        const g = GUILDS.find((x) => x.id === k)!;
        if (p.level < g.minLevel) return;
        p.guild = k; p.gq = 0;
        this.done(`Willkommen in der ${g.name} [${g.tag}]`, 'level', 'spark');
        return;
      }
      case 'claim': {
        const q = p.quests.find((x) => String(x.id) === k);
        if (!q || !questDone(q)) return;
        this.d.grant(q.reward);
        p.quests = p.quests.filter((x) => x !== q);
        p.questsDone++;
        p.quests.push(makeQuest(p));
        this.done(`Auftrag «${q.title}» abgeschlossen: +${q.reward.gold} Gold, +${q.reward.xp} EP`, 'coin', 'coin');
        return;
      }
      case 'reroll': {
        const i = p.quests.findIndex((x) => String(x.id) === k);
        if (i < 0 || p.gold < 40) return;
        p.gold -= 40;
        const old = p.quests.splice(i, 1)[0];
        const nq = makeQuest(p);
        p.quests.splice(i, 0, nq);
        void old;
        this.lastKey = String(nq.id);
        this.done('Neuer Auftrag vom Brett genommen', 'tab', 'none');
        return;
      }
      case 'leave': p.guild = null; p.gq = 0; this.done('Du hast die Gilde verlassen', 'close', 'none'); return;
      case 'gcolor': this.guildDraft.color = k; this.render(); return;
      case 'gcolor2': this.guildDraft.color2 = k; this.render(); return;
      case 'gsym': this.guildDraft.symbol = k as Sym; this.render(); return;
      case 'gcreate': {
        const dr = this.guildDraft;
        if (dr.name.trim().length < 3 || dr.tag.trim().length < 2 || p.gold < 1000) { this.d.sound('deny'); this.d.toast('Name (mind. 3 Zeichen), Kürzel (2–4) und 1000 Gold nötig'); return; }
        p.gold -= 1000;
        p.ownGuild = { name: dr.name.trim(), tag: dr.tag.trim().toUpperCase().slice(0, 4), color: dr.color, color2: dr.color2, symbol: dr.symbol };
        p.guild = 'own'; p.gq = 0;
        this.done(`Gilde «${p.ownGuild.name}» gegründet!`);
        return;
      }
    }
  }
  private onInput(e: Event) {
    const t = e.target as HTMLInputElement;
    if (t.id === 'gName') this.guildDraft.name = t.value;
    if (t.id === 'gTag') this.guildDraft.tag = t.value;
    const prev = this.root.querySelector('#gPreview');
    if (prev) prev.innerHTML = this.ownCrestPreview();
  }

  // ------------------------------------------------------------------ Darstellung
  render() {
    const p = this.p;
    const g = this.guildInfo();
    (this.root.querySelector('#mCrest') as HTMLElement).innerHTML = g ? crest(g.color, g.color2, g.symbol, true) : crest('#1f8a87', '#f4ead2', 'wave', true);
    (this.root.querySelector('#mWhere') as HTMLElement).innerHTML = this.d.inHarbor()
      ? `<span class="dot ok"></span>${zone().harbor ? 'Im Hafen von Ankerstadt' : `Am ${zone().port}`} – Werft, Labor und Kneipe sind offen`
      : '<span class="dot sea"></span>Auf See – Ausbauen und Anheuern nur im Hafen';
    const purse = this.root.querySelector('#mPurse') as HTMLElement;
    if (!purse.firstChild) purse.innerHTML = `<span class="purse-i" title="Gold">${iconGold()}<b id="mGold"></b></span><span class="purse-i" title="Glimmer">${iconGlimmer()}<b id="mGlim"></b></span>`;
    this.tick(purse.querySelector('#mGold') as HTMLElement, 'gold', p.gold);
    this.tick(purse.querySelector('#mGlim') as HTMLElement, 'glimmer', this.gl());
    const badges = this.badges();
    this.root.querySelectorAll('.m-tab').forEach((b) => {
      const k = (b as HTMLElement).dataset.k as Tab;
      b.classList.toggle('on', k === this.tab);
      const n = badges[k] ?? 0, el = b.querySelector('.m-badge') as HTMLElement;
      el.hidden = n <= 0; el.textContent = n > 9 ? '9+' : String(n);
    });
    const need = xpNext(p.level);
    (this.root.querySelector('#mMe') as HTMLElement).innerHTML = `<div class="me-lv"><b>${p.level}</b><small>Stufe</small></div>
      <div class="me-t"><b>${SHIPS[p.ship].name}</b><span class="me-xp"><i style="width:${Math.min(100, (p.xp / need) * 100)}%"></i></span><small>${fmt(p.xp)} / ${fmt(need)} EP</small></div>`;
    const view = { kapitaen: () => this.vKapitaen(), auftraege: () => this.vAuftraege(), laderaum: () => this.vLaderaum(), werft: () => this.vWerft(), waffen: () => this.vWaffen(), labor: () => this.vLabor(),
      crew: () => this.vCrew(), gilde: () => this.vGilde(), bestiarium: () => this.vBestiarium(), karte: () => this.vKarte(), sammlung: () => this.vSammlung(), events: () => this.vEvents(), ruhm: () => this.vRuhm() }[this.tab];
    const harborBanner = !this.d.inHarbor() && ['werft', 'waffen', 'labor', 'crew'].includes(this.tab)
      ? `<div class="banner sea"><span>Du bist auf See. Ausbauen, Forschen, Herstellen und Anheuern geht nur ${zone().harbor ? 'im Hafen von Ankerstadt' : `am ${zone().port}`}.</span><button class="btn-brass" data-act="harbor">${zone().harbor ? 'Kurs auf Ankerstadt' : 'Kurs auf den Ankerplatz'}</button></div>` : '';
    this.body.innerHTML = `<div class="m-view">${harborBanner}${view()}</div>`;
    if (this.tab === 'ruhm') this.fillTop();
    this.showSheet(this.sheetOn);
    this.mountPreview();
    this.fillThumbs();
  }

  private topCache: { at: number; rows: Awaited<ReturnType<NonNullable<MenuDeps['topList']>>> } | null = null;
  private async fillTop() {
    if (!this.d.topList) return;
    if (!this.topCache || Date.now() - this.topCache.at > 30000) this.topCache = { at: Date.now(), rows: await this.d.topList().catch(() => null) };
    const el = this.body.querySelector('[data-top]') as HTMLElement | null;
    if (!el) return;
    const rows = this.topCache.rows;
    if (!rows) { el.innerHTML = '<p class="hint-s">Bestenliste nicht erreichbar – sie gibt es nur über den Flutwerk-Server.</p>'; this.topCache = null; return; }
    if (!rows.length) { el.innerHTML = '<p class="hint-s">Noch keine Konten. Erstelle eins im Mehrspieler-Menü (Personen-Symbol).</p>'; return; }
    const esc = (t: string) => t.replace(/[&<>"']/g, '');
    el.innerHTML = `<table><thead><tr><th>#</th><th>Kapitän</th><th>Stufe</th><th>Schiff</th><th>Ruhm</th><th>Siege</th></tr></thead><tbody>
      ${rows.map((r, i) => { const rk = RANKS[rankOf(r.ruhm)]; return `<tr class="${r.me ? 'me' : ''}"><td>${i + 1}</td><td><b>${esc(r.name)}</b> <small style="--rc:${rk.color}">${rk.name}</small></td><td>${r.level}</td><td>${SHIPS[r.ship as ShipKey]?.name ?? esc(r.ship)}</td><td>${fmt(r.ruhm)}</td><td>${fmt(r.kills)}</td></tr>`; }).join('')}
    </tbody></table>`;
  }

  /** SVG-Platzhalter der Flotte nach und nach durch echte 3D-Standbilder ersetzen */
  private thumbTimer = 0;
  private fillThumbs() {
    clearTimeout(this.thumbTimer);
    const next = () => {
      const el = this.body.querySelector('[data-thumb]:not(.shot)') as HTMLElement | null;
      if (!el || !this.isOpen) return;
      const k = el.dataset.thumb as ShipKey;
      const url = this.preview.snapshot(k, SAILS[this.p.sail], this.p.sail);
      el.classList.add('shot');
      if (url) {
        const img = new Image();
        img.src = url; img.alt = SHIPS[k].name; img.className = 'thumb';
        if (!(this.p.ships.includes(k) || SHIPS[k].event)) img.classList.add('locked');
        el.appendChild(img);
      }
      this.thumbTimer = window.setTimeout(next, 40);
    };
    this.thumbTimer = window.setTimeout(next, 60);
  }

  /** 3D-Vorschau in den Platzhalter setzen (falls die Seite einen hat) */
  private mountPreview() {
    const slot = this.root.querySelector('.prev-slot') as HTMLElement | null;
    if (!slot) { this.preview.hide(); return; }
    const key = slot.dataset.ship as ShipKey;
    const ok = this.preview.show(slot, key, SAILS[this.p.sail], GHOSTS.has(key) ? 1 : 0, !!slot.closest('.m-sheet'));
    if (!ok) slot.classList.remove('live');
  }

  /** Zahl im Geldbeutel hochzählen statt springen */
  private tick(el: HTMLElement, k: 'gold' | 'glimmer', to: number) {
    const from = this.shown[k];
    this.shown[k] = to;
    if (from < 0 || from === to || !this.isOpen) { el.textContent = fmt(to); return; }
    const pe = el.parentElement!;
    pe.classList.remove('bump', 'up', 'down'); void pe.offsetWidth; pe.classList.add('bump', to < from ? 'down' : 'up');
    const t0 = performance.now(), dur = 550;
    const step = (now: number) => {
      const k2 = Math.min(1, (now - t0) / dur), e = 1 - (1 - k2) ** 3;
      el.textContent = fmt(Math.round(from + (to - from) * e));
      if (k2 < 1 && this.shown[k] === to) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  private guildInfo(): { name: string; tag: string; color: string; color2: string; symbol: Sym } | null {
    const p = this.p;
    if (!p.guild) return null;
    if (p.guild === 'own' && p.ownGuild) return p.ownGuild;
    return GUILDS.find((x) => x.id === p.guild) ?? null;
  }

  private head(title: string, lead: string) { return `<div class="v-head"><h3>${title}</h3><p>${lead}</p></div>`; }
  private banner(kind: string, title: string, lead: string, extra = '') {
    return `<header class="vban ban-${kind}"><div class="vban-t"><span class="kicker">Logbuch · ${TABS.find((t) => t.id === kind)?.name ?? ''}</span><h3>${title}</h3><p>${lead}</p>${extra}</div><div class="vban-art">${bannerArt(kind) || bannerArt2(kind)}</div></header>`;
  }

  // --- Kapitän ---------------------------------------------------------------
  private vKapitaen() {
    const p = this.p, st = computeStats(p), ship = SHIPS[p.ship];
    const need = xpNext(p.level), k = p.xp / need;
    const C = 2 * Math.PI * 52;
    const g = this.guildInfo();
    const kills = Object.values(p.kills).reduce((a, n) => a + n, 0) + (p.stats.ghosts ?? 0);
    const acc = p.stats.shotsFired ? Math.round((p.stats.hits / p.stats.shotsFired) * 100) : 0;
    const bar = (label: string, val: string, frac: number, hint: string) =>
      `<div class="stat"><div class="stat-t"><span>${label}</span><b>${val}</b></div><div class="stat-b"><i style="width:${Math.min(100, frac * 100)}%"></i></div><small>${hint}</small></div>`;
    const pts = talentPoints(p), spent = talentSpent(p), rc = respecCost(p);
    const TREE_IC: Record<string, string> = { Kanonier: '💥', Harpunier: '🎯', Navigator: '🧭', Chemiker: '⚗️', Händler: '⚖️' };
    return `
      <section class="hero">
        <div class="hero-ship card">
          <div class="hero-sky ${GHOSTS.has(p.ship) ? 'night' : ''}"><i class="sun"></i><i class="cloud c1"></i><i class="cloud c2"></i></div>
          <div class="prev-slot" data-ship="${p.ship}">${shipProfile(p.ship, SAILS[p.sail])}</div>
          <div class="hero-cap">
            <span class="kicker">${ship.name} · ${ship.role}</span>
            <h3>Flutwerk ${g ? `<span class="gtag">[${g.tag}]</span>` : ''}</h3>
          </div>
          <span class="hero-hint">Ziehen zum Drehen</span>
        </div>
        <div class="hero-lvl card">
          <svg class="ring" viewBox="0 0 120 120"><defs><linearGradient id="ringG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe7a8"/><stop offset=".5" stop-color="#c2a8ff"/><stop offset="1" stop-color="#7fe8d8"/></linearGradient></defs><circle cx="60" cy="60" r="52" class="ring-bg"/><circle cx="60" cy="60" r="52" class="ring-tk"/><circle cx="60" cy="60" r="52" class="ring-fg" style="stroke-dasharray:${C};stroke-dashoffset:${C * (1 - k)}"/></svg>
          <div class="lvl-n"><small>Stufe</small><b>${p.level}</b></div>
          <p class="lvl-xp">${fmt(p.xp)} / ${fmt(need)} EP</p>
          <p class="lvl-pts ${pts ? 'has' : ''}">${pts ? `${pts} Talentpunkt${pts > 1 ? 'e' : ''} frei` : 'Talentpunkte gibt es mit jeder Stufe'}</p>
        </div>
      </section>
      <section class="grid stats-grid">
        ${bar('Rumpf', fmt(st.maxHp), Math.log(st.maxHp / 400) / Math.log(5000), 'Lebenspunkte des Schiffs')}
        ${bar('Panzerung', `${Math.round(st.armor * 100)} %`, st.armor / 0.6, 'Weniger Schaden pro Treffer')}
        ${bar('Tempo', `${st.speed.toFixed(1)} kn`, st.speed / 55, 'Höchstgeschwindigkeit')}
        ${bar('Feuerkraft', `×${st.dmgMul < 100 ? st.dmgMul.toFixed(2) : fmt(Math.round(st.dmgMul))}`, Math.log(st.dmgMul * 1.5) / Math.log(600), 'Schaden der Breitseite')}
        ${bar('Nachladen', `${st.reload.toFixed(1)} s`, (3.2 - st.reload) / 2, 'Zeit pro Breitseite')}
        ${bar('Reichweite', `${Math.round(st.range)} m`, st.range / 80, 'Wie weit die Kanonen tragen')}
      </section>
      <section class="grid records">
        <div class="rec card"><i class="rec-ic">${RI.kills}</i><b>${fmt(kills)}</b><span>Gegner besiegt</span></div>
        <div class="rec card"><i class="rec-ic">${iconGold()}</i><b>${fmt(p.stats.goldEarned)}</b><span>Gold erbeutet</span></div>
        <div class="rec card"><i class="rec-ic">${RI.aim}</i><b>${acc} %</b><span>Trefferquote</span></div>
        <div class="rec card"><i class="rec-ic">${iconAmmo('fire')}</i><b>${fmt(p.stats.crafted)}</b><span>Kugeln hergestellt</span></div>
        <div class="rec card"><i class="rec-ic">${RI.sunk}</i><b>${fmt(p.stats.sunk)}</b><span>Mal gesunken</span></div>
      </section>
      ${this.head('Erfolge', `${p.achievements.length} von ${ACHIEVEMENTS.length} Medaillen – jede bringt Glimmer.`)}
      <section class="achs">${ACHIEVEMENTS.map((a) => {
        const done = p.achievements.includes(a.id);
        const [h, n] = a.prog(p);
        const glyph = a.tier === 'gold' ? '★' : a.tier === 'silber' ? '✦' : '●';
        return `<div class="ach ${done ? 'done' : ''} t-${a.tier}" title="${a.desc}">${medal(a.tier, done, glyph)}
          <b>${a.name}</b><small>${a.desc}</small>
          ${done ? `<span class="ach-ok">Erreicht · +${a.reward}</span>` : `<span class="ach-bar"><i style="width:${Math.min(100, (h / n) * 100)}%"></i></span><span class="ach-n">${fmt(Math.min(h, n))} / ${fmt(n)}</span>`}</div>`;
      }).join('')}</section>
      ${this.head('Talente', `Jede Stufe bringt einen Punkt (${spent} verteilt). Talente haben Ränge; tiefere Reihen öffnen sich mit 5, 10 und 15 Punkten im selben Baum – ganz unten wartet der Schlussstein.`)}
      <div class="tal-bar"><span class="badge ${pts ? 'on' : ''}">${pts} Punkt${pts === 1 ? '' : 'e'} frei</span>
        <button class="btn-ghost" data-act="respec" ${spent && this.d.inHarbor() && p.gold >= rc ? '' : 'disabled'}>Zurücksetzen · ${iconGold()} ${fmt(rc)}</button>
        <small>${this.d.inHarbor() ? 'Zurücksetzen geht im Hafen und an Aussenposten.' : 'Zurücksetzen nur im Hafen oder an einem Aussenposten.'}</small></div>
      <section class="talents">
        ${TALENT_TREES.map((tree) => {
          const inTree = talentSpent(p, tree);
          return `<div class="tree card"><h4><span>${TREE_IC[tree]} ${tree}</span><small>${inTree} P.</small></h4>${[0, 1, 2, 3].map((row) => {
            const need = ROW_NEED[row], locked = inTree < need;
            return `<div class="tal-row ${locked ? 'locked' : ''} ${row === 3 ? 'cap' : ''}">${row ? `<span class="tal-need">${locked ? `🔒 ab ${need} Punkten im Baum` : row === 3 ? 'Schlussstein' : `Reihe ${row + 1}`}</span>` : ''}
              ${TALENTS.filter((t) => t.tree === tree && t.row === row).map((t) => {
                const r = tr(p, t.id), full = r >= t.max, open = pts > 0 && talentOpen(p, t);
                return `<button class="tal ${full ? 'has' : r ? 'part' : ''} ${open ? 'open' : ''}" data-act="talent" data-k="${t.id}" ${open ? '' : 'disabled'}>
                  <span class="tal-dot">${full ? '✓' : `${r}/${t.max}`}</span><span><b>${t.name}</b><small>${t.per}${t.max > 1 ? ' je Rang' : ''}</small></span></button>`;
              }).join('')}</div>`;
          }).join('')}</div>`;
        }).join('')}
      </section>`;
  }

  // --- Aufträge (Kopfgeld-Brett) -----------------------------------------------
  private vAuftraege() {
    const p = this.p;
    const fmtQ = (q: Quest, n: number) => (q.kind === 'sail' ? `${fmt(Math.floor(n))} m` : fmt(n));
    const reward = (r: QuestReward) => `<span class="chips">
      <span class="cchip">${iconGold()}${fmt(r.gold)}</span><span class="cchip xp"><b class="xpi">EP</b>${fmt(r.xp)}</span>
      ${r.glimmer ? `<span class="cchip">${iconGlimmer()}${r.glimmer}</span>` : ''}
      ${Object.entries(r.res ?? {}).map(([k, n]) => `<span class="cchip">${iconRes(k)}${n}</span>`).join('')}</span>`;
    return `${this.banner('auftraege', 'Kopfgeld-Brett', 'Der Hafenmeister von Ankerstadt pinnt hier Aufträge an. Drei sind immer offen – erfüllte Aufträge holst du hier ab, egal wo du gerade segelst.',
      `<div class="vban-chips"><span class="badge">${fmt(p.questsDone)} erledigt</span><span class="badge">Tauschen kostet 40 Gold</span></div>`)}
      <div class="board">${p.quests.map((q, i) => {
        const done = questDone(q);
        return `<article class="note ${done ? 'done' : ''}" style="--seal:${q.seal};--tilt:${[-1.6, 1.1, -0.6][i % 3]}deg" data-k="${q.id}">
          <i class="pin"></i>
          <h4>${q.title}</h4>
          <p>${q.text}</p>
          <div class="note-prog"><span><i style="width:${Math.min(100, (q.have / q.need) * 100)}%"></i></span><b>${fmtQ(q, q.have)} / ${fmtQ(q, q.need)}</b></div>
          <div class="note-rw"><small>Belohnung</small>${reward(q.reward)}</div>
          <div class="note-act">${done ? `<button class="btn-brass" data-act="claim" data-k="${q.id}">Belohnung abholen</button>`
            : `<button class="btn-ghost" data-act="reroll" data-k="${q.id}" ${p.gold >= 40 ? '' : 'disabled'}>Tauschen · 40 Gold</button>`}</div>
          <i class="seal">${done ? '✓' : ''}</i>
        </article>`;
      }).join('')}</div>
      <p class="sample-note">Aufträge zählen überall auf See. Im Mehrspieler kommen Gilden-Aufträge und gemeinsame Kopfgelder dazu.</p>`;
  }

  // --- Laderaum --------------------------------------------------------------
  private holdGroups(): [string, HoldItem[]][] {
    const p = this.p;
    const uses = (r: ResKey) => {
      const u: string[] = [];
      for (const [k, d] of Object.entries(UPGRADES)) if ((d.res as Cost)[r]) u.push(d.name);
      for (const k of AMMO_ORDER) if ((AMMO_DEFS[k].recipe as Cost)[r]) u.push(AMMO_DEFS[k].name);
      for (const k of BOMB_ORDER) if ((BOMB_DEFS[k].recipe as Cost)[r]) u.push(BOMB_DEFS[k].name);
      if (SHIP_ORDER.some((k) => (SHIPS[k].cost as Cost)[r])) u.push('Schiffsbau');
      return u.join(', ');
    };
    return [
      ['Währung', [
        { k: 'gold', name: 'Gold', n: fmt(p.gold), icon: iconGold(), desc: 'Das Zahlungsmittel von Ankerstadt.', from: 'Beute aus Kämpfen', use: 'Werft, Labor, Crew, Gilde', rar: 'gold' },
        { k: 'glimmer', name: 'Glimmer', n: fmt(this.gl()), icon: iconGlimmer(), desc: 'Leuchtende Kristalle aus den versunkenen Laboren. Blauglimmer zählen dreifach.', from: 'Treibt auf dem Wasser, Beute', use: 'Forschung, Segel, Lafetten', rar: 'gold' },
      ]],
      ['Rohstoffe', RES_ORDER.map((r) => ({ k: r, name: RES[r].name, n: fmt(p.res[r]), icon: iconRes(r), desc: RES[r].desc, from: RES[r].from, use: uses(r), rar: r === 'algen' ? 'uncommon' : ['titan', 'iridium'].includes(r) ? 'legend' : ['kryolith', 'mangan', 'neodym'].includes(r) ? 'epic' : ['perlmutt', 'kupfer', 'salpeter', 'silber'].includes(r) ? 'rare' : 'common' }))],
      ['Munition', AMMO_ORDER.map((a) => ({ k: `ammo-${a}`, name: AMMO_DEFS[a].name, n: a === 'iron' ? '∞' : fmt(p.ammo[a]), icon: iconAmmo(a), desc: `${AMMO_DEFS[a].desc}`, from: a === 'iron' ? 'Immer an Bord' : 'Labor, Beute', use: AMMO_DEFS[a].effect, dim: !p.research[a], rar: a === 'iron' ? 'common' : a === 'fire' ? 'uncommon' : 'rare' }))],
      ['Bomben', BOMB_ORDER.map((b) => ({ k: `bomb-${b}`, name: BOMB_DEFS[b].name, n: fmt(p.bombs[b]), icon: iconBomb(b), desc: BOMB_DEFS[b].desc, from: 'Labor (Mörser)', use: `Mörser · Taste ${['7', '8', '9', '0'][BOMB_ORDER.indexOf(b)]}, werfen mit G`, dim: !p.bombResearch[b], rar: b === 'splitter' ? 'uncommon' : 'rare' }))],
      ['Trophäen', Object.values(ITEMS).filter((it) => it.group !== 'relikte').map((it) => ({ k: it.id, name: it.name, n: fmt(p.trophies[it.id] ?? 0), icon: iconTrophy(it.id), desc: it.desc, from: it.from,
        use: it.id === 'nebelmarke' ? '10 rufen das Irrlicht · 100 gesammelt: Nebelgaleone · 1000: Nebelkaiserin' : it.id === 'kalmartinte' ? '5 Fässer: Kalmarjäger · Album' : it.id === 'bosskrone' ? '3 für den Glimmerklipper · Album' : 'Album, Medaillen',
        dim: !(count(p, it.id) > 0), rar: it.group === 'legenden' || it.group === 'kronen' ? 'legend' : it.group === 'schiller' ? 'epic' : 'rare' }))],
      ['Relikte', Object.values(ITEMS).filter((it) => it.group === 'relikte').map((it) => ({ k: it.id, name: it.name, n: fmt(count(p, it.id)), icon: iconTrophy(it.id), desc: it.desc, from: it.from, use: 'Album «Relikte der Alten Welt»', dim: !(count(p, it.id) > 0), rar: 'epic' }))],
    ];
  }
  private holdDetail(sel: HoldItem) {
    return `<aside class="hold-detail card r-${sel.rar}">
          <div class="hd-a"><div class="hd-icon">${sel.icon}</div>
          <div class="hd-t"><h3 ${longest(sel.name)}>${sel.name}</h3><p class="hd-n">${sel.n} an Bord</p><span class="rar-tag">${RARITY[sel.rar][1]}</span></div></div>
          <div class="hd-b"><p>${sel.desc}</p>
          <dl><dt>Fundort</dt><dd>${sel.from}</dd><dt>Verwendung</dt><dd>${sel.use || '–'}</dd></dl></div>
          ${CHEM[sel.k] ? `<div class="chem"><span>Chemie</span><b>${CHEM[sel.k][0]}</b><p>${CHEM[sel.k][1]}</p></div>` : sel.k.startsWith('bomb-') ? `<div class="chem"><span>Chemie</span><b>${BOMB_DEFS[sel.k.slice(5) as BombKey].formula}</b><p>${BOMB_DEFS[sel.k.slice(5) as BombKey].why}</p></div>` : ITEMS[sel.k]?.science ? `<div class="chem"><span>Wissenschaft</span><p>${ITEMS[sel.k].science}</p></div>` : ''}
        </aside>`;
  }
  private vLaderaum() {
    const p = this.p, groups = this.holdGroups(), small = this.small.matches;
    const all = groups.flatMap(([, l]) => l);
    const sel = all.find((x) => x.k === this.sel) ?? (small ? undefined : all[0]);
    const worth = RES_ORDER.reduce((a, r) => a + p.res[r], 0);
    return `${this.banner('laderaum', 'Laderaum', 'Alles, was du erbeutet hast. Tippe auf einen Gegenstand für Details.', `<div class="vban-chips"><span class="badge">${worth} Rohstoffe</span><span class="badge">${Object.values(p.trophies).reduce((a, n) => a + n, 0)} Trophäen</span><span class="badge">${BOMB_ORDER.reduce((a, b) => a + p.bombs[b], 0)} Bomben</span></div>`)}
      <div class="hold">
        <div class="hold-grid">${groups.map(([title, list]) => `<h4>${title}</h4><div class="slots">${list.map((it) =>
          `<button class="islot r-${it.rar} ${it.k === sel?.k ? 'sel' : ''} ${it.dim ? 'dim' : ''}" data-act="item" data-k="${it.k}" title="${it.name} · ${RARITY[it.rar][1]}">${it.icon}<span class="in">${it.n}</span><span class="nm">${it.name}</span></button>`).join('')}</div>`).join('')}</div>
        ${sel && !small ? this.holdDetail(sel) : ''}
      </div>`;
  }

  // --- Upgrade-Karte ---------------------------------------------------------
  private upCard(k: UpKey) {
    const d = UPGRADES[k], lvl = this.p.up[k], max = lvl >= d.max, c = max ? {} : upgradeCost(k, lvl);
    const need = max ? 0 : UP_REQ[lvl + 1], locked = this.p.level < need;
    const ok = !max && !locked && this.can(c) && this.d.inHarbor();
    const now = computeStats(this.p);
    const cmp = max ? `<span class="cmp"><small>${UP_LABEL[k]}</small><b>${UP_SHOW[k](now)}</b></span>`
      : `<span class="cmp"><small>${UP_LABEL[k]}</small><b>${UP_SHOW[k](now)}</b><i>→</i><b class="nx">${UP_SHOW[k](computeStats({ ...this.p, up: { ...this.p.up, [k]: lvl + 1 } }))}</b></span>`;
    return `<div class="up card ${max ? 'max' : ''} ${ok ? 'can' : ''}">
      <div class="up-icon"><span class="up-lv">${lvl}</span>${iconUp(k)}</div>
      <div class="up-main"><h4>${d.name}</h4><p>${d.desc}</p>
        <div class="pips">${Array.from({ length: d.max }, (_, i) => `<i class="${i < lvl ? 'on' : ''} ${i >= 25 ? 'r3' : i >= 10 ? 'r2' : i >= 5 ? 'r' : ''}"></i>`).join('')}<span>${lvl >= 10 && d.per3 ? d.per3 : lvl >= 5 && d.per2 ? d.per2 : d.per} pro Stufe</span></div>
        ${!max && lvl >= 4 ? (() => { const hi: ResKey = lvl < 9 ? d.rare : lvl < 14 ? 'kryolith' : lvl < 19 ? 'mangan' : lvl < 24 ? 'neodym' : lvl < 29 ? 'titan' : 'iridium'; const from = lvl < 9 ? 6 : lvl < 14 ? 11 : lvl < 19 ? 16 : lvl < 24 ? 21 : lvl < 29 ? 26 : 31; return `<p class="rare-note">Ab Stufe ${from} braucht es ${RES[hi].name} · ${RES[hi].from.replace(/ \(.*\)/, '')}</p>`; })() : ''}</div>
      <div class="up-buy">${cmp}${max ? '<span class="maxed">Voll ausgebaut</span>' : `<div class="up-pay">${this.costChips(c)}<button class="btn-brass" data-act="up" data-k="${k}" ${ok ? '' : 'disabled'} ${this.harborLock()}>${locked ? `Ab Stufe ${need}` : 'Ausbauen'}</button></div>`}</div>
    </div>`;
  }

  // --- Werft -------------------------------------------------------------------
  private vWerft() {
    const p = this.p;
    return `${this.banner('werft', 'Werft', 'Planken, Bleche und Tuch – und neue Schiffe, wenn die Stufe stimmt.')}
      <div class="stack">${(['hull', 'armor', 'shield', 'sails', 'pumps', 'salvage', 'magnet'] as UpKey[]).map((k) => this.upCard(k)).join('')}</div>
      ${this.head('Flotte', this.small.matches ? 'Tippe auf ein Schiff: Werte, Preis und Kaufen erscheinen sofort.' : 'Wähle ein Schiff, um es anzusehen. Jedes hat eigene Werte, Kanonen und Kojen.')}
      ${this.small.matches ? '' : this.showcase()}
      <div class="grid fleet">${SHIP_ORDER.map((k) => {
        const s = SHIPS[k], own = p.ships.includes(k), active = p.ship === k, picked = this.pickedShip() === k;
        const tag = s.retired ? '<span class="badge">Erinnerung</span>' : active ? '<span class="badge on">Aktiv</span>' : own ? '<span class="badge">Im Hafen</span>'
          : k === 'irrlicht' ? `<span class="badge event">${p.trophies.nebelmarke ?? 0}/10 Marken</span>`
          : s.need && count(p, s.need.item) < s.need.n ? `<span class="badge event">${fmt(count(p, s.need.item))}/${fmt(s.need.n)} ${k === 'drachenboot' ? 'Schuppen' : 'Marken'}</span>`
          : s.album ? '<span class="badge event">Album</span>'
          : s.trophies && !Object.entries(s.trophies).every(([t, n]) => (p.trophies[t] ?? 0) >= n) && s.event ? `<span class="badge event">${Object.entries(s.trophies).map(([t, n]) => `${p.trophies[t] ?? 0}/${n}`).join(' ')} ${ITEMS[Object.keys(s.trophies)[0]]?.name ?? ''}</span>`
          : p.level < s.level ? `<span class="badge lock">Ab Stufe ${s.level}</span>` : this.canShip(s) ? '<span class="badge gold">Kaufbar</span>' : '<span class="badge lock">Zu teuer</span>';
        const rare = s.need || s.album || s.event ? (GHOSTS.has(k) ? 'ghost' : s.album ? 'shinyship' : 'eventship') : '';
        return `<button class="ship card ${active ? 'active' : ''} ${picked ? 'picked' : ''} ${rare}" data-act="pick" data-k="${k}">
          <div class="ship-art" data-thumb="${k}">${shipProfile(k, SAILS[p.sail], own || active || !!s.event)}</div>
          <span class="ship-row"><b>${s.name}</b>${tag}</span><span class="role">${s.role}</span></button>`;
      }).join('')}</div>
      ${this.head('Segel', 'Kosmetik für dein Schiff – reine Optik, bezahlt mit Glimmer. Die besonderen Segel gibt es nur für volle Album-Sets und für PvP-Ränge.')}
      <div class="grid sails">${Object.entries(SAILS).map(([k, s]) => {
        const own = p.sails.includes(k), active = p.sail === k;
        const special = s.reward || s.rank !== undefined;
        return `<div class="sail card ${active ? 'active' : ''} ${special ? 'reward' : ''} ${special && !own ? 'locked' : ''}"><div class="sail-sw" style="background:linear-gradient(180deg, ${s.top}, ${s.bottom})"><i style="background:${s.stripe}"></i></div>
          <h4>${s.name}</h4>${active ? '<span class="badge on">Gesetzt</span>' : own ? `<button class="btn-ghost" data-act="usesail" data-k="${k}">Setzen</button>`
          : s.rank !== undefined ? `<button class="badge event" data-act="gotab" data-k="ruhm" title="Belohnung für einen PvP-Rang">Rang: ${RANKS[s.rank]?.name ?? ''}</button>`
          : s.reward ? `<span class="badge event" title="Belohnung für das vollständige Album">Album: ${s.reward}</span>`
          : `${this.costChips(s.cost)}<button class="btn-brass" data-act="buysail" data-k="${k}" ${this.can(s.cost) && this.d.inHarbor() ? '' : 'disabled'}>Kaufen</button>`}</div>`;
      }).join('')}</div>`;
  }

  private pickedShip(): ShipKey { const s = this.sel as ShipKey; return s && SHIPS[s] ? s : this.p.ship; }
  /** Grosse Vorschau des gewählten Schiffs mit Werten im Vergleich zum aktiven */
  private showcase() {
    const p = this.p, k = this.pickedShip(), s = SHIPS[k], cur = SHIPS[p.ship];
    const own = p.ships.includes(k), active = p.ship === k;
    let action = '';
    if (s.retired) action = '<span class="tagline">Liegt als Erinnerung am Steg – damit fing alles an.</span>';
    else if (active) action = '<span class="badge on big">Du segelst dieses Schiff</span>';
    else if (own) action = `<button class="btn-brass" data-act="useship" data-k="${k}" ${this.harborLock()}>In See stechen mit der ${s.name}</button>`;
    else if (k === 'irrlicht') {
      const n = p.trophies.nebelmarke ?? 0;
      action = n >= 10 ? `<button class="btn-brass ghostbtn" data-act="ghostship" data-k="irrlicht" ${this.harborLock()}>Mit 10 Nebelmarken herbeirufen</button>`
        : `<span class="badge event big">${n} / 10 Nebelmarken</span><span class="tagline">Der Nebelfahrer taucht nachts auf. Versenke ihn!</span>`;
    }
    else if (s.album) action = `<span class="badge event big">Belohnung: Album «${SETS.find((x) => x.id === s.album)?.name}»</span><button class="btn-ghost" data-act="gotab" data-k="sammlung">Zum Album</button>`;
    else if (s.need && count(p, s.need.item) < s.need.n) {
      const n = count(p, s.need.item);
      action = `<div class="need-bar"><span><i style="width:${Math.min(100, (n / s.need.n) * 100)}%"></i></span><b>${fmt(n)} / ${fmt(s.need.n)} ${ITEMS[s.need.item]?.name ?? s.need.item}n gesammelt</b></div>
        <span class="tagline">${k === 'drachenboot' ? 'Gezählt wird jede Schuppe, die du je erbeutet hast. Glutdrachen jagen im äussersten Ring des Schwefelgrabens, in der Glutsee und im Sternenmeer.' : 'Gezählt wird alles, was du je gesammelt hast – auch Marken, die du schon fürs Irrlicht ausgegeben hast. Der Nebelfahrer kommt nachts und während der Nebelnacht.'}</span>`;
    }
    else if (p.level < s.level) action = `<span class="badge lock big">Ab Stufe ${s.level} · du bist Stufe ${p.level}</span>`;
    else action = `${this.costChips(s.cost)}${this.trophyChips(s.trophies)}<button class="btn-brass" data-act="buyship" data-k="${k}" ${this.canShip(s) && this.d.inHarbor() ? '' : 'disabled'}>${GHOSTS.has(k) ? 'Rufen' : 'Kaufen'}</button>`;
    if (s.trophies?.bosskrone && !own && p.level >= s.level) action += `<span class="tagline">Herrscherkronen erbeutest du von den Bossen der Seegebiete – vom Leuchtalgen-Meer bis zum Mahlstrom.</span>`;
    if (s.trophies?.kalmartinte && !own) action += `<span class="tagline">Kalmartinte bekommst du nur vom Tiefenkalmar – er taucht täglich um ${this.localHour(18)} und ${this.localHour(20)} Uhr auf.</span>`;
    // Am Handy gibt es keinen Mauszeiger-Hinweis: Grund für einen gesperrten Knopf ausschreiben
    if (this.small.matches && !active && action.includes('btn-brass')) {
      if (!this.d.inHarbor()) action += `<span class="tagline">Kaufen und Wechseln geht nur im sicheren Hafen (${zone().port}).</span>`;
      else if (!own && action.includes('cchip short')) action += '<span class="tagline">Rot umrandet: Davon hast du noch zu wenig.</span>';
    }
    const row = (label: string, v: number, c: number, max: number, show: string, inv = false) => {
      const diff = inv ? c - v : v - c;
      return `<li><span>${label}</span><div class="cbar"><i style="width:${Math.min(100, (v / max) * 100)}%"></i><em style="left:${Math.min(100, (c / max) * 100)}%"></em></div><b>${show}</b>${!active && diff ? `<small class="${diff > 0 ? 'up' : 'dn'}">${diff > 0 ? '▲' : '▼'}</small>` : '<small></small>'}</li>`;
    };
    return `<div class="showcase card ${GHOSTS.has(k) ? 'ghost' : s.album ? 'shinyship' : ''}">
      <div class="sc-stage"><div class="prev-slot" data-ship="${k}">${shipProfile(k, SAILS[p.sail], true)}</div><span class="hero-hint">Ziehen zum Drehen</span></div>
      <div class="sc-info">
        <span class="kicker">${s.role}</span><h3>${s.name}</h3><p class="desc">${s.desc}</p>
        <ul class="cmp-list">
          ${row('Rumpf', s.hp, cur.hp, s.hp > 7000 || cur.hp > 7000 ? 45000 : 7000, fmt(s.hp))}
          ${row('Tempo', s.speed, cur.speed, 29, `${s.speed} kn`)}
          ${row('Feuerkraft', s.dmg, cur.dmg, s.dmg > 2.2 || cur.dmg > 2.2 ? 8 : 2.2, `×${s.dmg}`)}
          ${row('Panzerung', s.armor, cur.armor, 0.42, `${Math.round(s.armor * 100)} %`)}
          ${row('Kojen', s.slots, cur.slots, 12, String(s.slots))}
        </ul>
        <div class="sc-act">${action}</div>
      </div>
    </div>`;
  }

  // --- Waffenkammer --------------------------------------------------------------
  private vWaffen() {
    const st = computeStats(this.p);
    const live = (label: string, v: string) => `<div class="live"><span>${label}</span><b>${v}</b></div>`;
    return `${this.banner('waffen', 'Waffenkammer', 'Mehr Wucht, schneller laden, weiter schiessen – und die Harpune schärfen.')}
      <div class="arm-hero tafel card">
        <div class="arm-art">${iconUp('cannons')}</div>
        <div class="lives">${live('Schaden pro Eisenkugel', big(34 * st.dmgMul))}${live('Breitseite (3 Kugeln)', big(34 * 3 * st.dmgMul))}${live('Nachladen', `${st.reload.toFixed(2)} s`)}${live('Reichweite', `${st.range} m`)}${live('Volltreffer', `${Math.round(st.crit * 100)} %`)}</div>
      </div>
      <h4 class="sub">Breitseite</h4>
      <div class="stack">${(['cannons', 'reload', 'range', 'powder', 'critDmg', 'tesla'] as UpKey[]).map((k) => this.upCard(k)).join('')}</div>
      <div class="arm-hero tafel card">
        <div class="arm-art">${iconUp('harpoonDmg')}</div>
        <div class="lives">${live('Harpune gegen Wesen', big(120 * st.harpoonMul))}${live('gegen Schiffe', big(55 * st.harpoonMul))}${live('Haltezeit', `${st.harpoonHold.toFixed(1)} s`)}${live('Abklingzeit', `${st.harpoonCd.toFixed(1)} s`)}</div>
      </div>
      <h4 class="sub">Harpune</h4>
      <div class="stack">${(['harpoonDmg', 'harpoonHold', 'harpoonCd'] as UpKey[]).map((k) => this.upCard(k)).join('')}</div>`;
  }

  // --- Labor -----------------------------------------------------------------------
  private vLabor() {
    const p = this.p;
    const flasks = `<svg viewBox="0 0 220 120" class="lab-art"><defs><linearGradient id="lb1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fffb0"/><stop offset="1" stop-color="#1fa860"/></linearGradient><linearGradient id="lb2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd27a"/><stop offset="1" stop-color="#e0702a"/></linearGradient><linearGradient id="lb3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe8ff"/><stop offset="1" stop-color="#3a8fc8"/></linearGradient></defs>
      <path d="M10 112 H210" stroke="#d6b26a" stroke-width="3"/>
      <path d="M40 20 H56 M44 20 V46 L24 96 Q22 108 34 108 H66 Q78 108 76 96 L56 46 V20" fill="#dff8ff22" stroke="#e8f8ff" stroke-width="2.5"/><path d="M30 84 H70 L76 96 Q78 108 66 108 H34 Q22 108 24 96 Z" fill="url(#lb1)"/>
      <path d="M100 36 H116 M104 36 V60 Q86 66 86 84 Q86 108 108 108 Q130 108 130 84 Q130 66 112 60 V36" fill="#dff8ff22" stroke="#e8f8ff" stroke-width="2.5"/><path d="M88 80 Q108 74 128 80 Q130 106 108 106 Q86 106 88 80 Z" fill="url(#lb2)"/>
      <rect x="150" y="40" width="22" height="68" rx="8" fill="#dff8ff22" stroke="#e8f8ff" stroke-width="2.5"/><rect x="152" y="70" width="18" height="36" rx="6" fill="url(#lb3)"/><rect x="180" y="50" width="18" height="58" rx="7" fill="#dff8ff22" stroke="#e8f8ff" stroke-width="2.5"/><rect x="182" y="84" width="14" height="22" rx="5" fill="url(#lb1)"/>
      <circle cx="104" cy="54" r="3" fill="#ffd27a" class="bub"/><circle cx="48" cy="70" r="2.5" fill="#9fffb0" class="bub b2"/><circle cx="160" cy="62" r="2.5" fill="#bfe8ff" class="bub b3"/></svg>`;
    return `<div class="lab-head tafel card">${flasks}<div><h3>Prof. Qs Labor</h3><p>Aus Rohstoffen wird Munition. Jede Kugel hat ihre Chemie – wer will, liest nach, warum sie wirkt.</p>
      <p class="hint-s">Pro Herstellung entstehen ${craftBatch(p, 'fire')} Kugeln${p.crew.includes('lina') ? ' (Dr. Kolben hilft mit)' : ''}${p.crew.includes('selma') ? ' – Selma zaubert eine dazu' : ''}.</p></div></div>
      <div class="grid ammo-grid">${AMMO_ORDER.map((k) => {
        const d = AMMO_DEFS[k], done = p.research[k];
        const rc = researchCost(p, k), lv = d.research.level ?? 1, lvOk = p.level >= lv;
        let act = '';
        if (k === 'iron') act = '<span class="badge on">Immer an Bord</span>';
        else if (done) act = `${this.costChips(d.recipe)}<button class="btn-brass" data-act="craft" data-k="${k}" ${this.can(d.recipe) && this.d.inHarbor() ? '' : 'disabled'}>${craftBatch(p, k)} herstellen</button>`;
        else if (!lvOk) act = `<span class="badge lock">Ab Stufe ${lv}</span>`;
        else act = `${this.costChips(rc)}<button class="btn-brass" data-act="research" data-k="${k}" ${this.can(rc) && this.d.inHarbor() ? '' : 'disabled'}>Erforschen</button>`;
        return `<div class="ammo card ${done ? '' : 'undone'}">
          <div class="ammo-top"><div class="ammo-ic">${iconAmmo(k)}</div><div><h4>${d.name}</h4><p class="eff">${d.effect}</p><p class="own">${k === 'iron' ? '∞' : fmt(p.ammo[k])} an Bord · Taste ${AMMO_ORDER.indexOf(k) + 1}</p></div></div>
          <p>${d.desc}</p>
          <details><summary>Warum funktioniert das?</summary><p>${d.why}</p></details>
          <div class="ammo-act">${act}</div></div>`;
      }).join('')}
      </div>
      ${this.head('Mörser', p.level >= MORTAR_LEVEL ? 'Bomben fliegen im hohen Bogen und treffen alles im Umkreis. Werfen mit G, wählen mit 7 bis 0 – Ziel ist der nächste Gegner vor dir.' : `Ab Stufe ${MORTAR_LEVEL} baut dir die Werft einen Mörser an Deck.`)}
      <div class="grid ammo-grid bombs">${BOMB_ORDER.map((k, i) => {
        const d = BOMB_DEFS[k], done = p.bombResearch[k], rc = bombResearchCost(p, k), lv = Math.max(MORTAR_LEVEL, d.research.level ?? 1), lvOk = p.level >= lv;
        const act = done ? `${this.costChips(d.recipe)}<button class="btn-brass" data-act="bcraft" data-k="${k}" ${this.can(d.recipe) && this.d.inHarbor() && lvOk ? '' : 'disabled'}>${bombBatch(p, k)} füllen</button>`
          : !lvOk ? `<span class="badge lock">Ab Stufe ${lv}</span>`
          : `${this.costChips(rc)}<button class="btn-brass" data-act="bresearch" data-k="${k}" ${this.can(rc) && this.d.inHarbor() ? '' : 'disabled'}>Erforschen</button>`;
        return `<div class="ammo bomb card ${done && lvOk ? '' : 'undone'}" style="--bc:${d.color}">
          <div class="ammo-top"><div class="ammo-ic">${iconBomb(k)}</div><div><h4>${d.name}</h4><p class="eff">${d.effect} · ${d.radius} m</p><p class="own">${fmt(p.bombs[k])} an Bord · Taste ${['7', '8', '9', '0'][i]}</p></div></div>
          <p>${d.desc}</p>
          <div class="formula">${d.formula}</div>
          <details><summary>Warum funktioniert das?</summary><p>${d.why}</p></details>
          <div class="ammo-act">${act}</div></div>`;
      }).join('')}</div>`;
  }

  // --- Crew -----------------------------------------------------------------------
  /** freigeschaltet? (legendäre Crew braucht ein Album oder Sammelstücke) */
  private crewOpen(c: CrewDef) {
    const u = c.unlock;
    if (u?.album && !setClaimed(this.p, u.album as ItemGroup)) return false;
    if (u?.item && count(this.p, u.item) < (u.n ?? 1)) return false;
    return this.p.level >= (c.level ?? 1);
  }
  /** Album-Crew kommt umsonst (sie ist die Belohnung) */
  private crewCost(c: CrewDef): Cost { return c.unlock?.album ? {} : { gold: c.cost, ...(c.glimmer ? { glimmer: c.glimmer } : {}) }; }
  private mateCard(c: CrewDef, hired: boolean) {
    const p = this.p, rar = c.rarity ?? 'gewöhnlich', cls = RAR_CLS[rar];
    const head = `${portrait(c.seed, c.role, rar)}<div><span class="rar-chip r-${cls}" style="--rc:${RAR_COL[rar]}">${rar}</span><h4>${c.name} <span>«${c.nick}»</span></h4><p class="role">${c.role}</p><p class="bonus">${c.bonus}</p><p class="quote">«${c.quote}»</p>`;
    if (hired) return `<div class="mate card hired m-${cls}">${head}<button class="btn-ghost" data-act="dismiss" data-k="${c.id}">Entlassen</button></div></div>`;
    const u = c.unlock, lvOk = p.level >= (c.level ?? 1);
    let foot: string;
    if (u && !this.crewOpen(c) && (u.album ? !setClaimed(p, u.album as ItemGroup) : count(p, u.item!) < (u.n ?? 1))) {
      const have = u.item ? count(p, u.item) : SETS.find((x) => x.id === u.album) ? itemsOf(u.album as ItemGroup).filter((it) => count(p, it.id) > 0).length : 0;
      const need = u.item ? (u.n ?? 1) : itemsOf(u.album as ItemGroup).length;
      foot = `<div class="unlock"><small>Freischalten: ${u.text}</small><div class="need-bar"><span><i style="width:${Math.min(100, (have / need) * 100)}%"></i></span><b>${fmt(Math.min(have, need))} / ${fmt(need)}</b></div></div>`;
    } else if (!lvOk) foot = `<span class="badge lock">Ab Stufe ${c.level}</span>`;
    else {
      const cost = this.crewCost(c), slotsFull = p.crew.length >= crewSlots(p);
      const ok = !slotsFull && this.can(cost) && this.d.inHarbor();
      foot = `<div class="mate-buy">${Object.keys(cost).length ? this.costChips(cost) : '<span class="badge on">Album-Belohnung · gratis</span>'}<button class="btn-brass" data-act="hire" data-k="${c.id}" ${ok ? '' : 'disabled'} ${slotsFull ? 'title="Keine freie Koje"' : ''}>Anheuern</button></div>`;
    }
    return `<div class="mate card m-${cls} ${u && !this.crewOpen(c) ? 'sealed' : ''}">${head}${foot}</div></div>`;
  }
  private vCrew() {
    const p = this.p, slots = crewSlots(p);
    const hired = p.crew.map((id) => CREW.find((c) => c.id === id)!).filter(Boolean);
    const free = CREW.filter((c) => !p.crew.includes(c.id));
    const byRar = (r: Rarity) => free.filter((c) => (c.rarity ?? 'gewöhnlich') === r);
    const RAR_TXT: Record<Rarity, string> = { 'gewöhnlich': 'Matrosen am Tresen – bezahlbar und zuverlässig.', selten: 'Fachleute mit Erfahrung. Sie kommen erst, wenn du dir einen Namen gemacht hast.', episch: 'Gesuchte Spezialisten – kosten Gold und Glimmer.', 'legendär': 'Man kann sie nicht kaufen. Man muss sie beeindrucken.' };
    return `${this.banner('crew', 'Deine Crew', `${hired.length} von ${slots} Kojen besetzt – grössere Schiffe haben mehr Platz.`, `<div class="vban-chips">${Array.from({ length: slots }, (_, i) => `<i class="bunk ${i < hired.length ? 'on' : ''}"></i>`).join('')}</div>`)}
      <div class="grid crew-grid">${hired.map((c) => this.mateCard(c, true)).join('')}
        ${Array.from({ length: Math.max(0, slots - hired.length) }, () => `<div class="mate card empty"><div class="empty-port">+</div><div><h4>Freie Koje</h4><p>Heuere in der Kneipe jemanden an.</p></div></div>`).join('')}
      </div>
      <div class="tavern tafel card">
        <div class="tav-sign"><svg viewBox="0 0 64 64"><path d="M14 10 H50 M18 10 V20 M46 10 V20" stroke="#d6b26a" stroke-width="3"/><rect x="10" y="20" width="44" height="30" rx="5" fill="#5a3a24" stroke="#d6b26a" stroke-width="2.5"/><path d="M32 26 V42 M24 30 H40 M22 38 Q32 48 42 38" stroke="#e8c878" stroke-width="2.5" fill="none" stroke-linecap="round"/></svg></div>
        <div><h3>Hafenkneipe «Zum rostigen Anker»</h3><p>Wer hier sitzt, sucht eine Koje. Jede Person bringt einen eigenen Bonus mit – je seltener, desto stärker.</p></div>
      </div>
      ${RAR_ORDER.filter((r) => byRar(r).length).map((r) => `<h4 class="sub rar-h" style="--rc:${RAR_COL[r]}"><span>${r}</span><small>${RAR_TXT[r]}</small></h4>
        <div class="grid crew-grid">${byRar(r).map((c) => this.mateCard(c, false)).join('')}</div>`).join('')}`;
  }

  // --- Gilde --------------------------------------------------------------------
  private ownCrestPreview() { const d = this.guildDraft; return crest(d.color, d.color2, d.symbol); }
  private vGilde() {
    const p = this.p, g = this.guildInfo();
    const note = '<p class="sample-note">Bis zum Mehrspieler (Meilenstein 3) sind die anderen Gilden, Mitglieder und der Chat Beispiele. Boni und Gildenauftrag wirken schon echt.</p>';
    if (g) {
      const def = GUILDS.find((x) => x.id === p.guild);
      const perk = def ? def.bonus : '+3 % Gold';
      const gqTarget = 25;
      return `<section class="ghome tafel card" style="--gc:${g.color};--gc2:${g.color2}">
          <div class="ghome-crest">${crest(g.color, g.color2, g.symbol)}</div>
          <div><span class="kicker">Deine Gilde</span><h3>${g.name} <span class="gtag">[${g.tag}]</span></h3>
            <p>${def ? def.desc : 'Frisch gegründet – die ersten Kapitäne werden bald anklopfen.'}</p>
            <div class="gperks"><span class="badge on">Gildenbonus: ${perk}</span>${def ? `<span class="badge">${def.focus}</span><span class="badge">Stufe ${def.level}</span>` : '<span class="badge">Gründer</span>'}</div></div>
        </section>
        <div class="grid g2">
          <div class="card gquest"><h4>Gildenauftrag der Woche</h4><p>Besiegt gemeinsam ${gqTarget} Gegner. Dein Beitrag zählt ab sofort.</p>
            <div class="stat-b big"><i style="width:${Math.min(100, (p.gq / gqTarget) * 100)}%"></i></div><p class="hint-s">${Math.min(p.gq, gqTarget)} / ${gqTarget} – Belohnung: 300 Gold für alle</p></div>
          <div class="card gmembers"><h4>Mitglieder</h4><ul>${[['Du', 'Kapitän', 1] as const, ...MEMBERS].slice(0, def ? 8 : 1).map(([n, r, on]) => `<li><span class="dot ${on ? 'ok' : 'off'}"></span><b>${n}</b><small>${r}</small></li>`).join('')}</ul></div>
          <div class="card gchat"><h4>Gilden-Chat</h4>${def ? CHAT.map(([n, t]) => `<p><b>${n}:</b> ${t}</p>`).join('') : '<p class="hint-s">Noch still hier.</p>'}</div>
        </div>
        ${note}<button class="btn-ghost danger" data-act="leave">Gilde verlassen</button>`;
    }
    const d = this.guildDraft;
    return `${this.banner('gilde', 'Gilden', 'Gemeinsam auf Jagd, Konvois fahren, Häfen verteidigen. Jede Gilde bringt einen Bonus.')}
      <div class="grid guilds">${GUILDS.map((x) => `<div class="guild card" style="--gc:${x.color};--gc2:${x.color2}">
          <div class="g-crest">${crest(x.color, x.color2, x.symbol)}</div>
          <h4>${x.name} <span class="gtag">[${x.tag}]</span></h4><p class="role">${x.focus}</p><p class="desc">${x.desc}</p>
          <ul class="mini"><li><span>Mitglieder</span><b>${x.members}/${x.cap}</b></li><li><span>Stufe</span><b>${x.level}</b></li><li><span>Bonus</span><b>${x.bonus}</b></li></ul>
          ${p.level >= x.minLevel ? `<button class="btn-brass" data-act="join" data-k="${x.id}">Beitreten</button>` : `<span class="badge lock">Ab Stufe ${x.minLevel}</span>`}
        </div>`).join('')}</div>
      ${this.head('Eigene Gilde gründen', 'Name, Kürzel, Wappen – die Gründung kostet 1000 Gold und bringt +3 % Gold.')}
      <div class="gcreate card">
        <div class="gc-prev" id="gPreview">${this.ownCrestPreview()}</div>
        <div class="gc-form">
          <label>Name<input id="gName" maxlength="28" placeholder="z. B. Die Glimmerjäger" value="${d.name.replace(/"/g, '&quot;')}"></label>
          <label>Kürzel<input id="gTag" maxlength="4" placeholder="GJ" value="${d.tag.replace(/"/g, '&quot;')}"></label>
          <div class="gc-row"><span>Feld</span>${COLORS.map((c) => `<button class="sw ${d.color === c ? 'on' : ''}" style="background:${c}" data-act="gcolor" data-k="${c}" aria-label="Farbe ${c}"></button>`).join('')}</div>
          <div class="gc-row"><span>Zeichen</span>${COLORS2.map((c) => `<button class="sw ${d.color2 === c ? 'on' : ''}" style="background:${c}" data-act="gcolor2" data-k="${c}" aria-label="Farbe ${c}"></button>`).join('')}</div>
          <div class="gc-row syms">${SYMS.map((s) => `<button class="sym ${d.symbol === s ? 'on' : ''}" data-act="gsym" data-k="${s}" aria-label="${s}"><svg viewBox="0 0 120 136">${crest('#1a3a4a', '#f4ead2', s).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg></button>`).join('')}</div>
          <div class="gc-buy">${this.costChips({ gold: 1000 })}<button class="btn-brass" data-act="gcreate">Gilde gründen</button></div>
        </div>
      </div>${note}`;
  }

  // --- Bestiarium ------------------------------------------------------------------
  private vBestiarium() {
    const p = this.p;
    const known = BEASTS.filter((b) => p.kills[b.kind as 'jelly'] > 0).length + ((p.stats.ghosts ?? 0) > 0 ? 1 : 0) + (p.kills.kraken > 0 ? 1 : 0);
    return `${this.banner('bestiarium', 'Bestiarium', 'Je öfter du ein Wesen besiegst, desto mehr verrät es. Ab 10 Siegen kennst du es so gut, dass du +5 % Schaden machst.', `<div class="vban-chips"><span class="badge">${known} von ${BEASTS.length + 2} Wesen entdeckt</span><span class="badge">${Object.values(LEGENDS).filter((l) => count(p, l.trophy) > 0).length} von ${Object.keys(LEGENDS).length} Legenden</span></div>`)}
      <div class="grid beasts">${BEASTS.map((b) => {
        const n = p.kills[b.kind as 'jelly'], tier = bestiaryTier(n);
        const row = (need: number, label: string, text: string) => `<li class="${tier >= need ? 'open' : ''}"><span>${label}</span><p>${tier >= need ? text : `Nach ${[0, 1, 5, 10][need]} Sieg${need > 1 ? 'en' : ''} sichtbar`}</p></li>`;
        return `<div class="beast card ${tier ? '' : 'unknown'}">
          <div class="beast-art">${monster(b.kind, tier === 0)}</div>
          <div class="beast-top"><h4>${tier ? b.name : 'Unbekanntes Wesen'}</h4><span class="badge">${n} besiegt</span></div>
          <p class="role">Stufe ${b.level} · ${b.zone}</p>
          <div class="stat-b"><i style="width:${Math.min(100, (n / 10) * 100)}%"></i></div>
          <ul class="lore">${row(1, 'Verhalten', b.t1)}${row(2, 'Schwäche', b.t2)}${row(3, 'Wissenschaft', b.t3)}</ul>
          ${tier >= 3 ? '<span class="badge on">Kenner: +5 % Schaden</span>' : ''}
        </div>`;
      }).join('')}
      ${this.ghostCard()}
      ${this.krakenCard()}
      </div>
      ${this.head('Legenden der Tiefe', 'In den äusseren Ringen jedes Seegebiets lebt eine Legende – immer nur eine zur selben Zeit. Wenn sie auftaucht, hört man es im Hafen.')}
      <div class="grid legends">${Object.values(LEGENDS).map((l) => {
        const n = count(p, l.trophy), zn = WORLD_ZONES[l.zone as 'bucht'];
        return `<div class="legend card ${n ? '' : 'unknown'}" style="--lg:${l.glow}">
          <div class="leg-ic">${iconTrophy(l.trophy)}</div>
          <div><span class="kicker">${zn?.name ?? l.zone} · äussere Ringe</span><h4>${n ? l.name : '???'}</h4>
          <p>${n ? l.lore : 'Fischer erzählen von einem leuchtenden Schatten weit draussen. Niemand hat ihn je nah gesehen.'}</p>
          <span class="badge ${n ? 'on' : 'lock'}">${n ? `${n}× besiegt` : 'Noch nie besiegt'}</span></div></div>`;
      }).join('')}</div>`;
  }

  /** Nebelfahrer im Bestiarium: Wissen wächst mit jedem versenkten Geisterschiff */
  private ghostCard() {
    const p = this.p, n = p.stats.ghosts ?? 0, tier = bestiaryTier(n * 5);
    const row = (need: number, label: string, text: string, hint: string) => `<li class="${tier >= need ? 'open' : ''}"><span>${label}</span><p>${tier >= need ? text : hint}</p></li>`;
    return `<div class="beast card ghostb ${n ? '' : 'unknown'}">
      <div class="beast-art" data-thumb="irrlicht"></div>
      <div class="beast-top"><h4>${n ? 'Nebelfahrer' : 'Ein Schatten im Nebel'}</h4><span class="badge event">${n} versenkt</span></div>
      <p class="role">Stufe 6 · nur nachts · selten</p>
      <div class="stat-b"><i style="width:${Math.min(100, (n / 2) * 100)}%"></i></div>
      <ul class="lore">${row(1, 'Verhalten', 'Gleitet lautlos durch die Nacht und feuert schnellere Breitseiten als jeder Plünderer. Bei Tagesanbruch löst er sich auf.', 'Nach dem ersten versenkten Nebelfahrer sichtbar')}
        ${row(3, 'Wissenschaft', 'Irrlichter gibt es wirklich: Über Sümpfen entstehen Phosphan (PH₃) und Diphosphan (P₂H₄). Diphosphan entzündet sich an der Luft von selbst und steckt das Phosphan an – ein kaltes, flackerndes Licht.', 'Nach zwei versenkten Nebelfahrern sichtbar')}</ul>
      <span class="badge">Nebelmarken: ${p.trophies.nebelmarke ?? 0} / 10</span>
    </div>`;
  }

  /** Tiefenkalmar: Weltboss aus dem Event */
  private krakenCard() {
    const p = this.p, n = p.kills.kraken ?? 0;
    return `<div class="beast card ${n ? 'krakenb' : 'locked'}">
      <div class="beast-art">${monster('kraken', n === 0)}</div>
      <div class="beast-top"><h4>${n ? 'Tiefenkalmar' : '???'}</h4><span class="badge event">${n} besiegt</span></div>
      <p class="role">Stufe 14 · Weltboss · Event täglich ${this.localHour(18)} und ${this.localHour(20)} Uhr</p>
      <ul class="lore"><li class="${n ? 'open' : ''}"><span>Verhalten</span><p>${n ? 'Taucht nur während seines Events auf. Spuckt Tinte (bremst und blendet) und schlägt mit acht Armen auf alles in seiner Nähe. Allein kaum zu schaffen – ruft Freunde.' : 'Nach dem ersten Sieg sichtbar'}</p></li>
        <li class="${n ? 'open' : ''}"><span>Wissenschaft</span><p>${n ? 'Riesenkalmare haben die grössten Augen im Tierreich – bis 27 cm. Ihr Blut ist blau: Hämocyanin transportiert Sauerstoff mit Kupfer statt Eisen.' : 'Nach dem ersten Sieg sichtbar'}</p></li></ul>
      <span class="badge">Kalmartinte: ${count(p, 'kalmartinte')} gesammelt</span>
    </div>`;
  }
  /** Uhrzeit (lokal) eines UTC-Zeitpunkts heute */
  private localHour(utcHour: number) {
    const d = new Date(); d.setUTCHours(utcHour, 0, 0, 0);
    return d.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
  }

  // --- Seekarte & Events -----------------------------------------------------------
  private vKarte() {
    const p = this.p, now = Date.now();
    const cur = activeEvents(now).filter((r) => r.def.id !== 'flutfest')[0], nx = upcomingEvents(now, 2).find((r) => r.start > now)!;
    return `${this.banner('karte', 'Seekarte', 'Die Welt nach der Grossen Flut. Neue Zonen öffnen sich mit deiner Stufe und den nächsten Meilensteinen.')}
      <div class="wchart card">${worldChart(ZONES.map((z) => ({ ...z, open: p.level >= z.level })))}</div>
      <div class="grid zones">${ZONES.map((z) => {
        // Kartenbereich → bereisbares Seegebiet (Ankerstadt und Startbucht liegen auf derselben Karte)
        const world = z.id === 'anker' || z.id === 'delta' ? 'bucht' : z.id;
        const here = world === this.d.zoneId;
        const open = !!world && p.level >= z.level;
        const act = here ? '<span class="badge on">Du bist hier</span>'
          : open ? `<button class="btn-brass" data-act="travel" data-k="${world}">Segel setzen</button>`
          : `<span class="badge lock">Ab Stufe ${z.level}</span>`;
        return `<div class="zone card ${open ? '' : 'locked'} ${here ? 'here' : ''}" style="--zc:${z.color}">
          <div class="zone-top"><h4>${z.name}</h4><span class="badge ${open ? 'on' : 'lock'}">${open ? z.danger : `Ab Stufe ${z.level}`}</span></div>
          <dl><dt>PvP</dt><dd>${z.pvp}</dd><dt>Gegner</dt><dd>${z.foes}</dd><dt>Chemie</dt><dd>${z.chem}</dd>${WORLD_ZONES[world as 'bucht']?.outposts.length ? `<dt>Sicher</dt><dd>${z.id === 'anker' ? 'Ganzer Hafen' : `Ankerplatz + ${WORLD_ZONES[world as 'bucht'].outposts.length} Aussenposten`}</dd>` : ''}</dl>
          <div class="zone-act">${act}</div></div>`;
      }).join('')}</div>
      <button class="evlink tafel card" data-act="gotab" data-k="events" style="--ec:${(cur ?? nx).def.color}">
        <span class="ev-ic">${iconEvent((cur ?? nx).def.id, (cur ?? nx).def.color)}</span>
        <span><span class="kicker">${cur ? `Jetzt · noch ${fmtLeft(cur.end - now)}` : `Nächstes Event in ${fmtLeft(nx.start - now)}`}</span><b>${(cur ?? nx).def.name}</b><small>${(cur ?? nx).def.short}</small></span>
        <span class="btn-ghost">Kalender</span>
      </button>`;
  }

  // --- Sammelalbum -----------------------------------------------------------------
  /** Legenden bleiben namenlos, bis man das erste Stück hat */
  private itemName(it: (typeof ITEMS)[string]) { return count(this.p, it.id) || it.group !== 'legenden' ? it.name : '???'; }
  private albDetail(sel: (typeof ITEMS)[string]) {
    const p = this.p, n = count(p, sel.id);
    return `<aside class="alb-detail card g-${sel.group}">
      <div class="hd-a"><div class="hd-icon">${n ? iconTrophy(sel.id) : `<div class="unk">${iconTrophy(sel.id)}</div>`}</div>
      <div class="hd-t"><h3 ${longest(sel.name)}>${this.itemName(sel)}</h3><p class="hd-n">${fmt(n)}× gesammelt · ${fmt(p.trophies[sel.id] ?? 0)} im Laderaum</p></div></div>
      <div class="hd-b"><p>${sel.desc}</p><dl><dt>Fundort</dt><dd>${sel.from}</dd></dl></div>
      <ul class="alb-tiers">${sel.tiers.map((t, k) => { const r = tierReward(sel, k); return `<li class="${n >= t ? 'got' : ''}">${medal(MEDAL[k], n >= t, ['●', '✦', '★'][k])}<span><b>${fmt(t)}×</b><small>+${fmt(r.gold)} Gold · +${r.glimmer} Glimmer</small></span>${tierClaimed(p, sel.id, k) ? '<i>✓</i>' : n >= t ? `<button class="btn-brass sm" data-act="aclaim" data-k="${sel.id}:${k}">Abholen</button>` : `<em>${fmt(Math.min(n, t))}/${fmt(t)}</em>`}</li>`; }).join('')}</ul>
      ${sel.science ? `<div class="chem"><span>Wissenschaft</span><p>${n ? sel.science : 'Sammle das Stück einmal, um mehr zu erfahren.'}</p></div>` : ''}
    </aside>`;
  }
  private vSammlung() {
    const p = this.p, ap = albumProgress(p), now = count(p, 'nebelmarke');
    const sel = ITEMS[this.sel ?? ''] ?? null;
    const miles: [ShipKey, number, number, string][] = [
      ['irrlicht', p.ships.includes('irrlicht') ? 10 : Math.min(10, p.trophies.nebelmarke ?? 0), 10, '10 Nebelmarken im Laderaum'],
      ['nebelgaleone', now, 100, '100 Nebelmarken gesammelt'],
      ['nebelkaiserin', now, 1000, '1000 Nebelmarken gesammelt'],
    ];
    const medalRow = (id: string) => {
      const it = ITEMS[id], n = count(p, id);
      return it.tiers.map((t, k) => {
        const got = n >= t, cl = tierClaimed(p, id, k);
        return got && !cl ? `<button class="alb-med can t-${MEDAL[k]}" data-act="aclaim" data-k="${id}:${k}" title="${['Bronze', 'Silber', 'Gold'][k]}-Medaille abholen: +${fmt(tierReward(it, k).gold)} Gold, +${tierReward(it, k).glimmer} Glimmer">${medal(MEDAL[k], true, ['●', '✦', '★'][k])}</button>`
          : `<span class="alb-med ${got ? 'got' : ''} t-${MEDAL[k]}" title="${['Bronze', 'Silber', 'Gold'][k]}: ${fmt(t)}×">${medal(MEDAL[k], got, ['●', '✦', '★'][k])}</span>`;
      }).join('');
    };
    const detail = sel && !this.small.matches ? this.albDetail(sel) : '';
    return `${this.banner('sammlung', 'Sammelalbum', 'Alles, was du je erbeutet hast, landet hier – auch Stücke, die du schon verbaut hast. Jedes Stück hat drei Medaillen, jedes volle Set eine grosse Belohnung.',
      `<div class="vban-chips"><span class="badge">${ap.found} / ${ap.total} Stücke</span><span class="badge">${ap.medals} / ${ap.medalsTotal} Medaillen</span><span class="badge">${SETS.filter((x) => setClaimed(p, x.id)).length} / ${SETS.length} Sets</span></div>`)}
      ${this.head('Nebelflotte', 'Der Nebelfahrer lässt Nebelmarken fallen. Wer genug sammelt, ruft immer grössere Geisterschiffe.')}
      <div class="grid miles">${miles.map(([k, n, need, txt]) => {
        const own = p.ships.includes(k), ok = n >= need;
        return `<button class="mile card ghost ${own ? 'own' : ok ? 'ready' : ''}" data-act="goship" data-k="${k}">
          <div class="mile-art" data-thumb="${k}">${shipProfile(k, SAILS[p.sail], own)}</div>
          <span class="mile-t"><b>${SHIPS[k].name}</b><small>${txt}</small></span>
          <span class="need-bar"><span><i style="width:${Math.min(100, (n / need) * 100)}%"></i></span><b>${own ? 'Am Steg' : `${fmt(Math.min(n, need))} / ${fmt(need)}`}</b></span>
        </button>`;
      }).join('')}</div>
      <div class="album ${detail ? 'has-detail' : ''}"><div class="alb-sets">${SETS.map((set) => {
        const items = itemsOf(set.id), have = items.filter((it) => count(p, it.id) > 0).length, done = setDone(p, set.id), cl = setClaimed(p, set.id);
        return `<section class="alb-set card g-${set.id} ${cl ? 'claimed' : done ? 'done' : ''}">
          <header><div><h4>${set.name}</h4><p>${set.desc}</p></div><span class="alb-cnt">${have}/${items.length}</span></header>
          <div class="alb-items">${items.map((it) => {
            const n = count(p, it.id), hidden = !n && it.group === 'legenden';
            const cls = n ? '' : 'missing';
            return `<div class="alb-item ${cls} ${this.sel === it.id ? 'sel' : ''}"><button class="alb-ic" data-act="item" data-k="${it.id}" title="${hidden ? '???' : it.name}">${n ? iconTrophy(it.id) : `<span class="unk">${iconTrophy(it.id)}</span>`}${n ? `<i class="alb-n">${fmt(n)}</i>` : ''}</button>
              <b>${hidden ? '???' : it.name}</b><span class="alb-meds">${medalRow(it.id)}</span></div>`;
          }).join('')}</div>
          <footer><span class="alb-rw"><small>Belohnung</small>${set.reward.text}</span>${cl ? '<span class="badge on">Abgeholt</span>' : done ? `<button class="btn-brass" data-act="sclaim" data-k="${set.id}">Set einlösen</button>` : `<span class="need-bar sm"><span><i style="width:${(have / items.length) * 100}%"></i></span></span>`}</footer>
        </section>`;
      }).join('')}</div>${detail}</div>
      <p class="sample-note">Schillernde Wesen (etwa 1 von 70) leuchten in Regenbogenfarben und lassen eigene Trophäen fallen. Legenden leben nur in den äusseren Ringen. Relikte findest du beim Durchsuchen von Orten und in Schatzkisten.</p>`;
  }

  // --- Events ---------------------------------------------------------------------------
  /** Ruhm: PvP-Rang, Statistik, Rangleiter mit Segeln, Rangliste der Fahrt, Regeln */
  private vRuhm() {
    const P = this.p.pvp, ri = rankOf(P.ruhm), rk = RANKS[ri], nx = RANKS[ri + 1];
    const b = this.d.pvpBoard?.() ?? { online: false, room: 0, rows: [] };
    const now = Date.now(), gf = upcomingEvents(now, 24).find((r) => r.def.id === 'goldflotte');
    const gfOn = gf && gf.start <= now;
    const pct = nx ? Math.min(100, ((P.ruhm - rk.ruhm) / (nx.ruhm - rk.ruhm)) * 100) : 100;
    const stat = (n: number | string, l: string) => `<div class="rh-stat"><b>${typeof n === 'number' ? fmt(n) : n}</b><small>${l}</small></div>`;
    const kd = P.deaths ? (P.kills / P.deaths).toFixed(2) : P.kills ? '∞' : '–';
    return `${this.banner('ruhm', 'Ruhm & Kopfgeld', 'Seegefechte gegen andere Kapitäne. Ruhm sinkt nie – jeder Rang bringt ein eigenes Segel.',
      `<div class="vban-chips"><span class="badge ${b.online ? 'on' : ''}">${b.online ? `Online · Raum ${b.room}` : 'Nur im Mehrspieler'}</span><span class="badge">PvP ab Stufe 3, nicht im Hafen</span></div>`)}
      <section class="card rh-hero tafel" style="--rc:${rk.color}">
        <div class="rh-emb">${iconRank(ri, rk.color)}</div>
        <div class="rh-main"><span class="kicker">Dein Rang</span><h3>${rk.name}</h3>
          <div class="need-bar"><span><i style="width:${pct}%"></i></span><b>${fmt(P.ruhm)} Ruhm</b></div>
          <p>${nx ? `Noch <b>${fmt(nx.ruhm - P.ruhm)} Ruhm</b> bis <b>${nx.name}</b>${nx.sail ? ` – Belohnung: Segel «${SAILS[nx.sail]?.name}»` : ''}.` : 'Höchster Rang erreicht. Die Meere kennen deinen Namen.'}</p></div>
      </section>
      <div class="rh-stats">${stat(P.kills, 'Versenkt')}${stat(P.deaths, 'Gesunken')}${stat(kd, 'Verhältnis')}${stat(P.best, 'Beste Serie')}${stat(P.bounty, 'Kopfgeld (Gold)')}${stat(P.heads, 'Gesuchte erlegt')}${stat(P.revenges, 'Rache genommen')}${stat(P.wrecks + P.chests, 'Wrackgut & Truhen')}</div>
      ${this.head('Rangleiter', 'Ruhm gibt es für jede faire Versenkung: 10 Punkte, +3 für jede Stufe, die der Gegner über dir steht, mehr für Serien, Gesuchte und Rache.')}
      <div class="rh-ladder">${RANKS.map((r, i) => {
        const got = i <= ri, sail = r.sail ? SAILS[r.sail] : null;
        return `<article class="rh-rank card ${got ? 'got' : 'locked'} ${i === ri ? 'cur' : ''}" style="--rc:${r.color}">
          <div class="rh-ic">${iconRank(i, r.color, !got)}</div><h4>${r.name}</h4><small>${i ? `ab ${fmt(r.ruhm)} Ruhm` : 'Start'}</small>
          ${sail ? `<div class="rh-sail"><span class="sail-sw" style="background:linear-gradient(180deg, ${sail.top}, ${sail.bottom})"><i style="background:${sail.stripe}"></i></span><span>Segel «${sail.name}»</span></div>` : '<div class="rh-sail"><span>–</span></div>'}
          ${i === ri ? '<span class="badge on">Aktuell</span>' : got ? '<span class="badge">Erreicht</span>' : ''}</article>`;
      }).join('')}</div>
      ${this.d.topList ? `${this.head('Bestenliste aller Kapitäne', 'Alle Konten auf diesem Server – nach Stufe, dann Ruhm.')}<div class="card rh-board rh-top" data-top><p class="hint-s">Lade Bestenliste …</p></div>` : ''}
      ${b.online && b.rows.length ? `${this.head('Rangliste dieser Fahrt', `Raum ${b.room}. Im Spiel jederzeit mit P.`)}
      <div class="card rh-board"><table><thead><tr><th>Kapitän</th><th>Stufe</th><th>Versenkt</th><th>Gesunken</th><th>Serie</th><th>Kopfgeld</th></tr></thead><tbody>
        ${b.rows.map((r) => `<tr class="${r.mine ? 'me' : ''} ${r.head ? 'wanted' : ''}"><td><b>${r.name.replace(/[&<>"']/g, '')}</b> <small style="--rc:${RANKS[r.rank]?.color}">${RANKS[r.rank]?.name ?? ''}</small></td><td>${r.level}</td><td>${r.kills}</td><td>${r.deaths}</td><td>${r.streak || '–'}</td><td>${r.head ? `${fmt(r.head)} G` : '–'}</td></tr>`).join('')}
      </tbody></table></div>` : ''}
      <div class="rh-cols">
        <section class="card rh-rules"><h4>So läuft ein Seegefecht</h4><ul>
          <li><b>Kopfgeld:</b> Wer einen Kapitän versenkt, bekommt Gold, Erfahrung und Ruhm.</li>
          <li><b>Gesucht:</b> Ab ${WANTED_AT} Versenkungen in Folge sehen dich alle auf der Karte – und auf deinem Kopf liegt Gold, das mit jeder weiteren Versenkung steigt. Wer dich erwischt, kassiert es.</li>
          <li><b>Rache:</b> Wer dich versenkt hat, ist 5 Minuten lang markiert. Erwischst du ihn, gibt es 50 % mehr Kopfgeld.</li>
          <li><b>Wrackgut:</b> Wer versenkt wird, verliert die Hälfte des versunkenen Goldes und 12 % der Ladung an eine treibende Kiste. Wer sie zuerst birgt, behält sie – auch der Verlierer, wenn er schnell ist.</li>
          <li><b>Fairness:</b> Wer einen Kapitän versenkt, der ${GANK_GAP} oder mehr Stufen tiefer steht, bekommt nichts – und der Verlierer verliert kein Wrackgut.</li>
        </ul></section>
        <section class="card rh-gold" style="--ec:${EVENTS.goldflotte.color}">
          <div class="ev-i">${iconEvent('goldflotte', EVENTS.goldflotte.color)}</div>
          <div><span class="kicker">${gfOn ? '<i class="ev-live"></i>Läuft gerade' : gf ? `In ${fmtLeft(gf.start - now)}` : 'Event'}</span><h4>${EVENTS.goldflotte.name}</h4><p>${EVENTS.goldflotte.desc}</p>
          <p class="hint-s">Die Goldgaleone gibt es auch allein – die umkämpfte Schatztruhe nur im Mehrspieler.</p></div>
        </section>
      </div>`;
  }

  private vEvents() {
    const p = this.p, now = Date.now();
    const act = activeEvents(now), up = upcomingEvents(now, 13);
    const day = (ms: number) => new Date(ms).toLocaleDateString('de-CH', { weekday: 'short' });
    const time = (ms: number) => new Date(ms).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
    const mods = (m: Partial<EventMods>) => MOD_TEXT.map(([k, f]) => m[k] !== undefined ? f(m[k] as number) : null).filter(Boolean).map((t) => `<span class="badge">${t}</span>`).join('');
    const cell = this.d.krakenCell?.() ?? null;
    const kr = act.find((r) => r.def.id === 'kalmar');
    const nextKr = up.find((r) => r.def.id === 'kalmar' && r.start > now);
    return `${this.banner('events', 'Events & Weltbosse', 'Alle zwei Stunden beginnt ein Event und läuft eine Stunde – für alle Spieler gleichzeitig. Am Wochenende ist Flutfest.',
      `<div class="vban-chips"><span class="badge">Tiefenkalmar täglich ${this.localHour(18)} und ${this.localHour(20)}</span><span class="badge">Zeiten in deiner Ortszeit</span></div>`)}
      <div class="ev-now">${act.length ? act.map((r) => `<article class="evnow tafel card" style="--ec:${r.def.color}">
          <div class="ev-big">${iconEvent(r.def.id, r.def.color)}</div>
          <div class="ev-body"><span class="kicker"><i class="ev-live"></i>Läuft · noch ${fmtLeft(r.end - now)}</span><h3>${r.def.name}</h3><p>${r.def.desc}</p>
            <div class="ev-mods">${mods(r.def.mods)}</div>
            <details><summary>Die Wissenschaft dahinter</summary><p>${r.def.science}</p></details>
            ${r.def.id === 'kalmar' ? `<div class="ev-act">${cell ? `<span class="badge event big">Gesichtet in Feld ${cell}</span>` : ''}${this.d.goKraken && cell ? '<button class="btn-brass" data-act="gokraken">Kurs auf den Kalmar</button>' : ''}</div>` : ''}
          </div></article>`).join('')
        : `<article class="evnow tafel card idle"><div class="ev-big">${iconEvent(up[0].def.id, up[0].def.color)}</div><div class="ev-body"><span class="kicker">Gerade ruhig</span><h3>Nächstes: ${up[0].def.name}</h3><p>Beginnt in ${fmtLeft(up[0].start - now)} (${time(up[0].start)} Uhr). ${up[0].def.desc}</p></div></article>`}</div>
      <div class="ev-cols">
        <section class="card ev-cal"><h4>Kalender</h4><ol>${up.map((r) => {
          const on = r.start <= now && now < r.end;
          return `<li class="${on ? 'on' : ''} ${r.def.id === 'kalmar' ? 'boss' : ''}" style="--ec:${r.def.color}"><span class="ev-t"><small>${day(r.start)}</small><b>${time(r.start)}</b></span><span class="ev-i">${iconEvent(r.def.id, r.def.color)}</span><span class="ev-n"><b>${r.def.name}</b><small>${r.def.short}</small></span>${on ? '<i class="ev-live"></i>' : ''}</li>`;
        }).join('')}</ol></section>
        <div class="ev-side">
          <section class="card ev-boss tafel">
            <div class="ev-boss-art">${monster('kraken', false)}</div>
            <div><span class="kicker">Weltboss</span><h4>Tiefenkalmar</h4>
              <p>Taucht jeden Tag um ${this.localHour(18)} und ${this.localHour(20)} Uhr in jedem Seegebiet auf – im tiefen Wasser der äusseren Ringe. 22 000 Lebenspunkte, Tintenspucke und Armschläge. Bringt Kalmartinte: 5 Fässer bauen den <b>Kalmarjäger</b>, 3 holen <b>Ada Kalmarbann</b> in die Kneipe.</p>
              <p class="hint-s">${kr ? `Er ist jetzt da${cell ? ` – Feld ${cell}` : ''}!` : nextKr ? `Nächster Auftritt in ${fmtLeft(nextKr.start - now)}.` : ''} Bisher besiegt: ${p.kills.kraken ?? 0}×</p></div>
          </section>
          <section class="card ev-fest" style="--ec:${EVENTS.flutfest.color}">
            <div class="ev-i">${iconEvent('flutfest', EVENTS.flutfest.color)}</div>
            <div><h4>${EVENTS.flutfest.name}</h4><p>${EVENTS.flutfest.desc}</p><div class="ev-mods">${mods(EVENTS.flutfest.mods)}</div></div>
          </section>
          <section class="card ev-all"><h4>Alle Events</h4><ul>${Object.values(EVENTS).filter((e) => e.id !== 'flutfest').map((e) => `<li style="--ec:${e.color}"><span class="ev-i">${iconEvent(e.id, e.color)}</span><span><b>${e.name}</b><small>${e.short}</small></span></li>`).join('')}</ul></section>
        </div>
      </div>`;
  }
}

export { AMMO_ORDER };
