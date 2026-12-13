// Seekarten-Raster: 20 × 20 Felder à 100 m. Spalten A–T (West → Ost), Zeilen 1–20 (Nord → Süd).
// Beispiel: «Leuchtalgen-Meer D17». Reine Rechnerei – Spiel und Server nutzen sie gleich.
import { HALF, WORLD } from '../config';

export const CELL = 100;
export const NCELL = Math.round(WORLD / CELL);
export const COLS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.slice(0, NCELL);

const idx = (v: number) => Math.max(0, Math.min(NCELL - 1, Math.floor((v + HALF) / CELL)));

/** Feld an einer Stelle, z. B. «D17» */
export function cellOf(x: number, z: number) { return `${COLS[idx(x)]}${idx(z) + 1}`; }

/** Mitte eines Feldes («D17» → x, z); null bei ungültiger Angabe */
export function cellCenter(label: string): { x: number; z: number } | null {
  const m = /^([A-Za-z])\s*(\d{1,2})$/.exec(label.trim());
  if (!m) return null;
  const i = COLS.indexOf(m[1].toUpperCase()), j = Number(m[2]) - 1;
  if (i < 0 || j < 0 || j >= NCELL) return null;
  return { x: -HALF + (i + 0.5) * CELL, z: -HALF + (j + 0.5) * CELL };
}

/** liegt die Stelle im genannten Feld? */
export const inCell = (x: number, z: number, label: string) => cellOf(x, z) === label.toUpperCase();

/** Himmelsrichtung von a nach b (für Hinweise wie «Nordost, 420 m») */
export function bearing(ax: number, az: number, bx: number, bz: number) {
  const a = Math.atan2(bx - ax, -(bz - az)); // 0 = Nord, im Uhrzeigersinn
  const names = ['Nord', 'Nordost', 'Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest'];
  return names[(Math.round(a / (Math.PI / 4)) + 8) % 8];
}
