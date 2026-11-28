// Nachrichten zwischen Spiel und Server (JSON über WebSocket).
import type { ShipKind, ShotAmmo } from './rules';

export const PROTO = 1;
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
}

/** Laufender Zustand (12× pro Sekunde) */
export interface PlayerState { x: number; z: number; h: number; s: number; hp: number; mhp: number; alive: boolean }

// --- Spiel → Server ---------------------------------------------------------
export type ClientMsg =
  | { t: 'hello'; v: number; info: PlayerInfo }
  | { t: 'info'; info: PlayerInfo }
  | ({ t: 'st' } & PlayerState)
  | { t: 'fire'; side: number; target: number; ammo: ShotAmmo; dmg: number; range: number; reload: number }
  | { t: 'harpoon'; target: number; dmg: number; hold: number }
  | { t: 'sunk'; by: number | null }
  | { t: 'chat'; text: string }
  | { t: 'ping'; c: number };

// --- Server → Spiel ---------------------------------------------------------
export interface Snap { id: number; x: number; z: number; h: number; s: number; hp: number; mhp: number; alive: boolean }
export type ServerMsg =
  | { t: 'welcome'; id: number; room: number; time: number; players: { id: number; info: PlayerInfo; st: PlayerState }[] }
  | { t: 'full' }
  | { t: 'join'; id: number; info: PlayerInfo }
  | { t: 'leave'; id: number }
  | { t: 'info'; id: number; info: PlayerInfo }
  | { t: 'snap'; time: number; p: [number, number, number, number, number, number, number, number][] }
  | { t: 'shot'; from: number; kind: 'ball' | 'fire' | 'harpoon'; ammo: ShotAmmo; p0: [number, number, number]; p1: [number, number, number]; dur: number; delay: number; target: number }
  | { t: 'hit'; from: number; to: number; dmg: number; ammo: ShotAmmo | 'harpoon'; x: number; z: number; hold?: number }
  | { t: 'sunk'; id: number; by: number | null; bounty: { gold: number; xp: number } | null }
  | { t: 'chat'; from: number; name: string; text: string }
  | { t: 'sys'; text: string }
  | { t: 'deny'; reason: string }
  | { t: 'pong'; c: number; time: number };

/** Kopfgeld für das Versenken eines Spielers dieser Stufe */
export const bounty = (level: number) => ({ gold: 80 + level * 25, xp: 60 + level * 30 });
