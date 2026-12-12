// Treffer-Test ohne Browser: ein Testschiff legt sich neben einen Gegner und feuert mehrere Breitseiten.
// Zählt, wie viele Kugeln der Server als Treffer wertet. Aufruf: node scripts/foehits.mjs [jelly|serpent|raider]
import WebSocket from 'ws';

const URL = process.env.WS || 'ws://localhost:2567/ws';
const KIND = { jelly: 0, serpent: 1, raider: 2, crab: 3, worm: 4 }[process.argv[2] || 'jelly'];
const ZONE = process.env.ZONE || 'bucht';
const AMMO = process.env.AMMO || 'iron';
const ws = new WebSocket(URL);
let me = 0, foe = null, shots = 0, hits = 0, dmg = 0;
const st = (x, z, h) => ws.send(JSON.stringify({ t: 'st', x, z, h, s: 0, hp: 1e4, mhp: 1e4, alive: true }));
ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', v: 3, zone: ZONE, info: { name: 'Tester', ship: process.env.SHIP || 'kutter', sail: 'klassisch', level: 5, tag: null, armor: 0 } })));
ws.on('message', (d) => {
  const m = JSON.parse(String(d));
  if (m.t === 'welcome') me = m.id;
  if (m.t === 'snap' && m.e) {
    const rows = m.e.filter((r) => r[1] === KIND && r[8] & 1);
    const r = foe ? m.e.find((x) => x[0] === foe.id) : rows[0];
    if (r) foe = { id: r[0], x: r[2], z: r[3], hp: r[6] };
  }
  if (m.t === 'shot' && m.from === me) shots++;
  if (m.t === 'ehit' && m.from === me) { hits++; dmg += m.dmg; }
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(1500);
for (let v = 0; v < 6 && foe; v++) {
  // 22 m westlich des Gegners, Bug nach Norden: Gegner liegt an Backbord (+x)
  for (let k = 0; k < 4; k++) { st(foe.x - 22, foe.z, 0); await wait(90); }
  ws.send(JSON.stringify({ t: 'fire', side: 1, foe: foe.id, ammo: AMMO, dmg: Number(process.env.DMG || 34), crit: Number(process.env.CRIT || 0.1), range: 40, reload: 3, burn: 6, beast: 1 }));
  await wait(3200);
}
await wait(1000);
console.log(`[${ZONE}] Gegner ${process.argv[2] || 'jelly'} (${AMMO}) #${foe && foe.id}: ${shots} Kugeln, ${hits} Treffer, ${dmg} Schaden, Rumpf jetzt ${foe && foe.hp}`);
ws.close();
