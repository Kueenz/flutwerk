// Gemeinsame Typen für den Kampf.
import * as THREE from 'three';

export type Faction = 'player' | 'enemy';
export type AmmoKind = 'iron' | 'fire';
export type DamageKind = 'ball' | 'fire' | 'harpoon' | 'bite' | 'spit' | 'burn';

/** Alles, was getroffen werden kann: Spielerschiff, Monster, Plünderer */
export interface Unit {
  readonly id: number;
  readonly name: string;
  readonly faction: Faction;
  level: number;
  x: number; z: number;
  vx: number; vz: number;
  hp: number; maxHp: number;
  alive: boolean;
  /** grober Radius für Auswahl und Nahkampf */
  radius: number;
  /** Höhe, auf die gezielt wird */
  aimY: number;
  /** Schiff oder Wesen? (Harpunen wirken auf Wesen stärker) */
  isCreature: boolean;
  burning: number;
  hooked: number;
  hitTest(x: number, z: number, pad: number): boolean;
  /** Objekt für Auswahlring und Namensschild */
  readonly object3d: THREE.Object3D;
}

let nextId = 1;
export const newId = () => nextId++;

export const AMMO = {
  iron: { name: 'Eisenkugel', dmg: 34, burn: 0, color: '#2b2e33' },
  fire: { name: 'Brandkugel', dmg: 24, burn: 6, color: '#ff8a3a' },
} as const;
