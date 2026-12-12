// Netz-Ruckler-Test: Ein Schiff fährt mit 20 m/s, ab und zu kommen zwei Pakete fast gleichzeitig an.
// Ein Beobachter prüft, ob der Server die Position weiter mitführt (früher fror sie dabei ein).
// Aufruf: node scripts/jitter.mjs   (Server muss auf Port 2567 laufen)
import WebSocket from 'ws';

const URL = process.env.WS || 'ws://localhost:2567/ws';
const info = (name) => ({ name, ship: 'kutter', sail: 'klassisch', level: 5, tag: null, armor: 0 });
const join = (name) => new Promise((res) => {
  const ws = new WebSocket(URL);
  ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', v: 3, info: info(name) })));
  ws.on('message', function first(d) { const m = JSON.parse(String(d)); if (m.t === 'welcome') { ws.off('message', first); res({ ws, id: m.id }); } });
});

const fahrer = await join('Fahrer');
const beobachter = await join('Beobachter');
let seen = null;
beobachter.ws.on('message', (d) => { const m = JSON.parse(String(d)); if (m.t === 'snap') { const r = m.p.find((p) => p[0] === fahrer.id); if (r) seen = { x: r[1], z: r[2] }; } });

let x = 100, n = 0, worst = 0;
const send = () => fahrer.ws.send(JSON.stringify({ t: 'st', x, z: -200, h: Math.PI / 2, s: 20, hp: 1000, mhp: 1000, alive: true }));
const t0 = Date.now();
await new Promise((done) => {
  const iv = setInterval(() => {
    x += 20 / 12; n++;
    send();
    // Ruckler: jedes 8. Paket kommt doppelt, 5 ms später schon mit der nächsten Position
    if (n % 8 === 0) setTimeout(() => { x += 20 / 12; send(); }, 5);
    if (seen && Date.now() - t0 > 1500) worst = Math.max(worst, Math.abs(seen.x - x));
    if (Date.now() - t0 > 6000) { clearInterval(iv); done(); }
  }, 1000 / 12);
});
console.log(`gefahren: ${Math.round(x - 100)} m · grösster Rückstand beim Beobachter: ${worst.toFixed(1)} m (Fahrt in 0,2 s ≈ 4 m) → ${worst < 8 ? 'OK, Position folgt' : 'FEHLER, Position hängt'}`);
fahrer.ws.close(); beobachter.ws.close();
