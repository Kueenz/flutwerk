// Seltene Begegnungen (gemeinsam für Spiel und Server): Elite, schillernde Varianten und die Legenden der Seegebiete.
import type { FoeKind } from './protocol';

export type Rank = 'normal' | 'elite' | 'shiny' | 'legend';

/** Aufschläge je Seltenheit (auf die Werte des Seegebiets) */
export const RANK_MOD: Record<Rank, { hp: number; xp: number; gold: number; lvl: number; dmg: number; size: number }> = {
  normal: { hp: 1, xp: 1, gold: 1, lvl: 0, dmg: 1, size: 1 },
  elite: { hp: 2.4, xp: 2.5, gold: 2.5, lvl: 2, dmg: 1.35, size: 1.22 },
  shiny: { hp: 1.6, xp: 3, gold: 3, lvl: 1, dmg: 1.1, size: 1.12 },
  legend: { hp: 7, xp: 9, gold: 9, lvl: 6, dmg: 1.55, size: 1.75 },
};

/** Grundchance je Wiedererscheinen */
export const SHINY_CHANCE = 1 / 70;
export const LEGEND_CHANCE = 0.018;

export interface LegendDef {
  zone: string; kind: FoeKind; name: string; trophy: string; tint: string; glow: string; lore: string;
}
/** Je Seegebiet eine Legende – taucht nur in den äusseren Ringen auf, immer nur eine gleichzeitig */
export const LEGENDS: Record<string, LegendDef> = {
  bucht: { zone: 'bucht', kind: 'jelly', name: 'Perlmuttqualle', trophy: 'perlmuttherz', tint: '#fff2fa', glow: '#ffd6f4',
    lore: 'Ihre Glocke ist aus Perlmutt gewachsen: Schicht um Schicht Aragonit (CaCO₃), so dünn, dass das Licht daran Farben bricht.' },
  leucht: { zone: 'leucht', kind: 'serpent', name: 'Sternenaal', trophy: 'sternenschuppe', tint: '#5a6cff', glow: '#9ab4ff',
    lore: 'Auf seinen Schuppen leuchten Punkte wie Sterne. Luciferin wird von Luciferase mit Sauerstoff umgesetzt – kaltes Licht ohne Wärme.' },
  rost: { zone: 'rost', kind: 'crab', name: 'Ankerbrecher', trophy: 'ankerbrecherschere', tint: '#7d8a96', glow: '#ffb070',
    lore: 'Ein Krebs mit einem Panzer aus Eisenoxid. Seine Schere bricht Ankerketten – Rost (Fe₂O₃·nH₂O) ist spröde, aber dieser hier ist dicht wie Stein.' },
  schwefel: { zone: 'schwefel', kind: 'worm', name: 'Goldwurm', trophy: 'goldwurmzahn', tint: '#ffd23a', glow: '#ffe890',
    lore: 'Schimmert golden – doch es ist Pyrit (FeS₂), Katzengold. Er frisst sich durch die Schwefelschlote und schwitzt Kristalle aus.' },
  nebel: { zone: 'nebel', kind: 'ray', name: 'Silberschwinge', trophy: 'silberflosse', tint: '#f0fbff', glow: '#bff4ff',
    lore: 'Zieht lautlos durch den Dunst und lässt Regen zurück. Silberiodid (AgI) hat fast dasselbe Kristallgitter wie Eis – feinste Körnchen davon genügen, damit Wolken abregnen.' },
  eis: { zone: 'eis', kind: 'serpent', name: 'Nordlichtaal', trophy: 'nordlichtschuppe', tint: '#8affd0', glow: '#6affc0',
    lore: 'Seine Haut flackert wie ein Polarlicht. Dort regen Teilchen des Sonnenwinds Sauerstoffatome an – sie leuchten grün bei 557,7 nm, Stickstoff violett-blau.' },
  abgrund: { zone: 'abgrund', kind: 'worm', name: 'Riesenröhrenwurm', trophy: 'roehrenwurmkrone', tint: '#ff3a4a', glow: '#ff7a8a',
    lore: 'Lebt an Schwarzen Rauchern, wo nie Licht hinkommt. Bakterien in seinem Körper gewinnen Energie aus Schwefelwasserstoff – Chemosynthese statt Photosynthese. Rot ist er vom Hämoglobin.' },
  mahlstrom: { zone: 'mahlstrom', kind: 'crab', name: 'Donnerkrebs', trophy: 'donnerschere', tint: '#c8d8ff', glow: '#8ad0ff',
    lore: 'Sein Panzer knistert. Ein Blitz heizt die Luft auf rund 30 000 °C; dabei verbinden sich N₂ und O₂ zu Stickoxiden – Gewitter düngen das Meer mit Nitrat.' },
  glut: { zone: 'glut', kind: 'drake', name: 'Aschenkaiser', trophy: 'aschenkrone', tint: '#3a3034', glow: '#ff6a2a',
    lore: 'Seine Schuppen sind Obsidian: Lava, die im Wasser so schnell erstarrt, dass keine Kristalle wachsen konnten – ein Glas aus rund 70 % SiO₂, schärfer als Stahl.' },
  sternen: { zone: 'sternen', kind: 'jelly', name: 'Galaxienqualle', trophy: 'galaxienherz', tint: '#8a7aff', glow: '#c8b0ff',
    lore: 'In ihrer Glocke drehen sich Lichtpunkte wie Spiralarme. Kohlenstoff, Sauerstoff, Eisen – fast alles, woraus sie besteht, wurde einst im Inneren von Sternen fusioniert. So wie du.' },
};

