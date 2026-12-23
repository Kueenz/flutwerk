// Spielfortschritt und Wirtschaft: Rohstoffe, Upgrades, Labor, Crew, Talente, Gilde, Bestiarium.
import type { Riddle } from './riddles';
import type { Quest } from './quests';
// Alle Kampfwerte werden hier aus dem Fortschritt abgeleitet (computeStats).

export type ResKey = 'schwefel' | 'kalk' | 'salz' | 'schrott' | 'algen' | 'perlmutt' | 'kupfer' | 'salpeter' | 'kryolith' | 'mangan' | 'neodym' | 'silber' | 'titan' | 'iridium';
export type AmmoKey = 'iron' | 'fire' | 'acid' | 'lime' | 'frost' | 'chain';
export type BombKey = 'splitter' | 'thermit' | 'natrium' | 'phosphor';
export type UpKey = 'hull' | 'armor' | 'sails' | 'pumps' | 'salvage' | 'magnet' | 'cannons' | 'reload' | 'range' | 'powder' | 'harpoonDmg' | 'harpoonHold' | 'harpoonCd' | 'shield' | 'tesla' | 'critDmg';
export type ShipKey = 'floss' | 'kutter' | 'schoner' | 'fregatte' | 'panzerbarke' | 'sturmvogel' | 'flutbrecher' | 'glimmerklipper' | 'irrlicht' | 'nebelgaleone' | 'nebelkaiserin' | 'schillerschoner' | 'kalmarjaeger'
  | 'dampffregatte' | 'panzerkreuzer' | 'leviathan' | 'glimmertitan' | 'sturmrufer' | 'drachenboot' | 'glutbrecher' | 'sternenkoloss';
export type EnemyKind = 'jelly' | 'serpent' | 'raider' | 'crab' | 'worm' | 'kraken' | 'ray' | 'drake';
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
  kryolith: { name: 'Kryolith', desc: 'Eisklares Mineral aus dem Eismeer. Ohne es gäbe es kein billiges Aluminium – und keine leichten Rümpfe.', from: 'Eismeer (jeder Sieg dort)' },
  mangan: { name: 'Manganknollen', desc: 'Schwarze Knollen vom Grund des Abgrunds. Machen Stahl zäh und schlagfest – Panzerplatten für die grossen Schiffe.', from: 'Der Abgrund (jeder Sieg dort)' },
  neodym: { name: 'Neodym', desc: 'Seltene Erde aus den Trümmern der Megastadt. Daraus entstehen die stärksten Dauermagnete – Herz jedes Elektroantriebs.', from: 'Der Mahlstrom (jeder Sieg dort)' },
  silber: { name: 'Silber', desc: 'Matt glänzende Barren aus versunkenen Galeonen. Kein Metall leitet Strom besser – Herz jeder Blitzspule und jedes Schilds.', from: 'Nebelmeer (jeder Sieg dort)' },
  titan: { name: 'Titan', desc: 'Leicht wie ein Versprechen, fest wie Stahl, und das Meerwasser kann ihm nichts anhaben. Gebrannt aus Rutil von den Lavahängen.', from: 'Die Glutsee (jeder Sieg dort)' },
  iridium: { name: 'Iridium', desc: 'Eines der seltensten Metalle der Erdkruste – fast alles davon fiel mit Meteoriten vom Himmel.', from: 'Das Sternenmeer (jeder Sieg dort)' },
};
/** Seltene Rohstoffe: nur in einem bestimmten Seegebiet zu finden */
export const ZONE_RES: Record<string, ResKey> = { leucht: 'perlmutt', rost: 'kupfer', schwefel: 'salpeter', eis: 'kryolith', abgrund: 'mangan', mahlstrom: 'neodym', nebel: 'silber', glut: 'titan', sternen: 'iridium' };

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
export const bombCd = (p: Progress) => 8 * (p.crew.includes('oskar') ? 0.8 : 1) * (1 - 0.04 * tr(p, 'c5'));

