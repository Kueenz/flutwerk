// Nachrichten zwischen Spiel und Server (JSON über WebSocket).
import type { ShipKind, ShotAmmo } from './rules';
import type { WreckContent } from './pvp';
import type { Mark } from './attacks';

export const PROTO = 8;
export const MAX_PLAYERS = 20;
export const SNAP_HZ = 12;
export const STATE_HZ = 12;

/** Was andere über dich wissen müssen (ändert sich selten) */
export interface PlayerInfo {
  name: string;
  ship: ShipKind;
  sail: string;
  level: number;
  tag: string | null;
  /** Panzerung 0..0.55 – zieht der Getroffene selbst ab, steht nur zur Anzeige hier */
  armor: number;
  /** PvP-Rang 0..5 (shared/pvp.ts) */
  rank?: number;
}

/** Laufender Zustand (12× pro Sekunde) */
export interface PlayerState { x: number; z: number; h: number; s: number; hp: number; mhp: number; alive: boolean }

// --- Spiel → Server ---------------------------------------------------------
export type ClientMsg =
  | { t: 'hello'; v: number; info: PlayerInfo; zone?: string; token?: string }
  | { t: 'info'; info: PlayerInfo }
  | ({ t: 'st' } & PlayerState)
  /** target = Spieler-ID, foe = Gegner-ID (eins von beiden) */
  | { t: 'fire'; side: number; target?: number; foe?: number; ammo: ShotAmmo; dmg: number; range: number; reload: number; burn?: number; beast?: number; crit?: number; critMul?: number }
  | { t: 'harpoon'; target?: number; foe?: number; dmg: number; hold: number }
  /** Mörser: Bombe auf einen Punkt (Flächenschaden an Gegnern) */
  | { t: 'bomb'; kind: string; x: number; z: number; dmg: number; r: number; delay: number }
  /** Blitzspule: Kettenblitz auf Gegner (dmg am ersten Ziel, danach fallend) */
  | { t: 'zap'; foes: number[]; dmg: number }
  /** wreck: was als Wrackgut treiben soll (nur wenn ein Spieler versenkt hat) */
  | { t: 'sunk'; by: number | null; wreck?: WreckContent }
  /** Wrackgut oder Schatztruhe bergen */
  | { t: 'grab'; id: number }
  | { t: 'chat'; text: string }
  | { t: 'ping'; c: number };

// --- Server → Spiel ---------------------------------------------------------
export interface Snap { id: number; x: number; z: number; h: number; s: number; hp: number; mhp: number; alive: boolean }
export type ServerMsg =
  | { t: 'welcome'; id: number; room: number; time: number; name?: string; acct?: boolean; players: { id: number; info: PlayerInfo; st: PlayerState }[] }
  | { t: 'full' }
  | { t: 'join'; id: number; info: PlayerInfo }
  | { t: 'leave'; id: number }
  | { t: 'info'; id: number; info: PlayerInfo }
  /** e: Gegner [id, Art, x, z, Kurs, Fahrt, hp, maxHp, Flags, Stufe, Schiffsbauplan] · hour: Tageszeit · storm: 0..1 */
  | { t: 'snap'; time: number; p: [number, number, number, number, number, number, number, number][]; e?: number[][]; hour?: number; storm?: number }
  /** from < 0: ein Gegner (−ID) */
  | { t: 'shot'; from: number; kind: 'ball' | 'fire' | 'harpoon' | 'spit'; ammo: ShotAmmo; p0: [number, number, number]; p1: [number, number, number]; dur: number; delay: number; target: number }
  | { t: 'hit'; from: number; to: number; dmg: number; ammo: ShotAmmo | 'harpoon' | 'spit' | 'bite' | 'blitz' | 'glut' | 'moerser'; x: number; z: number; hold?: number }
  /** Angriff mit Ansage eines Gegners: Markierung auf dem Wasser, nach dur schlägt es ein (Schaden kommt als hit) */
  | { t: 'mark'; from: number; m: Mark }
  /** Kettenblitz eines Spielers: Gegner-IDs in der Reihenfolge des Überspringens */
  | { t: 'zap'; from: number; foes: number[] }
  | { t: 'ehit'; id: number; from: number; dmg: number; crit: boolean; x: number; z: number; bomb?: boolean }
  | { t: 'ekill'; id: number; kind: FoeKind; level: number; xp: number; gold: [number, number]; elite: boolean; ghost: boolean; boss: boolean; escort: boolean; rank?: string; galleon?: boolean; x: number; z: number; by: number[]; killer: number }
  | { t: 'event'; text: string }
  | { t: 'boom'; from: number; kind: string; x0: number; z0: number; x: number; z: number; r: number; delay: number }
  /**
   * Untergang. Mit Sieger: ruhm, streak (Serie des Siegers), head (Kopfgeld jetzt auf den Sieger), revenge, gank (kein Lohn),
   * ended (Serie des Opfers, die endete), claimed (eingelöstes Kopfgeld), crate (ID des Wrackguts)
   */
  | { t: 'sunk'; id: number; by: number | null; bounty: { gold: number; xp: number } | null; ruhm?: number; streak?: number; head?: number; revenge?: boolean; gank?: boolean; ended?: number; claimed?: number; crate?: number }
  /** Wrackgut / Schatztruhe treibt im Wasser */
  | { t: 'crate'; id: number; x: number; z: number; kind: 'wreck' | 'chest'; gold: number; from?: string }
  /** geborgen (by = Spieler) oder versunken (by = 0) */
  | { t: 'crategone'; id: number; by: number; kind: 'wreck' | 'chest'; w?: WreckContent }
  /** Rangliste des Raums: [id, versenkt, gesunken, Serie, Kopfgeld, beste Serie] */
  | { t: 'board'; rows: [number, number, number, number, number, number][] }
  | { t: 'chat'; from: number; name: string; text: string }
  | { t: 'sys'; text: string }
  | { t: 'deny'; reason: string }
  | { t: 'pong'; c: number; time: number };

/** Kopfgeld für das Versenken eines Spielers dieser Stufe */
export const bounty = (level: number) => ({ gold: 80 + level * 25, xp: 60 + level * 30 });

// --- Gegner in der gemeinsamen Welt ------------------------------------------
export type FoeKind = 'jelly' | 'serpent' | 'raider' | 'crab' | 'worm' | 'kraken' | 'ray' | 'drake';
export const FOE_CODE: Record<FoeKind, number> = { jelly: 0, serpent: 1, raider: 2, crab: 3, worm: 4, kraken: 5, ray: 6, drake: 7 };
export const FOE_KIND: FoeKind[] = ['jelly', 'serpent', 'raider', 'crab', 'worm', 'kraken', 'ray', 'drake'];
export const DESIGN_LIST: ShipKind[] = ['floss', 'kutter', 'schoner', 'fregatte', 'panzerbarke', 'irrlicht', 'sturmvogel', 'flutbrecher', 'glimmerklipper', 'nebelgaleone', 'nebelkaiserin', 'schillerschoner', 'kalmarjaeger', 'dampffregatte', 'panzerkreuzer', 'leviathan', 'glimmertitan', 'sturmrufer', 'drachenboot', 'glutbrecher', 'sternenkoloss'];
export const FoeFlag = { alive: 1, elite: 2, ghost: 4, boss: 8, warn: 16, lunge: 32, burn: 64, escort: 128, starboard: 256, shiny: 512, legend: 1024, galleon: 2048 } as const;
