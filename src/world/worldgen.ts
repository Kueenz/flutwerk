// Weltgenerator: erweitert jedes Seegebiet von 640 m auf 2000 m Kantenlänge.
// Der handgebaute Kern (±320 m) bleibt in der Mitte, aussen entstehen Inseln, Sandbänke,
// benannte Orte (Wracks, Türme, Plattformen, Schlote …) und Gegner-Reviere – deterministisch,
// damit Spiel und Server dieselbe Welt sehen.
import { rng } from '../noise';
import { HALF } from '../config';
import type { ZoneDef, FoeType, PoiKind, Poi } from './zones';
import type { ShipKind } from '../shared/rules';
import type { Island } from './layout';

/** Kantenlänge des handgebauten Kerns (halbe Breite) */
export const CORE = 340;

type Member = { kind: FoeType; design?: ShipKind };
interface Theme {
  seed: number;
  islands: number; r: [number, number]; peak: [number, number];
  /** Anzahl Orte je Art im Aussenbereich */
  poi: Partial<Record<PoiKind, number>>;
  names: Partial<Record<PoiKind, string[]>>;
  /** Namen für die grössten Aussen-Inseln */
  isles: string[];
  /** benannte Orte im Kern (Reihenfolge wie zn.marks, plus eigene) */
  core: Poi[];
  packs: number;
  pack: (ring: number, R: () => number) => Member[];
  /** Namen der Aussenposten (kleine sichere Liegeplätze draussen) */
  posts: string[];
}

const pick = <T,>(R: () => number, a: T[]) => a[Math.floor(R() * a.length) % a.length];