/** Ausbaustufen: 1–5 mit Grundstoffen, 6–10 mit seltenen Rohstoffen, 11–35 mit Kryolith, Mangan, Neodym, Titan und Iridium aus den Hochstufen-Meeren */
export interface UpDef { name: string; group: 'werft' | 'waffen'; desc: string; per: string; per2?: string; per3?: string; base: number; res: Cost; rare: ResKey; max: number }
export const UP_MAX = 35;
export const UPGRADES: Record<UpKey, UpDef> = {
  hull: { name: 'Rumpfplanken', group: 'werft', desc: 'Dickere Planken, mehr Lebenspunkte.', per: '+12 % Rumpf', per3: '×1,08 Rumpf', base: 120, res: { schrott: 2 }, rare: 'kupfer', max: UP_MAX },
  armor: { name: 'Panzerplatten', group: 'werft', desc: 'Aufgenietete Bleche schlucken Treffer.', per: '−6 % Schaden', per2: '−3 % Schaden', per3: '+3 % Rumpf (Panzerung am Anschlag)', base: 150, res: { schrott: 3 }, rare: 'kupfer', max: UP_MAX },
  sails: { name: 'Segeltuch', group: 'werft', desc: 'Leichteres, dichteres Tuch fängt mehr Wind.', per: '+5 % Tempo', per2: '+3 % Tempo', per3: '+1,2 % Tempo', base: 110, res: { glimmer: 2 }, rare: 'perlmutt', max: UP_MAX },
  pumps: { name: 'Lenzpumpen', group: 'werft', desc: 'Pumpen das Wasser aus dem Rumpf – das Schiff flickt sich auf See langsam selbst.', per: '+0,05 % Rumpf pro Sekunde', per3: '+0,02 % Rumpf pro Sekunde', base: 180, res: { schrott: 2, salz: 1 }, rare: 'kupfer', max: UP_MAX },
  salvage: { name: 'Bergungsnetz', group: 'werft', desc: 'Ein feinmaschiges Netz am Heck fischt mehr aus jedem Wrack.', per: '+6 % Gold und Rohstoffe', per3: '×1,05 Gold und Rohstoffe', base: 150, res: { algen: 2 }, rare: 'perlmutt', max: UP_MAX },
  magnet: { name: 'Magnetspule', group: 'werft', desc: 'Kupferdraht um einen Weicheisenkern – unter Strom ein Elektromagnet. Zieht Glimmer, Beute und Flaschenpost von weiter her ans Schiff.', per: '+3 m Anziehung', per2: '+2 m Anziehung', per3: '+1,4 m Anziehung', base: 110, res: { schrott: 2 }, rare: 'kupfer', max: UP_MAX },
  cannons: { name: 'Kanonenrohre', group: 'waffen', desc: 'Längere Rohre, mehr Druck, mehr Wucht.', per: '+10 % Schaden', per3: '×1,07 Schaden', base: 140, res: { schrott: 2 }, rare: 'salpeter', max: UP_MAX },
  reload: { name: 'Lafetten', group: 'waffen', desc: 'Schnellere Ladeläufe an den Geschützen.', per: '−8 % Nachladezeit', per2: '−4 % Nachladezeit', per3: '−1,5 % Nachladezeit', base: 160, res: { glimmer: 2 }, rare: 'kupfer', max: UP_MAX },
  range: { name: 'Richtvisier', group: 'waffen', desc: 'Messingvisier für weite Schüsse.', per: '+3 m Reichweite', per2: '+2 m Reichweite', per3: '+0,6 m Reichweite', base: 120, res: { glimmer: 1, salz: 1 }, rare: 'perlmutt', max: UP_MAX },
  powder: { name: 'Pulvermischung', group: 'waffen', desc: 'Feiner gekörntes Schwarzpulver brennt gleichmässiger ab – mehr Volltreffer.', per: '+2 % Volltreffer-Chance', per3: '+1 % Volltreffer-Chance', base: 200, res: { schwefel: 2 }, rare: 'salpeter', max: UP_MAX },
  harpoonDmg: { name: 'Harpunenspitze', group: 'waffen', desc: 'Widerhaken aus gehärtetem Stahl.', per: '+20 % Harpunenschaden', per3: '×1,08 Harpunenschaden', base: 100, res: { schrott: 1, kalk: 1 }, rare: 'kupfer', max: UP_MAX },
  harpoonHold: { name: 'Stahlseil', group: 'waffen', desc: 'Stärkeres Seil hält Beute länger fest.', per: '+0,6 s Haltezeit', per2: '+0,3 s Haltezeit', per3: '+0,05 s Haltezeit', base: 100, res: { algen: 1 }, rare: 'perlmutt', max: UP_MAX },
  shield: { name: 'Flutschild', group: 'werft', desc: 'Silberleiter rund um den Rumpf spannen ein Feld auf. Fängt Schaden ab und lädt sich neu, sobald du 7 Sekunden lang nicht getroffen wirst.', per: '+3 % Rumpf als Schild', per2: '+2 % Rumpf als Schild', per3: '+1 % Rumpf als Schild', base: 260, res: { glimmer: 3 }, rare: 'silber', max: UP_MAX },
  tesla: { name: 'Blitzspule', group: 'waffen', desc: 'Schleudert alle 4 Sekunden von selbst einen Kettenblitz auf Gegner im Umkreis von 32 m. Ab Stufe 4, 8 und 14 springt er auf ein weiteres Ziel über.', per: '+9 % der Breitseite als Blitz', per2: '+6 % der Breitseite als Blitz', per3: '+3 % der Breitseite als Blitz', base: 260, res: { schrott: 2, glimmer: 1 }, rare: 'silber', max: UP_MAX },
  critDmg: { name: 'Schwerkern', group: 'waffen', desc: 'Ein dichter Metallkern in jeder Kugel. Trifft sie eine Schwachstelle, bricht sie tiefer ein.', per: '+6 % Volltreffer-Schaden', per2: '+5 % Volltreffer-Schaden', per3: '+3 % Volltreffer-Schaden', base: 220, res: { schrott: 2, schwefel: 1 }, rare: 'kupfer', max: UP_MAX },
  harpoonCd: { name: 'Federwinde', group: 'waffen', desc: 'Schnelleres Nachladen der Harpune.', per: '−0,7 s Abklingzeit', per2: '−0,2 s Abklingzeit', per3: '−0,05 s Abklingzeit', base: 120, res: { schrott: 1 }, rare: 'salpeter', max: UP_MAX },
};
/** Kapitänsstufe, ab der eine Ausbaustufe möglich ist (Index = Zielstufe) */
export const UP_REQ = [0, 1, 1, 1, 1, 1, 6, 8, 10, 12, 14, 16, 17, 18, 19, 20, 22, 24, 26, 28, 30, 33, 36, 39, 42, 45, 47, 49, 51, 53, 55, 57, 59, 61, 63, 65];

