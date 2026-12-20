// Konto auf dem Flutwerk-Server: anmelden, Spielstand in die Cloud schieben und von dort holen.
// Der Spielstand bleibt zusätzlich im Browser – ohne Server spielt man einfach lokal weiter.
import { readSave, writeSave, saveSummary } from '../game/progress';

export interface AccState { name: string; token: string; base: string; /** zuletzt abgeglichener Stand im Konto */ at?: number }
export type AccStatus = 'aus' | 'ok' | 'sync' | 'fehler' | 'konflikt';
export interface Summary { level: number; gold: number; ship: string; savedAt: number; earned: number }

const KEY = 'flutwerk-account';
/** HTTP-Adresse des Servers aus der WebSocket-Adresse (wss://host/ws → https://host) */
export function apiBase(wsUrl: string) {
  try {
    const u = new URL(wsUrl);
    u.protocol = u.protocol === 'wss:' || u.protocol === 'https:' ? 'https:' : 'http:';
    u.pathname = u.pathname.replace(/\/ws\/?$/, '/');
    u.search = ''; u.hash = '';
    return u.toString().replace(/\/$/, '');
  } catch { return ''; }
}

export class Account {
  st: AccState | null = null;
  status: AccStatus = 'aus';
  why = '';
  /** wann zuletzt erfolgreich gesichert (ms) */
  lastSync = 0;
  /** Stand im Konto, wenn er neuer ist als dieser hier (anderes Gerät) */
  conflict: { savedAt: number; level: number } | null = null;
  /** wo der Server die Konten ablegt («Datenbank», «Datei», «Datei (geht verloren)») */
  store = '';
  onChange?: () => void;
  private pushed = 0;
  /** Stand im Konto, auf dem dieser Spielstand aufbaut (savedAt im Konto beim letzten Abgleich) */
  private base = 0;
  private busy = false;
  /** wann der Server zuletzt geantwortet hat (für welche Adresse) */
  private awakeAt = 0;
  private awakeBase = '';
  private wakeP: Promise<boolean> | null = null;
  private wakeFor = '';
  private wakeT0 = 0;

