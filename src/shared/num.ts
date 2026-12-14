// Grosse Zahlen lesbar: 12'345 · 123k · 1,23 Mio · 4,5 Mrd
export function big(n: number): string {
  const a = Math.abs(n);
  if (a < 1e5) return Math.round(n).toLocaleString('de-CH');
  if (a < 1e6) return `${Math.round(n / 1e3)}k`;
  if (a < 1e9) return `${(n / 1e6).toFixed(a < 1e7 ? 2 : 1).replace('.', ',')} Mio`;
  if (a < 1e12) return `${(n / 1e9).toFixed(a < 1e10 ? 2 : 1).replace('.', ',')} Mrd`;
  return `${(n / 1e12).toFixed(2).replace('.', ',')} Bio`;
}
