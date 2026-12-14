// Verbindung zum Flutwerk-Server: Beitritt, eigener Zustand senden, Zustände der anderen puffern.
import { PROTO, STATE_HZ, PlayerInfo, PlayerState, ClientMsg, ServerMsg } from '../shared/protocol';

export interface Remote {
  id: number;
  info: PlayerInfo;
  /** Puffer aus Server-Schnappschüssen für weiche Bewegung */
  buf: { t: number; x: number; z: number; h: number; s: number }[];
  hp: number; mhp: number; alive: boolean;
}

export type NetStatus = 'aus' | 'verbinde' | 'online' | 'getrennt';

/** Standard-Adresse: gleicher Server, von dem die Seite kommt; im Entwicklungsmodus Port 2567 */
export function defaultServer() {
  const q = new URLSearchParams(location.search).get('server');
  if (q) return q;
  if (location.protocol === 'file:' || location.hostname.endsWith('claude.ai') || location.hostname.endsWith('claudeusercontent.com')) return '';
  const port = location.port === '5173' ? '2567' : location.port;
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.hostname}${port ? `:${port}` : ''}/ws`;
}

export class Net {
  private ws: WebSocket | null = null;
  status: NetStatus = 'aus';
  myId = 0;
  room = 0;
  readonly remotes = new Map<number, Remote>();
  /** Serverzeit minus lokale Zeit (geglättet) */
  private offset = 0;
  private offsetOk = false;
  rtt = 0;
  private stateT = 0;
  private pingT = 0;
  private retry = 0;
  private retryT = 0;
  private wanted = false;
  url = '';
  /** Konto-Schlüssel (der Server setzt dann den Kontonamen) und der Name, den der Server vergeben hat */
  token = '';
  myName = '';
  /** Seegebiet: jedes hat eigene Räume auf dem Server */
  zone = 'bucht';
  info: PlayerInfo | null = null;
  onMsg?: (m: ServerMsg) => void;
  onStatus?: (s: NetStatus, why?: string) => void;

  connect(url: string, info: PlayerInfo) {
    this.url = url; this.info = info; this.wanted = true;
    this.open();
  }
  disconnect() {
    this.wanted = false;
    clearTimeout(this.retryT);
    this.ws?.close();
    this.ws = null;
    this.remotes.clear();
    this.setStatus('aus');
  }

  private setStatus(s: NetStatus, why?: string) { this.status = s; this.onStatus?.(s, why); }

  private open() {
    if (!this.url || !this.info) return;
    this.setStatus('verbinde');
    let ws: WebSocket;
    try { ws = new WebSocket(this.url); } catch { this.setStatus('getrennt', 'Adresse ungültig'); return; }
    this.ws = ws;
    ws.onopen = () => { this.retry = 0; this.send({ t: 'hello', v: PROTO, info: this.info!, zone: this.zone, ...(this.token ? { token: this.token } : {}) }); };
    ws.onmessage = (e) => {
      let m: ServerMsg;
      try { m = JSON.parse(String(e.data)); } catch { return; }
      this.handle(m);
    };
    ws.onclose = (ev) => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.remotes.clear();
      // dasselbe Konto hat sich anderswo angemeldet: nicht zurückdrängeln
      if (ev.code === 4001) { this.wanted = false; this.setStatus('aus', 'Mit diesem Konto ist jetzt ein anderes Gerät auf See'); return; }
      if (!this.wanted) return;
      this.setStatus('getrennt');
      // erneut versuchen, mit wachsender Pause
      this.retry = Math.min(this.retry + 1, 6);
      this.retryT = window.setTimeout(() => this.open(), 1000 * 2 ** (this.retry - 1));
    };
    ws.onerror = () => { /* onclose folgt */ };
  }

  send(m: ClientMsg) { if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  get online() { return this.status === 'online'; }

  /** Serverzeit jetzt (ms) */
  serverNow() { return Date.now() + this.offset; }

  private handle(m: ServerMsg) {
    switch (m.t) {
      case 'welcome':
        this.myId = m.id; this.room = m.room; this.myName = m.name ?? this.info?.name ?? '';
        this.syncClock(m.time);
        this.remotes.clear();
        for (const p of m.players) this.remotes.set(p.id, { id: p.id, info: p.info, buf: [{ t: m.time, x: p.st.x, z: p.st.z, h: p.st.h, s: p.st.s }], hp: p.st.hp, mhp: p.st.mhp, alive: p.st.alive });
        this.setStatus('online');
        break;
      case 'join': this.remotes.set(m.id, { id: m.id, info: m.info, buf: [], hp: 1, mhp: 1, alive: true }); break;
      case 'leave': this.remotes.delete(m.id); break;
      case 'info': { const r = this.remotes.get(m.id); if (r) r.info = m.info; break; }
      case 'snap':
        this.syncClock(m.time);
        for (const [id, x, z, h, s, hp, mhp, alive] of m.p) {
          if (id === this.myId) continue;
          const r = this.remotes.get(id);
          if (!r) continue;
          r.buf.push({ t: m.time, x, z, h, s });
          if (r.buf.length > 30) r.buf.splice(0, r.buf.length - 30);
          r.hp = hp; r.mhp = mhp; r.alive = !!alive;
        }
        break;
      case 'pong': this.rtt = Date.now() - m.c; this.syncClock(m.time + this.rtt / 2); break;
    }
    this.onMsg?.(m);
  }

  private syncClock(serverTime: number) {
    const o = serverTime - Date.now();
    // kleinste Verzögerung zählt; langsam nachführen
    if (!this.offsetOk) { this.offset = o; this.offsetOk = true; }
    else this.offset = o > this.offset ? this.offset + (o - this.offset) * 0.05 : this.offset + (o - this.offset) * 0.3;
  }

  /** Zustand sofort senden (z. B. direkt vor einem Schuss, damit der Server die aktuelle Lage prüft) */
  flush(st: PlayerState) { if (this.online) { this.stateT = 0; this.send({ t: 'st', ...st }); } }

  /** eigenen Zustand regelmässig senden */
  update(dt: number, st: PlayerState) {
    if (!this.online) return;
    this.stateT += dt;
    if (this.stateT >= 1 / STATE_HZ) { this.stateT = 0; this.send({ t: 'st', ...st }); }
    this.pingT += dt;
    if (this.pingT > 3) { this.pingT = 0; this.send({ t: 'ping', c: Date.now() }); }
  }

  /** Position eines anderen Spielers zum Darstellungszeitpunkt (leicht in der Vergangenheit) */
  sample(r: Remote, delayMs = 140) {
    const t = this.serverNow() - delayMs;
    const b = r.buf;
    if (!b.length) return null;
    if (t <= b[0].t) return b[0];
    for (let i = b.length - 1; i >= 1; i--) {
      if (b[i - 1].t <= t) {
        const a = b[i - 1], c = b[i];
        if (t >= c.t) {
          // kurz über das letzte Paket hinaus fortschreiben
          const ex = Math.min(0.25, (t - c.t) / 1000);
          return { t, x: c.x + Math.sin(c.h) * c.s * ex, z: c.z + Math.cos(c.h) * c.s * ex, h: c.h, s: c.s };
        }
        const k = (t - a.t) / Math.max(1, c.t - a.t);
        const dh = Math.atan2(Math.sin(c.h - a.h), Math.cos(c.h - a.h));
        return { t, x: a.x + (c.x - a.x) * k, z: a.z + (c.z - a.z) * k, h: a.h + dh * k, s: a.s + (c.s - a.s) * k };
      }
    }
    return b[b.length - 1];
  }
}
