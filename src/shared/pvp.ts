// PvP-Regeln: Ruhm, Ränge, Kopfgeld, Serien, Rache, Wrackgut. Spiel und Server rechnen mit denselben Zahlen.
import { bounty } from './protocol';

export interface RankDef { name: string; ruhm: number; color: string; sail?: string }
export const RANKS: RankDef[] = [
  { name: 'Schiffsjunge', ruhm: 0, color: '#c8d6d0' },
  { name: 'Kaperfahrer', ruhm: 50, color: '#8fe0cc', sail: 'kaperbrief' },
  { name: 'Freibeuter', ruhm: 150, color: '#ffd24a', sail: 'freibeuter' },
  { name: 'Seewolf', ruhm: 400, color: '#ff9a4a', sail: 'seewolf' },
  { name: 'Schrecken der Meere', ruhm: 1000, color: '#ff5a4a', sail: 'blutmond' },
  { name: 'Admiral der Tiefe', ruhm: 2500, color: '#c48aff', sail: 'admiral' },
];
export function rankOf(ruhm: number) {
  let i = 0;
  for (let k = 0; k < RANKS.length; k++) if (ruhm >= RANKS[k].ruhm) i = k;
  return i;
}

/** ab dieser Serie ist ein Kapitän «gesucht»: für alle auf der Karte sichtbar, mit Kopfgeld */
export const WANTED_AT = 3;
/** so viele Stufen Unterschied: kein Kopfgeld, kein Ruhm, kein Wrackgut (Schutz vor Abschlachten) */
export const GANK_GAP = 6;
/** Rache zählt so lange nach dem eigenen Untergang */
export const REVENGE_MS = 5 * 60_000;
/** Wrackgut treibt so lange */
export const WRECK_MS = 120_000;
/** Abstand, in dem Wrackgut geborgen werden kann (Server rechnet grosszügiger) */
export const GRAB_R = 9;

/** Preis auf den Kopf eines Gesuchten – wächst mit jeder weiteren Versenkung */
export const headPrice = (streak: number, level: number) => (streak < WANTED_AT ? 0 : Math.round((150 + level * 20) * (streak - WANTED_AT + 1)));

export interface KillReward { gold: number; xp: number; ruhm: number; head: number; gank: boolean; revenge: boolean }
/**
 * Belohnung für das Versenken eines Spielers.
 * streak = Serie des Siegers inklusive dieser Versenkung, victimStreak = Serie des Opfers vor dem Untergang.
 */
export function killReward(o: { killerLv: number; victimLv: number; streak: number; victimStreak: number; revenge: boolean; mul: number }): KillReward {
  const gank = o.killerLv - o.victimLv >= GANK_GAP;
  if (gank) return { gold: 0, xp: 0, ruhm: 0, head: 0, gank, revenge: false };
  const b = bounty(o.victimLv);
  const head = headPrice(o.victimStreak, o.victimLv);
  const rv = o.revenge ? 1.5 : 1;
  const ruhm = 10 + 3 * Math.max(0, o.victimLv - o.killerLv) + 2 * Math.min(Math.max(0, o.streak - 1), 5) + (head ? 10 : 0) + (o.revenge ? 5 : 0);
  return { gold: Math.round((b.gold * rv + head) * o.mul), xp: Math.round(b.xp * rv * o.mul), ruhm: Math.round(ruhm * o.mul), head: Math.round(head * o.mul), gank, revenge: o.revenge };
}

/** Rohstoffe, die im Wrackgut landen können */
export const WRECK_RES = ['schwefel', 'kalk', 'salz', 'schrott', 'algen', 'perlmutt', 'kupfer', 'salpeter', 'kryolith', 'mangan', 'neodym', 'silber', 'titan', 'iridium'] as const;
export interface WreckContent { gold: number; glimmer: number; res: Record<string, number> }
/** Was beim Untergang durch einen Spieler als Wrackgut im Wasser treibt: die Hälfte des versunkenen Goldes, 12 % der Ladung */
export function wreckOf(goldLost: number, res: Record<string, number>, glimmer: number): WreckContent {
  const out: Record<string, number> = {};
  for (const k of WRECK_RES) {
    const n = Math.min(30, Math.floor((res[k] ?? 0) * 0.12));
    if (n > 0) out[k] = n;
  }
  return { gold: Math.min(2000, Math.floor(goldLost * 0.5)), glimmer: Math.min(40, Math.floor(glimmer * 0.1)), res: out };
}
/** Wrackgut vom Spiel prüfen (Obergrenzen) */
export function cleanWreck(w: unknown): WreckContent {
  const o = (w && typeof w === 'object' ? w : {}) as Partial<WreckContent>;
  const n = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
  const res: Record<string, number> = {};
  const r = (o.res && typeof o.res === 'object' ? o.res : {}) as Record<string, unknown>;
  for (const k of WRECK_RES) { const v = n(r[k], 30); if (v) res[k] = v; }
  return { gold: n(o.gold, 2000), glimmer: n(o.glimmer, 40), res };
}
export const wreckEmpty = (w: WreckContent) => !w.gold && !w.glimmer && !Object.keys(w.res).length;

/** Schatztruhe der Goldgaleone (umkämpft: nur einer bekommt sie) */
export const GALLEON_CHEST: WreckContent = { gold: 1600, glimmer: 30, res: { perlmutt: 5, kupfer: 5, salpeter: 4, schrott: 6 } };

/** Serien-Titel für Meldungen */
export function streakTitle(n: number) {
  return n >= 10 ? 'Legende der Breitseite' : n >= 7 ? 'Schrecken der Meere' : n >= 5 ? 'Unaufhaltsam' : n >= WANTED_AT ? 'Gesucht' : n === 2 ? 'Doppelschlag' : '';
}
