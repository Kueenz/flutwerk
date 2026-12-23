// Balance-Übersicht: Spielerwerte beim Betreten jedes Seegebiets gegen die Gegner dort (echte Formeln aus progress.ts / zones.ts).
// Aufruf: npx tsx scripts/balance.ts
import { newProgress, computeStats, xpNext, upgradeCost, UPGRADES, UpKey, SHIPS, ShipKey } from '../src/game/progress';
import { ZONES, ZoneId, tierAt } from '../src/world/zones';

const big = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)}k` : n.toFixed(n < 10 ? 2 : 0);
const builds: { zone: ZoneId; level: number; ship: ShipKey; up: number; tal: Record<string, number>; crew: string[] }[] = [
  { zone: 'schwefel', level: 10, ship: 'sturmvogel', up: 8, tal: { k1: 5, n4: 4 }, crew: ['jola', 'bodo', 'mara'] },
  { zone: 'nebel', level: 13, ship: 'flutbrecher', up: 9, tal: { k1: 5, k2: 3, n4: 4 }, crew: ['jola', 'bodo', 'mara'] },
  { zone: 'eis', level: 16, ship: 'sturmrufer', up: 11, tal: { k1: 5, k2: 5, n4: 5 }, crew: ['jola', 'bodo', 'mara', 'bjarne'] },
  { zone: 'eis', level: 16, ship: 'flutbrecher', up: 11, tal: { k1: 5, k2: 5, n4: 5 }, crew: ['jola', 'bodo', 'mara', 'bjarne'] },
  { zone: 'eis', level: 20, ship: 'dampffregatte', up: 14, tal: { k1: 5, k2: 5, k4: 5, n4: 4 }, crew: ['jola', 'bodo', 'mara', 'bjarne'] },
  { zone: 'abgrund', level: 24, ship: 'panzerkreuzer', up: 17, tal: { k1: 5, k2: 5, k4: 5, k5: 5, n4: 3 }, crew: ['jola', 'bodo', 'mara', 'bjarne', 'perla'] },
  { zone: 'mahlstrom', level: 32, ship: 'leviathan', up: 20, tal: { k1: 5, k2: 5, k4: 5, k5: 5, k6: 1, n1: 5, n4: 5 }, crew: ['jola', 'bodo', 'mara', 'bjarne', 'perla'] },
  { zone: 'mahlstrom', level: 44, ship: 'glimmertitan', up: 25, tal: { k1: 5, k2: 5, k4: 5, k5: 5, k6: 1, n1: 5, n4: 5, n2: 3, n5: 5, n6: 1, h1: 3 }, crew: ['jola', 'bodo', 'mara', 'bjarne', 'perla'] },
  { zone: 'glut', level: 40, ship: 'leviathan', up: 23, tal: { k1: 5, k2: 5, k4: 5, k5: 5, k6: 1, n1: 5, n4: 5, n2: 3, n5: 5 }, crew: ['jola', 'bodo', 'mara', 'bjarne', 'perla'] },
  { zone: 'glut', level: 42, ship: 'glimmertitan', up: 24, tal: { k1: 5, k2: 5, k4: 5, k5: 5, k6: 1, n1: 5, n4: 5, n2: 3, n5: 5, n6: 1 }, crew: ['jola', 'bodo', 'mara', 'bjarne', 'perla'] },
  { zone: 'glut', level: 50, ship: 'glutbrecher', up: 27, tal: { k1: 5, k2: 5, k4: 5, k5: 5, k6: 1, n1: 5, n4: 5, n2: 3, n5: 5, n6: 1, h1: 3 }, crew: ['jola', 'bodo', 'mara', 'bjarne', 'perla'] },
  { zone: 'sternen', level: 50, ship: 'glutbrecher', up: 27, tal: { k1: 5, k2: 5, k4: 5, k5: 5, k6: 1, n1: 5, n4: 5, n2: 3, n5: 5, n6: 1, h1: 3 }, crew: ['jola', 'bodo', 'mara', 'bjarne', 'perla'] },
  { zone: 'sternen', level: 60, ship: 'sternenkoloss', up: 32, tal: { k1: 5, k2: 5, k4: 5, k5: 5, k6: 1, n1: 5, n4: 5, n2: 3, n5: 5, n6: 1, h1: 3 }, crew: ['jola', 'bodo', 'mara', 'bjarne', 'perla'] },
];
const FOES = { jelly: { hp: 260, xp: 40, gold: 22 }, crab: { hp: 900, xp: 110, gold: 55 }, raider: { hp: 700, xp: 120, gold: 80 }, ray: { hp: 1100, xp: 175, gold: 105 }, drake: { hp: 2000, xp: 300, gold: 190 } };
console.log('Zone      Lvl Schiff         Up | Rumpf   Panz Tempo | Schaden/s | TTK Qualle Krebs Plünd Rochen Drache (Ring1) | Überleben* | Gold/Kill EP/Kill  Kills/Stufe');
for (const b of builds) {
  const p = newProgress();
  p.level = b.level; p.ship = b.ship; p.crew = b.crew; p.tal = b.tal;
  for (const k of Object.keys(p.up) as UpKey[]) p.up[k] = b.up;
  const st = computeStats(p);
  const zn = ZONES[b.zone], t = tierAt(zn, 500, 0); // Ring 1
  const dps = 3 * 34 * st.dmgMul / st.reload;
  const ttk = (k: keyof typeof FOES) => (FOES[k].hp * t.hp / dps).toFixed(1);
  const surv = st.maxHp / (1 - st.armor) / t.dmg;
  const gold = 55 * t.reward * st.goldMul, xp = 90 * t.reward * st.xpMul;
  const B = zn.boss!, bt = B.hp / dps / 1.0, bs = st.maxHp / (1 - st.armor) / (78 * B.dmgMul);
  console.log(`${b.zone.padEnd(9)} ${String(b.level).padStart(3)} ${b.ship.padEnd(14)} ${String(b.up).padStart(2)} | ${big(st.maxHp).padStart(7)} ${(st.armor * 100).toFixed(0).padStart(3)}% ${st.speed.toFixed(1).padStart(5)} | ${big(dps).padStart(9)} | ${ttk('jelly').padStart(10)} ${ttk('crab').padStart(5)} ${ttk('raider').padStart(5)} ${ttk('ray').padStart(5)} ${ttk('drake').padStart(5)}        | ${big(surv).padStart(10)} | ${big(gold).padStart(9)} ${big(xp).padStart(7)}  ${(xpNext(b.level) / xp).toFixed(0).padStart(5)} | Boss ${bt.toFixed(0)}s, hält ${bs.toFixed(1)} Salven, Schild ${big(st.shield)} Blitz ${big(st.zap)}×${st.zapN}`);
}
console.log('* Überleben = Rumpf / (1 − Panzerung) / Schadensfaktor der Zone – höher ist leichter\n');
console.log('Ausbaukosten (Kanonenrohre):', [5, 10, 15, 20, 24, 29, 34].map((l) => `${l + 1}: ${JSON.stringify(upgradeCost('cannons', l))}`).join('  '));
console.log('Schiffe:', (['dampffregatte', 'panzerkreuzer', 'leviathan', 'glimmertitan', 'glutbrecher', 'sternenkoloss'] as ShipKey[]).map((k) => `${SHIPS[k].name} L${SHIPS[k].level} ${big(SHIPS[k].cost.gold ?? 0)}`).join(' · '));
console.log('EP bis nächste Stufe:', [10, 16, 20, 24, 28, 32, 38, 44, 50, 56, 60, 64].map((l) => `L${l}: ${big(xpNext(l))}`).join(' · '));
let sum = 0; for (const k of Object.keys(UPGRADES) as UpKey[]) for (let l = 10; l < 35; l++) sum += upgradeCost(k, l).gold ?? 0;
console.log('Alle Ausbauten 11–35 zusammen:', big(sum), 'Gold');