  constructor() {
    try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (s?.token && s?.name && s?.base) { this.st = s; this.status = 'ok'; this.base = Number(s.at) || 0; } } catch { /* kein Speicher */ }
  }
  get on() { return !!this.st; }
  get name() { return this.st?.name ?? ''; }
  private set(s: AccStatus, why = '') { this.status = s; this.why = why; this.onChange?.(); }
  private keep() { try { if (this.st) { this.st.at = this.base; localStorage.setItem(KEY, JSON.stringify(this.st)); } else localStorage.removeItem(KEY); } catch { /* egal */ } }
  /** Stand, auf dem dieser Spielstand aufbaut */
  get syncedAt() { return this.base; }

  private async call(base: string, path: string, body?: unknown, auth = false, ms = 8000): Promise<{ code: number; data: Record<string, unknown>; timeout?: boolean }> {
    try {
      const r = await fetch(`${base}/api/${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'content-type': 'application/json', ...(auth && this.st ? { authorization: `Bearer ${this.st.token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(ms),
      });
      const data = await r.json().catch(() => ({}));
      this.awakeAt = Date.now(); this.awakeBase = base;
      if (typeof data.store === 'string') this.store = data.store;
      return { code: r.status, data };
    } catch (e) { return { code: 0, data: { err: 'Server nicht erreichbar' }, timeout: (e as Error)?.name === 'TimeoutError' }; }
  }

  /** Der Gratis-Server schläft nach 15 Minuten ohne Besuch ein und braucht bis zu einer Minute zum Aufwachen:
   *  anklopfen, bis er antwortet. Mehrere Aufrufer teilen sich dasselbe Anklopfen. */
  wake(base: string, maxMs = 90_000, fresh = false): Promise<boolean> {
    if (!base) return Promise.resolve(false);
    if (!fresh && base === this.awakeBase && Date.now() - this.awakeAt < 2 * 60_000) return Promise.resolve(true);
    if (this.wakeP && this.wakeFor === base) return this.wakeP;
    this.wakeFor = base; this.wakeT0 = Date.now();
    const p = (async () => {
      const t0 = Date.now();
      while (Date.now() - t0 < maxMs) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
        try {
          const r = await fetch(`${base}/health`, { cache: 'no-store', signal: AbortSignal.timeout(Math.max(2000, Math.min(20_000, maxMs - (Date.now() - t0)))) });
          const d = await r.json().catch(() => null) as { ok?: boolean } | null;
          if (r.ok && d?.ok) { this.awakeAt = Date.now(); this.awakeBase = base; return true; }
        } catch { /* schläft noch oder nicht erreichbar */ }
        await new Promise((res) => setTimeout(res, 2000));
      }
      return false;
    })();
    this.wakeP = p;
    void p.finally(() => { if (this.wakeP === p) this.wakeP = null; });
    return p;
  }
  /** klopfen wir schon länger als 1,5 s an? (für die Anzeige «Server wacht auf») */
  get waking() { return !!this.wakeP && Date.now() - this.wakeT0 > 1500; }
  /** Anmelden/Registrieren: erst wecken, dann fragen. Kam gar keine Verbindung zustande (nicht: zu lange gewartet),
   *  ist der Server inzwischen wohl eingeschlafen – noch einmal wecken und nochmal fragen. */
  private async callAwake(base: string, path: string, body: unknown) {
    const no = { code: 0, data: { err: 'Server antwortet nicht – gleich nochmal versuchen' } as Record<string, unknown> };
    if (!await this.wake(base)) return no;
    const r = await this.call(base, path, body, false, 30_000);
    if (r.code !== 0 || r.timeout) return r;
    this.awakeAt = 0;
    if (!await this.wake(base)) return no;
    return this.call(base, path, body, false, 30_000);
  }

  /** neues Konto – der Spielstand auf diesem Gerät wird sein erster Spielstand */
  async register(base: string, name: string, pass: string) {
    const save = readSave();
    const r = await this.callAwake(base, 'register', { name, pass, save, savedAt: saveSummary(save)?.savedAt ?? 0 });
    if (r.code !== 200) return String(r.data.err ?? 'Fehler');
    this.st = { name: String(r.data.name), token: String(r.data.token), base };
    this.pushed = this.base = Number(r.data.savedAt) || 0;
    this.lastSync = Date.now(); this.keep(); this.set('ok');
    return '';
  }
  /** anmelden – gibt den Spielstand im Konto zurück (oder null) */
  async login(base: string, name: string, pass: string): Promise<{ err: string; save?: string | null; savedAt?: number }> {
    const r = await this.callAwake(base, 'login', { name, pass });
    if (r.code !== 200) return { err: String(r.data.err ?? 'Fehler') };
    this.st = { name: String(r.data.name), token: String(r.data.token), base };
    this.keep(); this.set('ok');
    return { err: '', save: (r.data.save as string | null) ?? null, savedAt: Number(r.data.savedAt) || 0 };
  }
  logout() {
    if (this.st) void this.call(this.st.base, 'logout', {}, true, 3000);
    this.st = null; this.conflict = null; this.keep(); this.set('aus');
  }

  /** Spielstand aus dem Konto holen */
  async pull(ms = 6000): Promise<{ save: string | null; savedAt: number } | null> {
    if (!this.st) return null;
    const r = await this.call(this.st.base, 'save', undefined, true, ms);
    if (r.code === 401) { this.why = 'Konto nicht gefunden – bitte neu anmelden'; this.st = null; this.keep(); this.set('fehler', this.why); return null; }
    if (r.code !== 200) { this.set('fehler', String(r.data.err ?? 'Server nicht erreichbar')); return null; }
    return { save: (r.data.save as string | null) ?? null, savedAt: Number(r.data.savedAt) || 0 };
  }

  /** Spielstand ins Konto schieben (nur wenn er sich seit dem letzten Mal geändert hat) */
  async push(force = false) {
    if (!this.st || this.busy) return;
    const save = readSave();
    const at = saveSummary(save)?.savedAt ?? 0;
    if (!save || (!force && (at <= this.pushed || this.conflict))) return;
    this.busy = true;
    if (this.status !== 'ok') this.set('sync');
    const r = await this.call(this.st.base, 'save', { save, savedAt: at, base: this.base, force }, true);
    this.busy = false;
    if (r.code === 200) { this.pushed = this.base = Number(r.data.savedAt) || at; this.lastSync = Date.now(); this.conflict = null; this.keep(); this.set('ok'); return; }
    if (r.code === 409) { this.conflict = { savedAt: Number(r.data.savedAt) || 0, level: Number((r.data.meta as { level?: number })?.level) || 1 }; this.set('konflikt', 'Im Konto liegt ein neuerer Spielstand (anderes Gerät)'); return; }
    if (r.code === 401) { this.st = null; this.keep(); this.set('fehler', 'Konto nicht gefunden – bitte neu anmelden'); return; }
    this.set('fehler', String(r.data.err ?? 'Server nicht erreichbar'));
  }
  /** beim Schliessen: schnell noch sichern (keepalive, nur kleine Stände) */
  flush() {
    if (!this.st || this.conflict) return;
    const save = readSave();
    const at = saveSummary(save)?.savedAt ?? 0;
    if (!save || at <= this.pushed || save.length > 60000) return;
    try { void fetch(`${this.st.base}/api/save`, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', authorization: `Bearer ${this.st.token}` }, body: JSON.stringify({ save, savedAt: at, base: this.base }) }); } catch { /* egal */ }
  }
  /** nach dem Laden eines Konto-Spielstands: als schon gesichert markieren */
  mark(savedAt: number) { this.pushed = this.base = savedAt; this.lastSync = Date.now(); this.keep(); }
  /** Abgleich bekannt, eigener Stand ist neuer: darauf aufbauen und bald hochladen */
  known(serverAt: number) { this.base = serverAt; this.keep(); }
  /** Konto und Gerät haben beide weitergespielt */
  clash(serverAt: number, level: number) { this.conflict = { savedAt: serverAt, level }; this.set('konflikt', 'Im Konto liegt ein anderer Spielstand (anderes Gerät)'); }
}

/** Vor dem Spielstart: ist der Stand im Konto neuer als der hier, wird er übernommen (ohne Neuladen). */
export async function preSync(acc: Account): Promise<'geladen' | 'gleich' | 'aus'> {
  if (!acc.on) return 'aus';
  const r = await acc.pull(3500);
  if (!r) return 'aus';
  const local = saveSummary(readSave());
  if (r.save && r.savedAt > (local?.savedAt ?? 0)) { writeSave(r.save); acc.mark(r.savedAt); return 'geladen'; }
  if (!r.save || (local && r.savedAt === local.savedAt)) { acc.mark(r.savedAt); return 'gleich'; }
  // hier ist neuer: baut er auf dem Konto-Stand auf, darf er ihn ersetzen – sonst hat ein anderes Gerät inzwischen gesichert
  if (acc.syncedAt === r.savedAt) acc.known(r.savedAt);
  else acc.clash(r.savedAt, saveSummary(r.save)?.level ?? 1);
  return 'gleich';
}