export interface ShipDef { name: string; role: string; hp: number; speed: number; dmg: number; armor: number; slots: number; cost: Cost; trophies?: Record<string, number>;
  /** Meilenstein: so viele Stück insgesamt gesammelt (werden nicht verbraucht) */
  need?: { item: string; n: number };
  /** Belohnung für ein vollständiges Album-Set */
  album?: string;
  /** eingebaute Blitzspulen: Faktor auf den Kettenblitz */
  zap?: number;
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
  dampffregatte: { name: 'Dampffregatte', role: 'Raddampfer · Zeitalter der Dampfkraft', hp: 6000, speed: 23, dmg: 2.2, armor: 0.24, slots: 8, cost: { gold: 90000, kupfer: 40, salpeter: 30, kryolith: 25, glimmer: 220 }, level: 18, scale: 1.5,
    desc: 'Eine Dampfmaschine im Bauch, sechs Geschütze pro Seite und Segel nur noch zur Reserve. Wasser wird zu Dampf, Dampf schiebt Kolben: Aus Wärme wird Bewegung.', masts: 2 },
  panzerkreuzer: { name: 'Panzerkreuzer', role: 'Stahlkoloss · Dampfturbinen', hp: 11000, speed: 25, dmg: 3.2, armor: 0.3, slots: 9, cost: { gold: 350000, kryolith: 40, mangan: 30, glimmer: 420 }, level: 24, scale: 1.8,
    desc: 'Mangan-Stahlplatten, zwei Schlote, sieben Geschütze pro Seite. Turbinen drehen statt Kolben zu stampfen – schneller und ruhiger.', masts: 1 },
  leviathan: { name: 'Leviathan', role: 'Schlachtschiff · Elektroantrieb', hp: 22000, speed: 27, dmg: 5, armor: 0.36, slots: 10, cost: { gold: 1400000, mangan: 60, neodym: 30, glimmer: 800 }, level: 32, scale: 2.2,
    desc: 'Neodym-Magnete in den Motoren, drei Schlote, acht Geschütze pro Seite. Wenn der Leviathan kommt, wird der Horizont dunkel.', masts: 2 },
  glimmertitan: { name: 'Glimmer-Titan', role: 'Flaggschiff der neuen Welt', hp: 45000, speed: 29, dmg: 8, armor: 0.42, slots: 12, cost: { gold: 6000000, kryolith: 100, mangan: 100, neodym: 120, glimmer: 2500 }, trophies: { bosskrone: 10 }, level: 42, scale: 2.6,
    desc: 'Glimmerkristalle im Reaktor, zehn Geschütze pro Seite, ein Rumpf so lang wie eine Strasse. Das grösste Schiff, das je nach der Flut gebaut wurde.', masts: 2 },
  sturmrufer: { name: 'Sturmrufer', role: 'Blitzkorvette · Kettenblitz ×2', hp: 4700, speed: 21, dmg: 1.85, armor: 0.2, slots: 7, cost: { gold: 52000, silber: 24, kupfer: 24, glimmer: 170 }, level: 16, scale: 1.38, zap: 2,
    desc: 'Zwei Spulen an Deck, Silberdraht bis in die Mastspitzen. Doppelt so starke Kettenblitze – und bei Gewitter lädt die Mannschaft den Tee damit auf.', masts: 2 },
  drachenboot: { name: 'Drachenboot', role: 'Drachenjäger · Meilenstein', hp: 8200, speed: 26, dmg: 2.55, armor: 0.24, slots: 8, cost: { gold: 140000, salpeter: 30, glimmer: 260 }, need: { item: 'drachenschuppe', n: 30 }, level: 20, scale: 1.6,
    desc: 'Ein Rumpf aus Drachenschuppen, der Bug ein gehörnter Kopf. Wer dreissig Schuppen gesammelt hat, darf es bauen. Andere Drachen drehen dann lieber ab. Meistens.', masts: 2 },
  glutbrecher: { name: 'Glutbrecher', role: 'Titan-Schlachtschiff · hitzefest', hp: 95000, speed: 30.5, dmg: 13, armor: 0.45, slots: 13, cost: { gold: 28000000, titan: 120, neodym: 100, glimmer: 4000 }, level: 50, scale: 2.8,
    desc: 'Ein Rumpf aus Titan, der erst bei 1668 °C schmilzt. Vier Schlote, elf Geschütze pro Seite. Fährt durch Lava, als wäre es Badewasser.', masts: 1 },
  sternenkoloss: { name: 'Sternenkoloss', role: 'Fusionskreuzer · das Ende der Karte', hp: 200000, speed: 33, dmg: 21, armor: 0.48, slots: 15, cost: { gold: 140000000, titan: 200, iridium: 160, glimmer: 9000 }, trophies: { bosskrone: 25 }, level: 60, scale: 3, zap: 1.5,
    desc: 'Im Bauch ein kleiner Stern: Deuterium und Tritium verschmelzen zu Helium. Zwölf Geschütze pro Seite, drei Blitzspulen. Danach kommt nur noch der Himmel.', masts: 1 },
  kalmarjaeger: { name: 'Kalmarjäger', role: 'Walfänger · Event', hp: 3800, speed: 17.5, dmg: 1.6, armor: 0.2, slots: 7, cost: { gold: 20000, kupfer: 20 }, trophies: { kalmartinte: 5 }, level: 10, scale: 1.25, event: 'Tiefenkalmar', desc: 'Eisenbeschlagener Bug, Harpunengeschütze an Deck. Gebaut aus fünf Fässern Kalmartinte.', masts: 3 },
};
export const SHIP_ORDER: ShipKey[] = ['floss', 'kutter', 'schoner', 'fregatte', 'panzerbarke', 'sturmvogel', 'flutbrecher', 'glimmerklipper', 'sturmrufer', 'dampffregatte', 'panzerkreuzer', 'leviathan', 'glimmertitan', 'glutbrecher', 'sternenkoloss', 'schillerschoner', 'kalmarjaeger', 'drachenboot', 'irrlicht', 'nebelgaleone', 'nebelkaiserin'];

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

