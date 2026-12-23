// Gemeinsame Typen für den Kampf.
import * as THREE from 'three';

export type Faction = 'player' | 'enemy' | 'rival';
export type AmmoKind = 'iron' | 'fire' | 'acid' | 'lime' | 'frost' | 'chain';
export type DamageKind = 'ball' | 'fire' | 'acid' | 'lime' | 'frost' | 'chain' | 'harpoon' | 'bite' | 'spit' | 'burn' | 'bomb' | 'ink' | 'blitz' | 'glut' | 'moerser' | 'zap';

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
  /** Säure: nimmt mehr Schaden */
  corroded: number;
  /** Frost: langsamer */
  chilled: number;
  hitTest(x: number, z: number, pad: number): boolean;
  /** Objekt für Auswahlring und Namensschild */
  readonly object3d: THREE.Object3D;
}

let nextId = 1;
export const newId = () => nextId++;