const THEMES: Record<string, Theme> = {
  bucht: {
    seed: 1101, islands: 46, r: [12, 62], peak: [5, 16],
    poi: { wrack: 4, turm: 3, plattform: 2, riff: 1 },
    names: {
      wrack: ['Wrack der Seeschwalbe', 'Gekenterter Frachter', 'Wrack der Margarethe', 'Wrack der Albatros'],
      turm: ['Alter Funkturm', 'Versunkenes Hochhaus', 'Wasserturm von Unterried'],
      plattform: ['Ölplattform Nord', 'Bohrinsel Kalkstein'],
      riff: ['Muschelriff'],
    },
    isles: ['Möweninsel', 'Palmenhain', 'Schildkrötenrücken', 'Kokosatoll', 'Sturmklippe', 'Fischerinsel'],
    core: [
      { id: 'bucht-ankerstadt', name: 'Ankerstadt', kind: 'hafen', x: -132, z: 22 },
      { id: 'bucht-leuchtturm', name: 'Leuchtturm-Insel', kind: 'leuchtturm', x: -24, z: -60 },
      { id: 'bucht-altwrack', name: 'Altes Wrack', kind: 'wrack', x: 56, z: -34 },
      { id: 'bucht-ruinen', name: 'Versunkene Stadt', kind: 'ruinen', x: 120, z: -110 },
      { id: 'bucht-kran', name: 'Kranruine', kind: 'ruinen', x: 170, z: -60 },
    ],
    posts: ['Posten Möwennest', 'Fischerposten Seeblick', 'Leuchtboje Kap'],
    packs: 17,
    pack: (ring, R) => {
      const v = R();
      if (v < 0.36) return Array.from({ length: 2 + Math.floor(R() * 2) }, () => ({ kind: 'jelly' as FoeType }));
      if (v < 0.74) return [{ kind: 'raider', design: ring > 1 ? pick(R, ['schoner', 'fregatte'] as ShipKind[]) : pick(R, ['kutter', 'schoner'] as ShipKind[]) }, ...(R() < 0.6 ? [{ kind: 'raider' as FoeType, design: 'kutter' as ShipKind }] : [{ kind: 'jelly' as FoeType }])];
      if (v < 0.86) return [{ kind: 'serpent' }, { kind: 'jelly' }];
      return [{ kind: 'jelly' }, { kind: 'jelly' }, { kind: 'raider', design: 'schoner' }];
    },
  },
  leucht: {
    seed: 2202, islands: 52, r: [10, 50], peak: [4, 11],
    poi: { riff: 5, wrack: 3, plattform: 1, kristall: 1 },
    names: {
      riff: ['Sternkorallen-Riff', 'Leuchtgarten', 'Anemonenbank', 'Perlmuttriff', 'Blaue Grotte'],
      wrack: ['Wrack der Lumina', 'Versunkene Fähre', 'Wrack der Nachtfalter'],
      plattform: ['Forschungsstation Aurelia'],
      kristall: ['Glimmerader'],
    },
    isles: ['Lagunenkranz', 'Perleninsel', 'Seesternbank', 'Algeninsel', 'Mondsichel', 'Korallenkrone'],
    core: [],
    posts: ['Posten Korallenwacht', 'Lagunenposten', 'Station Glühwürmchen'],
    packs: 17,
    pack: (ring, R) => {
      const v = R();
      if (v < 0.5) return Array.from({ length: 2 + Math.floor(R() * 3) }, () => ({ kind: 'jelly' as FoeType }));
      if (v < 0.85) return [{ kind: 'raider', design: ring > 1 ? pick(R, ['fregatte', 'schoner'] as ShipKind[]) : 'schoner' }, { kind: 'jelly' }];
      return [{ kind: 'serpent' }, { kind: 'jelly' }, { kind: 'jelly' }];
    },
  },
  rost: {
    seed: 3303, islands: 44, r: [12, 58], peak: [5, 14],
    poi: { wrack: 5, turm: 3, plattform: 2 },
    names: {
      wrack: ['Tankerwrack Eisenherz', 'Wrack der Kohlenbarke', 'Schrottfeld', 'Wrack der Rostrose', 'Zerbrochener Containerfrachter'],
      turm: ['Hochofen-Ruine', 'Rostiger Schlot', 'Fördergerüst'],
      plattform: ['Verlassene Werft', 'Bohrinsel Hämatit'],
    },
    isles: ['Schlackeninsel', 'Eisenfels', 'Schrotthügel', 'Rostbucht', 'Kesselinsel'],
    core: [],
    posts: ['Schrottposten Niete', 'Posten Ankerkette', 'Bergungsposten'],
    packs: 17,
    pack: (ring, R) => {
      const v = R();
      if (v < 0.42) return Array.from({ length: 2 + Math.floor(R() * 2) }, () => ({ kind: 'crab' as FoeType }));
      if (v < 0.82) return [{ kind: 'raider', design: ring > 1 ? pick(R, ['fregatte', 'panzerbarke'] as ShipKind[]) : pick(R, ['schoner', 'kutter'] as ShipKind[]) }, { kind: R() < 0.5 ? 'crab' : 'raider', design: 'kutter' }];
      return [{ kind: 'jelly' }, { kind: 'jelly' }, { kind: 'crab' }];
    },
  },
  schwefel: {
    seed: 4404, islands: 40, r: [14, 56], peak: [10, 26],
    poi: { schlot: 5, kristall: 4, wrack: 2 },
    names: {
      schlot: ['Höllenschlund', 'Dampfender Kegel', 'Aschekrater', 'Glutschlot', 'Fumarolenfeld'],
      kristall: ['Gelbe Kathedrale', 'Kristallwald', 'Schwefelzähne', 'Pyritbank'],
      wrack: ['Wrack der Salamander', 'Ausgebranntes Tankschiff'],
    },
    isles: ['Bimssteininsel', 'Obsidianfels', 'Ascheinsel', 'Basaltsäulen', 'Glutinsel'],
    core: [],
    posts: ['Posten Aschewacht', 'Station Fumarole', 'Schwefelposten'],
    packs: 16,
    pack: (ring, R) => {
      const v = R();
      if (v < 0.42) return Array.from({ length: 2 + Math.floor(R() * 2) }, () => ({ kind: 'worm' as FoeType }));
      if (v < 0.7) return [{ kind: 'raider', design: ring > 1 ? 'panzerbarke' : 'fregatte' }, { kind: 'worm' }];
      if (ring > 1 && v > 0.84) return [{ kind: 'drake' }];
      return [{ kind: 'crab' }, { kind: 'worm' }, { kind: R() < 0.5 ? 'crab' : 'worm' }];
    },
  },
  eis: {
    seed: 5505, islands: 42, r: [12, 54], peak: [8, 22],
    poi: { eisberg: 8, wrack: 3, plattform: 1, kristall: 2 },
    names: {
      eisberg: ['Der Weisse Riese', 'Gletscherzunge', 'Frostzinnen', 'Packeisfeld', 'Blaue Wand', 'Eisdom', 'Schollenfeld', 'Kalbender Berg'],
      wrack: ['Eingefrorener Walfänger', 'Wrack der Nordlicht', 'Eisbrecher Taimyr'],
      plattform: ['Wetterstation Kryos'],
      kristall: ['Raureif-Garten', 'Kryolithbank'],
    },
    isles: ['Weisse Kuppe', 'Robbenfels', 'Gletscherinsel', 'Frosthorn', 'Schneekrone'],
    core: [],
    packs: 17,
    posts: ['Posten Nordwind', 'Eisstation Polaris', 'Robbenposten'],
    pack: (ring, R) => {
      const v = R();
      if (v < 0.3) return Array.from({ length: 2 + Math.floor(R() * 2) }, () => ({ kind: 'jelly' as FoeType }));
      if (v < 0.55) return Array.from({ length: 2 + Math.floor(R() * 2) }, () => ({ kind: 'crab' as FoeType }));
      if (v < 0.86) return [{ kind: 'raider', design: ring > 1 ? pick(R, ['flutbrecher', 'panzerbarke'] as ShipKind[]) : pick(R, ['fregatte', 'panzerbarke'] as ShipKind[]) }, { kind: 'crab' }];
      return [{ kind: 'serpent' }, { kind: 'jelly' }];
    },
  },
  abgrund: {
    seed: 6606, islands: 38, r: [12, 50], peak: [10, 26],
    poi: { schlot: 4, kristall: 4, riff: 3, wrack: 3 },
    names: {
      schlot: ['Schwarzer Raucher', 'Rauchende Esse', 'Sulfidturm', 'Tiefenschlot'],
      kristall: ['Amethystgrotte', 'Violette Zinnen', 'Fluoritbank', 'Lichtdornen'],
      riff: ['Tiefengarten', 'Laternenriff', 'Schattenkorallen'],
      wrack: ['Wrack der Bathysphäre', 'Versunkenes U-Boot', 'Forschungsschiff Abyssos'],
    },
    isles: ['Basaltfaust', 'Schattenklippe', 'Obsidianriff', 'Nachtinsel', 'Grabesfels'],
    core: [],
    packs: 17,
    posts: ['Tiefseestation Bathys', 'Posten Laterne', 'Grabenwacht'],
    pack: (ring, R) => {
      const v = R();
      if (v < 0.3) return Array.from({ length: 2 + Math.floor(R() * 3) }, () => ({ kind: 'jelly' as FoeType }));
      if (v < 0.58) return Array.from({ length: 2 + Math.floor(R() * 2) }, () => ({ kind: 'worm' as FoeType }));
      if (v < 0.75) return [{ kind: 'crab' }, { kind: 'crab' }, { kind: 'worm' }];
      return [{ kind: 'raider', design: ring > 1 ? pick(R, ['dampffregatte', 'panzerkreuzer'] as ShipKind[]) : 'flutbrecher' }, { kind: 'jelly' }];
    },
  },
  mahlstrom: {
    seed: 7707, islands: 36, r: [12, 52], peak: [8, 20],
    poi: { turm: 6, wrack: 4, plattform: 2 },
    names: {
      turm: ['Skelett des Wolkenkratzers', 'Alter Fernsehturm', 'Bankenturm', 'Glaspalast', 'Stadionruine', 'Kathedralenspitze'],
      wrack: ['Containerriese', 'Kreuzfahrtwrack', 'Wrack der Leviathan', 'Zerschellter Tanker'],
      plattform: ['Windpark-Ruine', 'Sturmwarte'],
    },
    isles: ['Sturmspitze', 'Donnerfels', 'Trümmerinsel', 'Blitzkrone', 'Brandungsklippe'],
    core: [],
    packs: 17,
    posts: ['Posten Sturmauge', 'Letzte Bastion', 'Sturmleuchte'],
    pack: (ring, R) => {
      const v = R();
      if (v < 0.45) return [{ kind: 'raider', design: ring > 1 ? pick(R, ['panzerkreuzer', 'leviathan', 'dampffregatte'] as ShipKind[]) : pick(R, ['dampffregatte', 'flutbrecher'] as ShipKind[]) }, { kind: 'raider', design: 'fregatte' }];
      if (v < 0.58) return Array.from({ length: 2 + Math.floor(R() * 2) }, () => ({ kind: 'crab' as FoeType }));
      if (v < 0.8) return Array.from({ length: 1 + Math.floor(R() * 2) }, () => ({ kind: 'ray' as FoeType }));
      if (v < 0.92) return [{ kind: 'worm' }, { kind: 'worm' }, { kind: 'jelly' }];
      return [{ kind: 'jelly' }, { kind: 'jelly' }, { kind: 'serpent' }];
    },
  },
  nebel: {
    seed: 8808, islands: 40, r: [12, 48], peak: [6, 17],
    poi: { wrack: 6, kristall: 3, turm: 2, riff: 1 },
    names: {
      wrack: ['Die Verlorene Flotte', 'Wrack der Grauen Dame', 'Geisterfregatte', 'Wrack der Mondfähre', 'Der Stille Konvoi', 'Wrack der Heimkehr'],
      kristall: ['Silbernadeln', 'Mondscherben', 'Tauspitzen'],
      turm: ['Nebelhorn-Turm', 'Vergessenes Blinkfeuer'],
      riff: ['Bleiches Riff'],
    },
    isles: ['Flüsterinsel', 'Graukuppe', 'Schemenfels', 'Nebelbank', 'Totenwacht'],
    core: [],
    packs: 17,
    posts: ['Posten Nebelglocke', 'Laternenwacht', 'Stille Reede'],
    pack: (ring, R) => {
      const v = R();
      if (v < 0.36) return Array.from({ length: 1 + Math.floor(R() * 2) }, () => ({ kind: 'ray' as FoeType }));
      if (v < 0.56) return Array.from({ length: 2 + Math.floor(R() * 2) }, () => ({ kind: 'jelly' as FoeType }));
      if (v < 0.86) return [{ kind: 'raider', design: ring > 1 ? pick(R, ['nebelgaleone', 'irrlicht'] as ShipKind[]) : 'irrlicht' }, { kind: 'ray' }];
      return [{ kind: 'crab' }, { kind: 'crab' }];
    },
  },
  glut: {
    seed: 9909, islands: 38, r: [12, 54], peak: [14, 32],
    poi: { schlot: 7, kristall: 4, wrack: 2, plattform: 2 },
    names: {
      schlot: ['Der Schmiedeberg', 'Aschekrone', 'Lavatreppe', 'Funkenschlund', 'Bimskegel', 'Der Glutofen', 'Schwelender Zahn'],
      kristall: ['Feueropal', 'Karneolbank', 'Glutnadeln', 'Rubinzacken'],
      wrack: ['Geschmolzener Tanker', 'Wrack der Salamander'],
      plattform: ['Geothermie-Werk', 'Alte Titanhütte'],
    },
    isles: ['Ambossinsel', 'Brandrücken', 'Schlackenfeld', 'Obsidiankap', 'Drachenhort'],
    core: [],
    packs: 17,
    posts: ['Posten Eisenherd', 'Kühlwacht', 'Feuerwehr Süd'],
    pack: (ring, R) => {
      const v = R();
      if (v < 0.34) return Array.from({ length: 1 + Math.floor(R() * (ring > 1 ? 2.4 : 1.6)) }, () => ({ kind: 'drake' as FoeType }));
      if (v < 0.54) return Array.from({ length: 2 + Math.floor(R() * 2) }, () => ({ kind: 'crab' as FoeType }));
      if (v < 0.72) return [{ kind: 'worm' }, { kind: 'worm' }, { kind: 'jelly' }];
      return [{ kind: 'raider', design: ring > 1 ? pick(R, ['leviathan', 'panzerkreuzer'] as ShipKind[]) : pick(R, ['panzerkreuzer', 'dampffregatte'] as ShipKind[]) }, { kind: 'drake' }];
    },
  },
  sternen: {
    seed: 10010, islands: 36, r: [12, 46], peak: [10, 24],
    poi: { kristall: 8, riff: 3, wrack: 3 },
    names: {
      kristall: ['Himmelsscherbe', 'Kometensplitter', 'Orionzacken', 'Plejadenfeld', 'Nadel des Nordens', 'Sirius-Bank', 'Nebula-Grotte', 'Fallstern'],
      riff: ['Milchstrassenriff', 'Andromeda-Garten', 'Laternenwiese'],
      wrack: ['Abgestürzter Satellit', 'Raumkapsel Aurora', 'Forschungsschiff Kepler'],
    },
    isles: ['Kraterinsel', 'Meteorkap', 'Mondbuckel', 'Sternwarte', 'Polarsternfels'],
    core: [],
    packs: 17,
    posts: ['Observatorium West', 'Posten Morgenstern', 'Zenitboje'],
    pack: (ring, R) => {
      const v = R();
      if (v < 0.3) return Array.from({ length: 2 + Math.floor(R() * 2) }, () => ({ kind: 'ray' as FoeType }));
      if (v < 0.52) return [{ kind: 'drake' }, ...(ring > 1 ? [{ kind: 'drake' as FoeType }] : [{ kind: 'jelly' as FoeType }])];
      if (v < 0.7) return [{ kind: 'worm' }, { kind: 'jelly' }, { kind: 'jelly' }];
      return [{ kind: 'raider', design: ring > 1 ? pick(R, ['glutbrecher', 'glimmertitan'] as ShipKind[]) : pick(R, ['leviathan', 'glimmertitan'] as ShipKind[]) }, { kind: 'ray' }];
    },
  },
};