export type TalentTree = 'Kanonier' | 'Harpunier' | 'Navigator' | 'Chemiker' | 'Händler';
/** Talent mit Rängen; Reihe 0–2 und 3 = Schlussstein. Höhere Reihen öffnen sich mit investierten Punkten im selben Baum */
export interface TalentDef { id: string; tree: TalentTree; row: 0 | 1 | 2 | 3; name: string; max: number; per: string }
export const TALENT_TREES: TalentTree[] = ['Kanonier', 'Harpunier', 'Navigator', 'Chemiker', 'Händler'];
/** Punkte im Baum, die eine Reihe braucht */
export const ROW_NEED = [0, 5, 10, 15];
export const TALENTS: TalentDef[] = [
  { id: 'k1', tree: 'Kanonier', row: 0, name: 'Ruhige Hand', max: 5, per: '+3 % Kanonenschaden' },
  { id: 'k2', tree: 'Kanonier', row: 0, name: 'Pulverkammer', max: 5, per: '−2 % Nachladezeit' },
  { id: 'k3', tree: 'Kanonier', row: 1, name: 'Glutnest', max: 3, per: 'Brand +1 s' },
  { id: 'k4', tree: 'Kanonier', row: 1, name: 'Kernschuss', max: 5, per: '+2 % Volltreffer-Chance' },
  { id: 'k5', tree: 'Kanonier', row: 2, name: 'Doppelladung', max: 5, per: '+4 % Schaden gegen Schiffe' },
  { id: 'k6', tree: 'Kanonier', row: 3, name: 'Breitseitenmeister', max: 1, per: '+12 % Kanonenschaden, +8 % Volltreffer' },
  { id: 'h1', tree: 'Harpunier', row: 0, name: 'Fischerblut', max: 5, per: '+8 % Harpunenschaden' },
  { id: 'h2', tree: 'Harpunier', row: 0, name: 'Eiserner Griff', max: 3, per: '+0,2 s Haltezeit' },
  { id: 'h3', tree: 'Harpunier', row: 1, name: 'Schnellwurf', max: 3, per: '−0,2 s Abklingzeit' },
  { id: 'h4', tree: 'Harpunier', row: 1, name: 'Jagdinstinkt', max: 5, per: '+3 % Schaden gegen Seeungeheuer' },
  { id: 'h5', tree: 'Harpunier', row: 2, name: 'Bestienkenner', max: 5, per: '+4 % Erfahrung' },
  { id: 'h6', tree: 'Harpunier', row: 3, name: 'Leviathan-Jäger', max: 1, per: '+20 % Schaden gegen Bosse und Legenden' },
  { id: 'n1', tree: 'Navigator', row: 0, name: 'Rückenwind', max: 5, per: '+2 % Tempo' },
  { id: 'n2', tree: 'Navigator', row: 0, name: 'Scharfe Wende', max: 3, per: '+4 % Wendigkeit' },
  { id: 'n3', tree: 'Navigator', row: 1, name: 'Haken schlagen', max: 3, per: 'Gegner streuen 4 % weiter' },
  { id: 'n4', tree: 'Navigator', row: 1, name: 'Seebeine', max: 5, per: '+3 % Rumpf' },
  { id: 'n5', tree: 'Navigator', row: 2, name: 'Sturmerprobt', max: 5, per: '−1,5 % erlittener Schaden' },
  { id: 'n6', tree: 'Navigator', row: 3, name: 'Kaperfahrer', max: 1, per: '+10 % Tempo und +10 % Rumpf' },
  { id: 'c1', tree: 'Chemiker', row: 0, name: 'Saubere Charge', max: 3, per: '+1 Kugel pro Herstellung' },
  { id: 'c2', tree: 'Chemiker', row: 0, name: 'Gute Notizen', max: 3, per: 'Forschung −5 %' },
  { id: 'c3', tree: 'Chemiker', row: 1, name: 'Glimmerkunde', max: 5, per: '+5 % Glimmer aus Beute' },
  { id: 'c4', tree: 'Chemiker', row: 1, name: 'Sprengchemie', max: 5, per: '+6 % Bombenschaden' },
  { id: 'c5', tree: 'Chemiker', row: 2, name: 'Reaktionskinetik', max: 5, per: '−4 % Mörser-Ladezeit' },
  { id: 'c6', tree: 'Chemiker', row: 3, name: 'Meisterchemiker', max: 1, per: '+2 Kugeln und +1 Bombe pro Herstellung, Forschung −20 %' },
  { id: 't1', tree: 'Händler', row: 0, name: 'Feilschen', max: 5, per: '+4 % Gold' },
  { id: 't2', tree: 'Händler', row: 0, name: 'Bergungsprofi', max: 5, per: '+4 % Rohstoffe' },
  { id: 't3', tree: 'Händler', row: 1, name: 'Schatzsucher', max: 3, per: 'Durchsuchen 10 % schneller' },
  { id: 't4', tree: 'Händler', row: 1, name: 'Glückspilz', max: 5, per: 'Schillernde Wesen 10 % häufiger' },
  { id: 't5', tree: 'Händler', row: 2, name: 'Lehrmeister', max: 5, per: '+4 % Erfahrung' },
  { id: 't6', tree: 'Händler', row: 3, name: 'Kapital', max: 1, per: '+15 % Gold, beim Sinken nur halb so viel Gold verloren' },
];
/** Rang eines Talents */
export const tr = (p: Progress, id: string) => p.tal?.[id] ?? 0;
/** investierte Punkte (gesamt oder in einem Baum) */
export const talentSpent = (p: Progress, tree?: TalentTree) => TALENTS.reduce((a, t) => a + (!tree || t.tree === tree ? tr(p, t.id) : 0), 0);
/** kann dieser Rang gekauft werden? */
export function talentOpen(p: Progress, t: TalentDef) {
  return tr(p, t.id) < t.max && talentSpent(p, t.tree) >= ROW_NEED[t.row];
}
/** Talente zurücksetzen kostet Gold (nur im Hafen) */
export const respecCost = (p: Progress) => Math.round(80 * p.level * p.level / 10) * 10;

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
  /** veraltet (alte Talente, werden beim Laden zurückerstattet) */
  talents: string[];
  /** Talent-Ränge */
  tal: Record<string, number>;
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
  /** Hinweis: Talente wurden beim Umstieg zurückgesetzt */
  talentsReset?: boolean;
}
export interface PvpStats { ruhm: number; kills: number; deaths: number; best: number; bounty: number; heads: number; revenges: number; wrecks: number; chests: number }
export const newPvp = (): PvpStats => ({ ruhm: 0, kills: 0, deaths: 0, best: 0, bounty: 0, heads: 0, revenges: 0, wrecks: 0, chests: 0 });

