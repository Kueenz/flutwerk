// Weltgrösse und globale Konstanten
export const WORLD = 2000; // Kantenlänge der Karte in Einheiten (1 Einheit ≈ 1 m)
export const HALF = WORLD / 2;
export const HM_RES = 1024; // Auflösung der Höhenkarte (≈ 2 m pro Zelle)
export const DEEP = -16; // Meeresboden im offenen Wasser

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
