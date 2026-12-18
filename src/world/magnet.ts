// Sog zum Schiff (Magnetspule): beim Grundradius genau wie früher,
// mit grösserem Radius zieht er weiter und kräftiger, damit auch Fernes in ein paar Sekunden ankommt.
export function magnetPull(dist: number, radius: number, base: number, speed: number) {
  if (dist >= radius || dist < 0.01) return 0;
  const s = Math.max(1, radius / base);
  return speed * s * ((1 - dist / radius) + 0.3 * (1 - 1 / s));
}