export function newProgress(): Progress {
  return {
    v: 1, gold: 600, level: 1, xp: 0,
    res: { schwefel: 4, kalk: 2, salz: 3, schrott: 4, algen: 2, perlmutt: 0, kupfer: 0, salpeter: 0, kryolith: 0, mangan: 0, neodym: 0, silber: 0, titan: 0, iridium: 0 },
    ammo: { iron: Infinity, fire: 12, acid: 0, lime: 0, frost: 0, chain: 0 },
    research: { iron: true, fire: true, acid: false, lime: false, frost: false, chain: false },
    up: { hull: 0, armor: 0, sails: 0, pumps: 0, salvage: 0, cannons: 0, reload: 0, range: 0, powder: 0, harpoonDmg: 0, harpoonHold: 0, harpoonCd: 0, magnet: 0, shield: 0, tesla: 0, critDmg: 0 },
    ships: ['floss', 'kutter'], ship: 'kutter',
    sails: ['klassisch'], sail: 'klassisch',
    crew: [], talents: [], tal: {}, guild: null, ownGuild: null, gq: 0,
    kills: { jelly: 0, serpent: 0, raider: 0, crab: 0, worm: 0, kraken: 0, ray: 0, drake: 0 },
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
        pvp: { ...p.pvp, ...s.pvp }, tal: { ...(s.tal ?? {}) },
      });
      // alte Talente (eine Stufe je Talent) → neues System: Punkte zurück, neu verteilen
      if (Array.isArray(s.talents) && s.talents.length) { p.talents = []; p.talentsReset = true; }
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
/** runde auf «schöne» Preise: 2 signifikante Stellen */
export function roundNice(n: number) {
  if (n < 100) return Math.round(n);
  const m = Math.pow(10, Math.floor(Math.log10(n)) - 1);
  return Math.round(n / m) * m;
}
export function upgradeCost(k: UpKey, lvl: number): Cost {
  const d = UPGRADES[k];
  // bis Stufe 5 steil, dann flacher mit seltenen Rohstoffen – ab Stufe 11 wieder exponentiell, mit Kryolith, Mangan und Neodym
  const g = lvl < 5 ? d.base * Math.pow(1.75, lvl) : lvl < 10 ? d.base * Math.pow(1.75, 5) * Math.pow(1.3, lvl - 5)
    : d.base * Math.pow(1.75, 5) * Math.pow(1.3, 5) * Math.pow(1.34, lvl - 10);
  const c: Cost = { gold: roundNice(g) };
  for (const [r, n] of Object.entries(d.res)) c[r as ResKey] = (n as number) * Math.min(lvl + 1, 6) * (lvl >= 10 ? 2 : 1);
  if (lvl >= 5) c[d.rare] = (c[d.rare] ?? 0) + Math.min(lvl - 4, 6) * 2;
  if (lvl >= 10) {
    const hi: ResKey = lvl < 15 ? 'kryolith' : lvl < 20 ? 'mangan' : lvl < 25 ? 'neodym' : lvl < 30 ? 'titan' : 'iridium';
    c[hi] = (c[hi] ?? 0) + ((lvl - 10) % 5 + 1) * 3;
  }
  return c;
}
/** Wert einer Ausbaulinie: Stufen 1–5 voll, 6–10 der kleinere Zuwachs (per2), ab 11 per3 */
const upv = (n: number, a: number, b = a, c = b) => Math.min(n, 5) * a + Math.max(0, Math.min(n, 10) - 5) * b + Math.max(0, n - 10) * c;
export function researchCost(p: Progress, k: AmmoKey): Cost {
  const r = AMMO_DEFS[k].research;
  const mul = researchMul(p);
  return { gold: Math.round((r.gold ?? 0) * mul), glimmer: Math.round((r.glimmer ?? 0) * mul) };
}
const researchMul = (p: Progress) => (p.crew.includes('lina') ? 0.85 : 1) * (1 - 0.05 * tr(p, 'c2')) * (tr(p, 'c6') ? 0.8 : 1);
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
export const craftBatch = (p: Progress, k: AmmoKey) => AMMO_DEFS[k].batch + (p.crew.includes('lina') ? 2 : 0) + tr(p, 'c1') + (tr(p, 'c6') ? 2 : 0) + (p.crew.includes('selma') ? 1 : 0);
export const bombBatch = (p: Progress, k: BombKey) => BOMB_DEFS[k].batch + (p.crew.includes('selma') ? 1 : 0) + (tr(p, 'c6') ? 1 : 0);
export function bombResearchCost(p: Progress, k: BombKey): Cost {
  const r = BOMB_DEFS[k].research;
  const mul = researchMul(p);
  return { gold: Math.round((r.gold ?? 0) * mul), glimmer: Math.round((r.glimmer ?? 0) * mul) };
}
/** Sammel-Zähler erhöhen (Trophäen, Relikte, schillernde Stücke) */
export function collect(p: Progress, item: string, n = 1) { p.collected[item] = (p.collected[item] ?? 0) + n; }
export const crewSlots = (p: Progress) => SHIPS[p.ship].slots;
export const talentPoints = (p: Progress) => Math.max(0, Math.max(0, p.level - 1) - talentSpent(p));

