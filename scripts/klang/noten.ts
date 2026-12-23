// Prüft die Melodien: Taktlänge, Akkordzahl, Umfang, Sprünge, betonte Noten im Akkord, Ähnlichkeit untereinander.
import { STUECKE, takte, akkord, dreiklang } from '../../src/ui/melodien';
let bad = 0; const keys: Record<string, string> = {};
for (const s of STUECKE) {
  let strong = 0, ok = 0, min = 99, max = 0, leap = 0, prev = 0; const iv: number[] = [], clash: string[] = [];
  for (const [t, c] of [[s.a, s.ac], [s.b, s.bc]]) {
    const T = takte(t, s.vz), C = c.split(' ').map(akkord);
    if (T.length !== 8 || C.length !== 8) { bad++; console.log(s.name, 'Takte', T.length, 'Akkorde', C.length); }
    t.split('|').forEach((bar, i) => { const n = [...bar.matchAll(/[A-Ga-gz](\d*)/g)].reduce((q, m) => q + Number(m[1] || 1), 0); if (n !== 6) { bad++; console.log(s.name, 'Takt', i + 1, 'hat', n, 'Achtel:', bar); } });
    T.forEach((bar, i) => bar.forEach((n) => {
      min = Math.min(min, n.m); max = Math.max(max, n.m); if (prev) { leap = Math.max(leap, Math.abs(n.m - prev)); iv.push(n.m - prev); } prev = n.m;
      const inCh = dreiklang(C[i]).includes(n.m % 12);
      if (n.at % 3 === 0) { strong++; if (inCh) ok++; else clash.push(`T${i + 1}:${n.at}`); }
      if (n.len >= 3 && !inCh) { bad++; console.log(s.name, 'lange Note neben dem Akkord, Takt', i + 1); }
    }));
  }
  keys[s.name] = iv.join(',');
  console.log(s.name.padEnd(24), s.art.padEnd(7), `Umfang ${min}–${max}, grösster Sprung ${leap}, betont im Akkord ${Math.round(ok / strong * 100)} %`, clash.join(' '));
}
const N = Object.entries(keys); for (const [i, [a, x]] of N.entries()) for (const [b, y] of N.slice(i + 1)) { const p = x.split(',').slice(0, 7).join(); if (y.includes(p)) { bad++; console.log('gleicher Anfang:', a, '/', b); } }
console.log(bad ? `${bad} Probleme` : 'Noten in Ordnung'); process.exit(bad ? 1 : 0);
