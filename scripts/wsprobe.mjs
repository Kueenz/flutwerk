// Kurzer Verbindungstest gegen den lokalen Server: meldet Gegner, Uhr und Sturm aus den Schnappschüssen.
import WebSocket from 'ws';
const ws = new WebSocket('ws://localhost:2567/ws');
let n = 0;
ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', v: 2, info: { name: 'Sonde', ship: 'kutter', sail: 'klassisch', level: 4, tag: null, armor: 0 } })));
ws.on('message', (d) => {
  const m = JSON.parse(String(d));
  if (m.t === 'snap' && ++n === 3) {
    console.log('Gegner:', m.e.length, 'Uhr:', m.hour, 'Sturm:', m.storm);
    console.log('Beispiel:', JSON.stringify(m.e.slice(0, 3)));
    ws.close();
  }
});