// --- Abgeleitete Kampfwerte ------------------------------------------------
export interface Stats {
  maxHp: number; armor: number; speed: number; turn: number;
  reload: number; range: number; dmgMul: number;
  harpoonMul: number; harpoonHold: number; harpoonCd: number;
  /** Anziehungsradius in Metern (Glimmer, Beute, Flaschenpost) */
  magnet: number;
  repairMul: number; goldMul: number; xpMul: number; resMul: number; glimmerMul: number;
  burnTime: number; enemySpread: number; seaRegen: number; scale: number; crit: number;
  bombMul: number; bossMul: number; searchMul: number; shinyMul: number;
  /** Zusatzschaden gegen Schiffe (Plünderer, Spieler) und gegen Seeungeheuer */
  shipMul: number; beastMul: number; lossMul: number;
  /** Volltreffer-Faktor, Schildstärke in Punkten, Kettenblitz: Schaden und Zahl der Ziele */
  critMul: number; shield: number; zap: number; zapN: number;
  beast: Record<EnemyKind, number>;
}

export function bestiaryTier(kills: number) { return kills >= 10 ? 3 : kills >= 5 ? 2 : kills >= 1 ? 1 : 0; }

/** Stufen 1–10 addieren, ab 11 wächst der Wert multiplikativ (der Zinseszins-Teil des Ausbaus) */
const upm = (n: number, a: number, r: number) => (1 + a * Math.min(n, 10)) * Math.pow(r, Math.max(0, n - 10));