const MARK: Partial<Record<PoiKind, ZoneDef['marks'][number]['kind']>> = {
  wrack: 'wreck', turm: 'tower', riff: 'coral', schlot: 'vent', kristall: 'crystal', plattform: 'platform', eisberg: 'ice',
};
const CORE_NAMES: Partial<Record<ZoneDef['marks'][number]['kind'], { kind: PoiKind; names: string[] }>> = {
  coral: { kind: 'riff', names: ['Lichtriff', 'Fächerkorallen', 'Tiefenblüte', 'Quallengarten', 'Glimmerbank', 'Seeanemonen'] },
  wreck: { kind: 'wrack', names: ['Rostiger Kahn', 'Wrack der Eisenmöwe', 'Kieloben-Wrack'] },
  tower: { kind: 'turm', names: ['Kühlturm', 'Alter Silo', 'Fabrikschlot'] },
  vent: { kind: 'schlot', names: ['Grosser Schlot', 'Rauchender Berg', 'Funkenkrater', 'Kleiner Schlot'] },
  crystal: { kind: 'kristall', names: ['Schwefelnadeln', 'Goldzacken', 'Kristallbank', 'Gelber Dorn'] },
  ice: { kind: 'eisberg', names: ['Treibeisfeld', 'Kleiner Eisberg', 'Schollenkranz', 'Eisnadel', 'Frostbank'] },
};