/** Abarten je Seegebiet: dieselbe Art, eigener Name und eigene Färbung (Multiplikator auf die Grundfarben) */
export interface Skin { name: string; tint: string; f?: boolean }
export const SKINS: Record<string, Partial<Record<FoeKind, Skin>>> = {
  nebel: {
    jelly: { name: 'Nebelqualle', tint: '#c8f0e4', f: true }, serpent: { name: 'Nebelaal', tint: '#a8c0b8' }, crab: { name: 'Bleicher Krebs', tint: '#d0dcd4' },
    raider: { name: 'Geisterpirat', tint: '#ffffff' }, ray: { name: 'Nebelrochen', tint: '#c0dcd8' },
  },
  glut: {
    jelly: { name: 'Magmaqualle', tint: '#ff9a4a', f: true }, serpent: { name: 'Glutaal', tint: '#c8603a' }, crab: { name: 'Lavakrebs', tint: '#8a4a3a' },
    worm: { name: 'Schlackenwurm', tint: '#9a6a4a' }, raider: { name: 'Glutkorsar', tint: '#ffffff' }, drake: { name: 'Lavadrache', tint: '#d88a6a' },
  },
  sternen: {
    jelly: { name: 'Sternenqualle', tint: '#a8b0ff', f: true }, serpent: { name: 'Kometenaal', tint: '#8a9ae0' }, crab: { name: 'Meteorkrebs', tint: '#8a88b0' },
    worm: { name: 'Nebulawurm', tint: '#a07ad0' }, raider: { name: 'Sternenräuber', tint: '#ffffff' }, ray: { name: 'Sternenrochen', tint: '#8a90ff' }, drake: { name: 'Kometendrache', tint: '#7a8ae8' },
  },
  eis: {
    jelly: { name: 'Frostqualle', tint: '#d8f4ff', f: true }, serpent: { name: 'Eisaal', tint: '#b8e0ff' },
    crab: { name: 'Packeiskrebs', tint: '#e0f0ff' }, raider: { name: 'Eispirat', tint: '#ffffff' },
  },
  abgrund: {
    jelly: { name: 'Abgrundqualle', tint: '#9a6aff', f: true }, worm: { name: 'Tiefseewurm', tint: '#7a5aa8' }, serpent: { name: 'Laternenaal', tint: '#6a6aa0' },
    crab: { name: 'Tiefseeassel', tint: '#8a7aa0', f: true }, raider: { name: 'Abgrundkorsar', tint: '#ffffff' },
  },
  mahlstrom: {
    jelly: { name: 'Gewitterqualle', tint: '#a8c0ff', f: true }, serpent: { name: 'Sturmaal', tint: '#8a98b0' }, crab: { name: 'Strudelkrebs', tint: '#9aa8b8' },
    worm: { name: 'Sturmwurm', tint: '#8aa0a8' }, raider: { name: 'Mahlstrom-Kaperer', tint: '#ffffff' },
  },
};
export const skinOf = (zone: string, kind: FoeKind): Skin | undefined => SKINS[zone]?.[kind];

/** Farbe der schillernden Variante je Art (Multiplikator auf die Grundfarben) */
export const SHINY_TINT: Record<string, string> = { jelly: '#8ff4ff', serpent: '#ffd890', crab: '#9ad8ff', worm: '#ff9cf2', kraken: '#ffffff', ray: '#a8ffd8', drake: '#8ac8ff' };
/** Album-Stück je schillernder Art */
export const SHINY_TROPHY: Record<string, string> = { jelly: 'schillerkern', serpent: 'schillerzahn', crab: 'schillerschere', worm: 'schillerdruese', ray: 'schillerflosse', drake: 'schillerschuppe' };

const BASE_NAME: Record<FoeKind, string> = { jelly: 'Leuchtqualle', serpent: 'Schlammaal', raider: 'Plünderer', crab: 'Rostkrebs', worm: 'Säurewurm', kraken: 'Tiefenkalmar', ray: 'Sturmrochen', drake: 'Glutdrache' };

export interface RollCtx { kind: FoeKind; zone: string; ring: number; night: number; storm: number; legendAlive: boolean; shinyMul: number; legendMul: number; eliteAdd: number }

/** Seltenheit beim (Wieder-)Erscheinen auswürfeln */
export function rollRank(R: () => number, c: RollCtx): Rank {
  if (c.kind === 'kraken') return 'normal';
  const lg = LEGENDS[c.zone];
  if (lg && lg.kind === c.kind && c.ring >= 1 && !c.legendAlive && R() < LEGEND_CHANCE * c.legendMul * (c.ring >= 2 ? 1.6 : 1)) return 'legend';
  if (c.kind !== 'raider' && R() < SHINY_CHANCE * c.shinyMul) return 'shiny';
  return R() < 0.08 + c.night * 0.08 + c.storm * 0.14 + c.eliteAdd ? 'elite' : 'normal';
}

export function rankName(kind: FoeKind, rank: Rank, zone: string) {
  const sk = skinOf(zone, kind), n = sk?.name ?? BASE_NAME[kind];
  if (rank === 'legend') return LEGENDS[zone]?.name ?? n;
  if (rank === 'shiny') return `${sk ? (sk.f ? 'Schillernde' : 'Schillernder') : kind === 'jelly' ? 'Schillernde' : 'Schillernder'} ${n}`;
  if (rank === 'elite') return `Elite-${n}`;
  return n;
}
