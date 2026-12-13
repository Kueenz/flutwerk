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
};

/** Farbe der schillernden Variante je Art (Multiplikator auf die Grundfarben) */
export const SHINY_TINT: Record<string, string> = { jelly: '#8ff4ff', serpent: '#ffd890', crab: '#9ad8ff', worm: '#ff9cf2', kraken: '#ffffff' };
/** Album-Stück je schillernder Art */
export const SHINY_TROPHY: Record<string, string> = { jelly: 'schillerkern', serpent: 'schillerzahn', crab: 'schillerschere', worm: 'schillerdruese' };

const BASE_NAME: Record<FoeKind, string> = { jelly: 'Leuchtqualle', serpent: 'Schlammaal', raider: 'Plünderer', crab: 'Rostkrebs', worm: 'Säurewurm', kraken: 'Tiefenkalmar' };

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
  const n = BASE_NAME[kind];
  if (rank === 'legend') return LEGENDS[zone]?.name ?? n;
  if (rank === 'shiny') return `${kind === 'jelly' ? 'Schillernde' : 'Schillernder'} ${n}`;
  if (rank === 'elite') return `Elite-${n}`;
  return n;
}