const CORE_OVERRIDE: Record<string, Partial<typeof CORE_NAMES>> = {
  eis: { crystal: { kind: 'kristall', names: ['Raureifzacken', 'Eiskristallfeld'] }, wreck: { kind: 'wrack', names: ['Eingeschlossener Kutter'] } },
  abgrund: {
    crystal: { kind: 'kristall', names: ['Amethystnadeln', 'Leuchtquarz', 'Violetter Dorn'] }, coral: { kind: 'riff', names: ['Tiefseegarten', 'Röhrenwurmfeld', 'Laternenkorallen'] },
    vent: { kind: 'schlot', names: ['Grosser Raucher', 'Kleiner Raucher'] }, wreck: { kind: 'wrack', names: ['Wrack der Tiefsee-Arche'] },
  },
  mahlstrom: {
    tower: { kind: 'turm', names: ['Sendemast', 'Hotelturm', 'Rathausturm', 'Börsenturm'] }, wreck: { kind: 'wrack', names: ['Fährwrack', 'Kieloben-Frachter'] },
    crystal: { kind: 'kristall', names: ['Blitzglas'] },
  },
  nebel: {
    wreck: { kind: 'wrack', names: ['Der Schiffsfriedhof', 'Wrack der Nachtigall', 'Aufgelaufene Galeone', 'Wrack der Letzten Fahrt'] }, tower: { kind: 'turm', names: ['Verstummter Leuchtturm'] },
    crystal: { kind: 'kristall', names: ['Silberglanz-Bank', 'Mondstein'] },
  },
  glut: {
    vent: { kind: 'schlot', names: ['Der Erste Schlot', 'Drachenkamin', 'Rotes Maul', 'Schwefelkessel'] }, crystal: { kind: 'kristall', names: ['Feuerquarz', 'Glutdorn', 'Bernsteinzacken'] },
    wreck: { kind: 'wrack', names: ['Ausgebrannter Kreuzer'] },
  },
  sternen: {
    crystal: { kind: 'kristall', names: ['Der Himmelsstein', 'Kometenherz', 'Iridiumsplitter', 'Zwillingsstern', 'Polarnadel'] }, coral: { kind: 'riff', names: ['Sternengarten', 'Nebelblüte'] },
    wreck: { kind: 'wrack', names: ['Zerbrochene Raumstation'] },
  },
};