export function computeStats(p: Progress): Stats {
  const ship = SHIPS[p.ship] ?? SHIPS.kutter;
  const lvl = Math.pow(1.08, p.level - 1);
  const crew = (id: string) => p.crew.includes(id);
  const t = (id: string) => tr(p, id);
  const g = p.guild;
  const own = !!p.ownGuild && g === 'own';
  const st: Stats = {
    critMul: 1.6 + upv(p.up.critDmg ?? 0, 0.06, 0.05, 0.03), shield: 0, zap: 0, zapN: 0,
    maxHp: Math.round(ship.hp * lvl * upm(p.up.hull, 0.12, 1.08) * (1 + 0.03 * Math.max(0, p.up.armor - 10)) * (crew('bodo') ? 1.08 : 1) * (crew('bjarne') ? 1.1 : 1) * (1 + 0.03 * t('n4')) * (t('n6') ? 1.1 : 1)),
    armor: Math.min(0.6, ship.armor + upv(p.up.armor, 0.06, 0.03, 0) + (crew('bjarne') ? 0.05 : 0) + 0.015 * t('n5')),
    speed: ship.speed * (1 + upv(p.up.sails, 0.05, 0.03, 0.012)) * (crew('mara') ? 1.07 : 1) * (1 + 0.02 * t('n1')) * (crew('perla') ? 1.08 : 1) * (t('n6') ? 1.1 : 1),
    turn: (crew('ronja') ? 1.12 : 1) * (1 + 0.04 * t('n2')),
    reload: 3.0 * Math.pow(0.92, Math.min(p.up.reload, 5)) * Math.pow(0.96, Math.max(0, Math.min(p.up.reload, 10) - 5)) * Math.pow(0.985, Math.max(0, p.up.reload - 10)) * (1 - 0.02 * t('k2')),
    range: 40 + upv(p.up.range, 3, 2, 0.6) + (crew('kalle') ? 4 : 0),
    dmgMul: lvl * ship.dmg * upm(p.up.cannons, 0.1, 1.07) * (crew('jola') ? 1.1 : 1) * (1 + 0.03 * t('k1')) * (t('k6') ? 1.12 : 1) * (g === 'rk' ? 1.05 : 1) * (crew('perla') ? 1.08 : 1),
    harpoonMul: lvl * upm(p.up.harpoonDmg, 0.2, 1.08) * (crew('ivo') ? 1.25 : 1) * (1 + 0.08 * t('h1')),
    harpoonHold: 3 + upv(p.up.harpoonHold, 0.6, 0.3, 0.05) + (crew('ivo') ? 0.5 : 0) + 0.2 * t('h2'),
    harpoonCd: Math.max(1.5, 6 - upv(p.up.harpoonCd, 0.7, 0.2, 0.05) - 0.2 * t('h3')),
    magnet: 12 + upv(p.up.magnet ?? 0, 3, 2, 1.4),
    repairMul: (crew('bodo') ? 1.3 : 1) * (crew('bjarne') ? 1.2 : 1),
    goldMul: (g === 'lfk' ? 1.05 : 1) * (own ? 1.03 : 1) * upm(p.up.salvage, 0.06, 1.05) * (1 + 0.04 * t('t1')) * (t('t6') ? 1.15 : 1),
    xpMul: (g === 'sgs' ? 1.08 : 1) * (1 + 0.04 * t('h5') + 0.04 * t('t5')),
    resMul: (g === 'abg' ? 1.1 : 1) * upm(p.up.salvage, 0.06, 1.05) * (crew('nele') ? 1.15 : 1) * (1 + 0.04 * t('t2')),
    glimmerMul: (1 + 0.05 * t('c3')) * (crew('selma') ? 1.2 : 1),
    burnTime: 6 + t('k3'),
    enemySpread: 1 + 0.04 * t('n3'),
    seaRegen: (crew('fenna') ? 0.002 : 0) + upv(p.up.pumps, 0.0005, 0.0005, 0.0002),
    scale: ship.scale,
    crit: Math.min(0.75, 0.1 + upv(p.up.powder, 0.02, 0.02, 0.01) + 0.02 * t('k4') + (t('k6') ? 0.08 : 0)),
    bombMul: lvl * ship.dmg * upm(p.up.cannons, 0.05, 1.07) * (crew('oskar') ? 1.25 : 1) * (1 + 0.06 * t('c4')),
    bossMul: (crew('ada') ? 1.2 : 1) * (t('h6') ? 1.2 : 1),
    searchMul: (crew('nele') ? 0.5 : 1) * (1 - 0.1 * t('t3')),
    shinyMul: (crew('perla') ? 2 : 1) * (1 + 0.1 * t('t4')),
    shipMul: 1 + 0.04 * t('k5'),
    beastMul: 1 + 0.03 * t('h4'),
    lossMul: t('t6') ? 0.5 : 1,
    beast: Object.fromEntries((['jelly', 'serpent', 'raider', 'crab', 'worm', 'kraken', 'ray', 'drake'] as EnemyKind[]).map((k) => [k, bestiaryTier(p.kills[k] ?? 0) >= 3 ? 1.05 : 1])) as Record<EnemyKind, number>,
  };
  st.shield = Math.round(st.maxHp * upv(p.up.shield ?? 0, 0.03, 0.02, 0.01));
  // Kettenblitz: Anteil einer vollen Eisen-Breitseite (3 × 34); eingebaute Spulen (Sturmrufer) wirken auch ohne Ausbau
  const tl = p.up.tesla ?? 0;
  st.zap = Math.round(3 * 34 * st.dmgMul * (upv(tl, 0.09, 0.06, 0.03) + (ship.zap ? 0.12 : 0)) * (ship.zap ?? 1));
  st.zapN = st.zap ? 1 + (tl >= 4 ? 1 : 0) + (tl >= 8 ? 1 : 0) + (tl >= 14 ? 1 : 0) + (ship.zap ? 1 : 0) : 0;
  return st;
}
/** Kettenblitz: Abstand und Reichweite; je Sprung bleibt dieser Anteil */
export const ZAP = { cd: 4, range: 32, jump: 24, fall: 0.7 };
/** Schild: Sekunden ohne Treffer, bis er lädt, und Ladedauer von leer auf voll */
export const SHIELD = { wait: 7, fill: 5 };

/** Erfahrung bis zur nächsten Stufe: bis 16 sanft, danach exponentiell steiler (die grossen Meere geben viel mehr) */
export const xpNext = (level: number) => Math.round(100 * Math.pow(level, 1.5) * (level > 16 ? Math.pow(1.12, level - 16) : 1));
