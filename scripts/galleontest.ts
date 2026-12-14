// Server-Test ohne Browser: Goldgaleone fährt ihren Kurs, Begleitschiffe folgen, beim Versenken kommt die Truhe.
// Aufruf: npx tsx scripts/galleontest.ts [zone]
import { World } from '../server/world';
import { ZONES, ZoneId } from '../src/world/zones';
import { killReward, headPrice, wreckOf, cleanWreck } from '../src/shared/pvp';

const zone = (process.argv[2] ?? 'bucht') as ZoneId;
process.env.FW_EVENT = 'goldflotte';
const said: string[] = [];
let killed: string | null = null;
const w = new World({
  shot() {}, hitPlayer() {}, hitFoe() {},
  killFoe: (f) => { killed = `${f.galleon ? 'Goldgaleone' : f.kind} bei ${Math.round(f.x)},${Math.round(f.z)}`; },
  say: (t) => said.push(t),
}, ZONES[zone]);
const dt = 0.05;
const step = (sec: number) => { for (let t = 0; t < sec; t += dt) { w.tick(dt); w.update(dt, []); } };
step(1.2);
const g = w.foes.find((f) => f.galleon);
if (!g) { console.log('FEHLER: keine Galeone', said); process.exit(1); }
const esc = w.foes.filter((f) => f.follow === g.id);
console.log(`${zone}: Galeone HP ${g.maxHp}, Stufe ${g.level}, Kurs ${g.route?.length} Punkte, Begleiter ${esc.length}`);
const p0 = { x: g.x, z: g.z };
let maxStuck = 0, path = 0, lx = g.x, lz = g.z;
for (let s = 0; s < 240; s++) {
  step(1);
  path += Math.hypot(g.x - lx, g.z - lz); lx = g.x; lz = g.z;
  maxStuck = Math.max(maxStuck, g.stuck);
  if (!w.foes.includes(g)) break;
}
const escD = esc.filter((e) => w.foes.includes(e)).map((e) => Math.round(Math.hypot(e.x - g.x, e.z - g.z)));
console.log(`nach 240 s: Wegpunkt ${g.routeI}/${g.route?.length}, gefahren ${Math.round(path)} m (Start ${Math.round(p0.x)},${Math.round(p0.z)} → ${Math.round(g.x)},${Math.round(g.z)}), Begleiter-Abstand ${escD.join(', ')} m`);
// versenken
g.dmgBy.set(1, Date.now());
w.damage(g, 1, g.hp + 10, 'iron', g.x, g.z);
console.log('versenkt:', killed, '| Meldungen:', said.slice(-2).join(' / '));
// Regeln
console.log('Belohnung Stufe 8 vs 8, Serie 1:', JSON.stringify(killReward({ killerLv: 8, victimLv: 8, streak: 1, victimStreak: 0, revenge: false, mul: 1 })));
console.log('Rache + Gesuchter (Serie 4), Event ×2:', JSON.stringify(killReward({ killerLv: 8, victimLv: 10, streak: 2, victimStreak: 4, revenge: true, mul: 2 })));
console.log('Abschlachten (14 vs 6):', JSON.stringify(killReward({ killerLv: 14, victimLv: 6, streak: 1, victimStreak: 0, revenge: false, mul: 1 })));
console.log('Kopfgeld Serie 3/5 Stufe 11:', headPrice(3, 11), headPrice(5, 11));
console.log('Wrackgut 960 Gold verloren:', JSON.stringify(wreckOf(960, { schwefel: 14, schrott: 17, perlmutt: 300 }, 46)));
console.log('Betrug abgefangen:', JSON.stringify(cleanWreck({ gold: 1e9, glimmer: -5, res: { schwefel: 99, gold: 5, x: 'a' } })));