/** Ring eines Ortes: 0 = Kern, 1 = mittlere Gewässer, 2 = ferne Gewässer */
export function ringOf(x: number, z: number) {
  const d = Math.max(Math.abs(x), Math.abs(z));
  return d < CORE ? 0 : d < 650 ? 1 : 2;
}

export function expandZone(zn: ZoneDef) {
  const th = THEMES[zn.id];
  if (!th || zn.pois.length) return;
  const R = rng(th.seed);
  const lim = HALF - 70;
  const isl: Island[] = zn.islands;
  const coreIsl = isl.length;

  // --- Inseln: verstreut, manche mit kleinen Nachbarinseln (Archipele)
  const fits = (x: number, z: number, r: number, gap: number) =>
    Math.max(Math.abs(x), Math.abs(z)) > CORE + r + 40 && Math.abs(x) < lim - r && Math.abs(z) < lim - r
    && !isl.some((o) => Math.hypot(o.x - x, o.z - z) < (o.r + r) * gap);
  let made = 0;
  for (let t = 0; t < 6000 && made < th.islands; t++) {
    const r = th.r[0] + Math.pow(R(), 1.7) * (th.r[1] - th.r[0]);
    const x = (R() * 2 - 1) * lim, z = (R() * 2 - 1) * lim;
    if (!fits(x, z, r, 1.5) || isl.some((o) => Math.hypot(o.x - x, o.z - z) < (o.r + r) * 1.5 + 55)) continue;
    const peak = th.peak[0] + (th.peak[1] - th.peak[0]) * Math.min(1, (r - th.r[0]) / (th.r[1] - th.r[0]) * 0.7 + R() * 0.3);
    isl.push({ x, z, r, peak, seed: 200 + made + th.seed % 97 });
    made++;
    // Nachbarinseln
    if (R() < 0.35) {
      const n = 1 + Math.floor(R() * 3);
      for (let k = 0; k < n; k++) {
        const a = R() * Math.PI * 2, rr = 7 + R() * Math.min(18, r * 0.5), dd = r + rr + 14 + R() * 26;
        const sx = x + Math.cos(a) * dd, sz = z + Math.sin(a) * dd;
        if (!fits(sx, sz, rr, 1.15)) continue;
        isl.push({ x: sx, z: sz, r: rr, peak: Math.max(3, peak * 0.5), seed: 500 + made * 4 + k });
      }
    }
  }
  const outer = isl.slice(coreIsl);

  // Abstand zum nächsten Land (grob) – für Wasser-Orte
  const landGap = (x: number, z: number) => Math.min(...isl.map((o) => Math.hypot(o.x - x, o.z - z) - o.r * 1.4));
  const used: { x: number; z: number }[] = [];
  const water = (gap: number, spacing: number, near?: { x: number; z: number; r: number }, list = used, minPoi = 0) => {
    for (let t = 0; t < 600; t++) {
      let x: number, z: number;
      if (near) { const a = R() * Math.PI * 2, d = near.r * Math.sqrt(R()); x = near.x + Math.cos(a) * d; z = near.z + Math.sin(a) * d; }
      else { x = (R() * 2 - 1) * lim; z = (R() * 2 - 1) * lim; }
      if (Math.max(Math.abs(x), Math.abs(z)) < CORE + 20 || Math.abs(x) > lim || Math.abs(z) > lim) continue;
      if (landGap(x, z) < gap) continue;
      if (list.some((u) => Math.hypot(u.x - x, u.z - z) < spacing)) continue;
      if (minPoi && used.some((u) => Math.hypot(u.x - x, u.z - z) < minPoi)) continue;
      list.push({ x, z });
      return { x, z };
    }
    return null;
  };

  // --- Sandbänke zwischen den Inseln
  for (let k = 0, t = 0; k < 14 && t < 400; t++) {
    const o = outer[Math.floor(R() * outer.length)];
    if (!o) break;
    const a = R() * Math.PI * 2, d = o.r * 1.6 + 26 + R() * 30, len = 36 + R() * 50, ta = a + Math.PI / 2 + (R() - 0.5) * 0.8;
    const x1 = o.x + Math.cos(a) * d, z1 = o.z + Math.sin(a) * d, x2 = x1 + Math.cos(ta) * len, z2 = z1 + Math.sin(ta) * len;
    if (Math.max(Math.abs(x2), Math.abs(z2)) > lim || ringOf(x2, z2) === 0 || ringOf(x1, z1) === 0) continue;
    if (isl.some((q) => q !== o && (Math.hypot(q.x - x2, q.z - z2) < q.r * 1.5 + 18 || Math.hypot(q.x - x1, q.z - z1) < q.r * 1.5 + 18))) continue;
    zn.sandbars.push({ x1, z1, x2, z2, w: 5 + R() * 4, top: -0.6 - R() * 0.8 });
    k++;
  }

  // --- benannte Orte
  const pois: Poi[] = [...th.core];
  // Kern: vorhandene Sehenswürdigkeiten bekommen Namen
  const coreCount: Record<string, number> = {};
  for (const m of zn.marks) {
    const cn = CORE_OVERRIDE[zn.id]?.[m.kind] ?? CORE_NAMES[m.kind];
    if (!cn) continue;
    const i = coreCount[m.kind] = (coreCount[m.kind] ?? -1) + 1;
    if (i >= cn.names.length) continue;
    pois.push({ id: `${zn.id}-k${pois.length}`, name: cn.names[i], kind: cn.kind, x: m.x, z: m.z });
  }
  // Aussen: neue Orte mit Sehenswürdigkeit
  for (const [kind, n] of Object.entries(th.poi) as [PoiKind, number][]) {
    const names = th.names[kind] ?? [];
    for (let i = 0; i < n; i++) {
      let p: { x: number; z: number } | null;
      if (kind === 'schlot') {
        // Schlote sitzen auf grossen Inseln
        const cand = outer.filter((o) => o.r > 22 && !used.some((u) => Math.hypot(u.x - o.x, u.z - o.z) < 120));
        const o = cand[Math.floor(R() * cand.length)];
        p = o ? { x: o.x, z: o.z } : null;
        if (p) used.push(p);
      } else p = water(kind === 'riff' || kind === 'kristall' ? 14 : 24, 170);
      if (!p) continue;
      const s = 0.9 + R() * 0.6;
      const mk = MARK[kind];
      if (mk) zn.marks.push({ kind: mk, x: p.x, z: p.z, s: kind === 'wrack' ? s + 0.2 : s, r: R() * 6.28 });
      if (kind === 'wrack') zn.debris.push({ x: p.x, z: p.z, r: 18, n: 7 });
      pois.push({ id: `${zn.id}-${kind}${i}`, name: names[i] ?? `${kind} ${i + 1}`, kind, x: Math.round(p.x), z: Math.round(p.z) });
    }
  }
  // --- Aussenposten: kleine sichere Liegeplätze weit draussen (eigener Zufall, damit der Rest gleich bleibt)
  const RP = rng(th.seed + 55);
  const posts: { x: number; z: number; r: number; name: string }[] = [];
  const marksAt = zn.marks.map((m) => ({ x: m.x, z: m.z }));
  for (let t = 0; t < 4000 && posts.length < th.posts.length; t++) {
    const x = (RP() * 2 - 1) * (lim - 60), z = (RP() * 2 - 1) * (lim - 60);
    if (ringOf(x, z) === 0 || landGap(x, z) < 48) continue;
    if (Math.hypot(x - zn.safe.x, z - zn.safe.z) < 520 || posts.some((o) => Math.hypot(o.x - x, o.z - z) < 520)) continue;
    if ([...used, ...marksAt].some((u) => Math.hypot(u.x - x, u.z - z) < 90)) continue;
    posts.push({ x: Math.round(x), z: Math.round(z), r: 32, name: th.posts[posts.length] });
  }
  zn.outposts = posts;

  // die grössten Aussen-Inseln tragen Namen
  [...outer].sort((a, b) => b.r - a.r).slice(0, th.isles.length).forEach((o, i) =>
    pois.push({ id: `${zn.id}-insel${i}`, name: th.isles[i], kind: 'insel', x: Math.round(o.x), z: Math.round(o.z) }));
  zn.pois = pois;

  // --- Gegner-Reviere: Rudel von 1–4 Gegnern, oft bei einem Ort
  const guard = pois.filter((p) => p.kind !== 'insel' && ringOf(p.x, p.z) > 0);
  // Gegner bleiben den Aussenposten fern
  const dens: { x: number; z: number }[] = posts.map((o) => ({ x: o.x, z: o.z }));
  const serpCap = zn.foes.filter((f) => f.kind === 'serpent').length + 2;
  for (let k = 0; k < th.packs; k++) {
    const g = guard.length && R() < 0.45 ? guard[Math.floor(R() * guard.length)] : null;
    const c = water(28, 150, g ? { x: g.x, z: g.z, r: 75 } : undefined, dens, 30) ?? water(28, 110, undefined, dens, 30);
    if (!c) continue;
    const ring = ringOf(c.x, c.z);
    for (const m of th.pack(ring, R)) {
      // Schlammaale bleiben selten: höchstens zwei zusätzliche je Seegebiet
      if (m.kind === 'serpent' && zn.foes.filter((f) => f.kind === 'serpent').length >= serpCap) m.kind = 'jelly';
      const a = R() * Math.PI * 2, d = 8 + R() * 22;
      zn.foes.push({ kind: m.kind, x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d, design: m.design });
    }
  }
  posts.forEach((o, i) => zn.pois.push({ id: `${zn.id}-posten${i}`, name: o.name, kind: 'posten', x: o.x, z: o.z }));
}
