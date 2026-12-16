// Konten: Name + Passwort, Spielstand in der Cloud, Bestenliste.
// Speicher: Postgres, wenn DATABASE_URL gesetzt ist (z. B. Render Postgres oder Neon) – sonst eine JSON-Datei
// in DATA_DIR (Standard ./data). Achtung: Auf dem kostenlosen Render-Plan geht die Datei bei jedem Neustart verloren.
import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from 'node:crypto';
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

const scrypt = (pass: string, salt: string) => new Promise<Buffer>((ok, fail) => scryptCb(pass, salt, 64, (e, k) => (e ? fail(e) : ok(k))));
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

/** Kurzinfo aus dem Spielstand – für Bestenliste und Auswahl beim Anmelden */
export interface Meta { level: number; ruhm: number; ship: string; gold: number; kills: number; zone: string }
export interface Rec {
  key: string; name: string; salt: string; hash: string; created: number;
  /** sha256 der gültigen Anmelde-Schlüssel (die neuesten 6) */
  tokens: string[];
  save: string | null; savedAt: number; meta: Meta; seen: number;
}

interface Store {
  kind: string;
  get(key: string): Promise<Rec | null>;
  put(r: Rec): Promise<void>;
  top(n: number): Promise<{ name: string; meta: Meta; seen: number }[]>;
}

const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} _\-'’.]{1,18}[\p{L}\p{N}.]$/u;
export const keyOf = (name: string) => name.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
const MAX_SAVE = 600_000;

// --- Speicher: Datei ----------------------------------------------------------
class FileStore implements Store {
  kind = 'Datei';
  private recs = new Map<string, Rec>();
  private file: string;
  private dirty = false;
  private writing = false;
  constructor(dir: string) { this.file = join(dir, 'accounts.json'); }
  async init() {
    await mkdir(join(this.file, '..'), { recursive: true });
    if (existsSync(this.file)) {
      try { for (const r of JSON.parse(await readFile(this.file, 'utf8')) as Rec[]) this.recs.set(r.key, r); } catch (e) { console.error('Konten-Datei unlesbar:', e); }
    }
    setInterval(() => this.flush(), 2000).unref();
  }
  private async flush() {
    if (!this.dirty || this.writing) return;
    this.dirty = false; this.writing = true;
    try {
      const tmp = this.file + '.tmp';
      await writeFile(tmp, JSON.stringify([...this.recs.values()]));
      await rename(tmp, this.file);
    } catch (e) { console.error('Konten speichern fehlgeschlagen:', e); this.dirty = true; } finally { this.writing = false; }
  }
  async get(key: string) { return this.recs.get(key) ?? null; }
  async put(r: Rec) { this.recs.set(r.key, r); this.dirty = true; }
  async top(n: number) { return [...this.recs.values()].map((r) => ({ name: r.name, meta: r.meta, seen: r.seen })).sort(byScore).slice(0, n); }
  get count() { return this.recs.size; }
}
const byScore = (a: { meta: Meta }, b: { meta: Meta }) => b.meta.level - a.meta.level || b.meta.ruhm - a.meta.ruhm || b.meta.gold - a.meta.gold;

// --- Speicher: Postgres -------------------------------------------------------
class PgStore implements Store {
  kind = 'Postgres';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private pool: any;
  constructor(private url: string) {}
  async init() {
    const { default: pg } = await import('pg');
    const host = (() => { try { return new URL(this.url).hostname; } catch { return ''; } })();
    // interne Adressen (localhost, Render-intern ohne Punkt) ohne TLS, alles andere mit
    const ssl = /sslmode=/.test(this.url) || process.env.PGSSL === '0' || host === 'localhost' || host === '127.0.0.1' || !host.includes('.') ? undefined : { rejectUnauthorized: false };
    // Neon & Co. trennen ungenutzte Verbindungen: ohne diesen Handler würde der Fehler den Server beenden
    this.pool = new pg.Pool({ connectionString: this.url, ssl, max: 4, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 15_000 });
    this.pool.on('error', (e: Error) => console.error('Postgres-Verbindung getrennt:', e.message));
    await this.pool.query(`CREATE TABLE IF NOT EXISTS fw_accounts (
      key text PRIMARY KEY, name text NOT NULL, data jsonb NOT NULL, save text, saved_at bigint NOT NULL DEFAULT 0,
      level int NOT NULL DEFAULT 1, ruhm int NOT NULL DEFAULT 0, gold bigint NOT NULL DEFAULT 0)`);
  }
  async get(key: string) {
    const r = await this.pool.query('SELECT data, save, saved_at FROM fw_accounts WHERE key = $1', [key]);
    if (!r.rows.length) return null;
    return { ...r.rows[0].data, save: r.rows[0].save, savedAt: Number(r.rows[0].saved_at) } as Rec;
  }
  async put(r: Rec) {
    const { save, ...data } = r;
    await this.pool.query(`INSERT INTO fw_accounts (key, name, data, save, saved_at, level, ruhm, gold) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      ON CONFLICT (key) DO UPDATE SET name = $2, data = $3, save = $4, saved_at = $5, level = $6, ruhm = $7, gold = $8`,
    [r.key, r.name, data, save, r.savedAt, r.meta.level, r.meta.ruhm, Math.round(r.meta.gold)]);
  }
  async top(n: number) {
    const r = await this.pool.query('SELECT name, data FROM fw_accounts ORDER BY level DESC, ruhm DESC, gold DESC LIMIT $1', [n]);
    return r.rows.map((x: { name: string; data: Rec }) => ({ name: x.name, meta: x.data.meta, seen: x.data.seen }));
  }
}

// --- Konten ------------------------------------------------------------------
const num = (v: unknown, a: number, b: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : a);
function metaOf(save: string): Meta {
  try {
    const s = JSON.parse(save);
    const kills = s.kills && typeof s.kills === 'object' ? Object.values(s.kills).reduce((a: number, v) => a + num(v, 0, 1e7), 0) : 0;
    return { level: Math.round(num(s.level, 1, 999)), ruhm: Math.round(num(s.pvp?.ruhm, 0, 1e9)), ship: typeof s.ship === 'string' ? s.ship.slice(0, 20) : 'kutter',
      gold: Math.round(num(s.stats?.goldEarned, 0, 1e15)), kills: Math.round(kills as number), zone: typeof s.zone === 'string' ? s.zone.slice(0, 20) : 'bucht' };
  } catch { return { level: 1, ruhm: 0, ship: 'kutter', gold: 0, kills: 0, zone: 'bucht' }; }
}

export class Accounts {
  store!: Store;
  /** DATABASE_URL gesetzt, aber die Datenbank war beim Start nicht erreichbar */
  dbError = '';
  /** Fehlversuche je Adresse (gegen Durchprobieren von Passwörtern) */
  private tries = new Map<string, { n: number; t: number }>();

  async init() {
    const url = process.env.DATABASE_URL;
    if (url) {
      // eine schlafende Datenbank (Neon) braucht beim ersten Mal ein paar Sekunden
      for (let i = 0; i < 4 && !this.store; i++) {
        try { const s = new PgStore(url); await s.init(); this.store = s; this.dbError = ''; }
        catch (e) {
          this.dbError = (e as Error).message;
          console.error(`Postgres nicht erreichbar (Versuch ${i + 1}/4):`, this.dbError);
          if (i < 3) await new Promise((r) => setTimeout(r, 2000 * 2 ** i));
        }
      }
      if (!this.store) console.error('Postgres bleibt unerreichbar – Konten landen vorerst in einer Datei und gehen bei einem Neustart verloren');
    }
    if (!this.store) { const s = new FileStore(process.env.DATA_DIR || join(process.cwd(), 'data')); await s.init(); this.store = s; }
    return this.store.kind;
  }
  /** Speicherort für Spiel und /health: «Datenbank», «Datei» oder «Datei (geht verloren)» auf Render ohne Datenbank */
  get where() {
    if (this.store.kind !== 'Datei') return 'Datenbank';
    return process.env.RENDER || this.dbError ? 'Datei (geht verloren)' : 'Datei';
  }

  private token(r: Rec) {
    const secret = randomBytes(24).toString('base64url');
    const t = `${Buffer.from(r.key).toString('base64url')}.${secret}`;
    r.tokens = [sha(t), ...r.tokens].slice(0, 6);
    return t;
  }
  /** Anmelde-Schlüssel prüfen → Konto */
  async check(token: unknown): Promise<Rec | null> {
    if (typeof token !== 'string' || token.length > 200) return null;
    const dot = token.indexOf('.');
    if (dot < 1) return null;
    let key = '';
    try { key = Buffer.from(token.slice(0, dot), 'base64url').toString(); } catch { return null; }
    const r = await this.store.get(key);
    return r && r.tokens.includes(sha(token)) ? r : null;
  }
  /** Gehört der Name einem Konto? (Gäste dürfen ihn dann nicht tragen) */
  async taken(name: string) { return !!(await this.store.get(keyOf(name))); }

  private limited(ip: string) {
    const t = Date.now(), e = this.tries.get(ip);
    if (!e || t - e.t > 10 * 60_000) { this.tries.set(ip, { n: 1, t }); return false; }
    e.n++;
    return e.n > 30;
  }

  async register(name: unknown, pass: unknown, save: unknown, savedAt: unknown) {
    if (typeof name !== 'string' || !NAME_RE.test(name.trim())) return { err: 'Name: 3–20 Zeichen, Buchstaben, Zahlen, Leerzeichen' };
    if (typeof pass !== 'string' || pass.length < 6 || pass.length > 100) return { err: 'Passwort: mindestens 6 Zeichen' };
    const key = keyOf(name);
    if (await this.store.get(key)) return { err: 'Diesen Namen gibt es schon' };
    const salt = randomBytes(16).toString('hex');
    const s = typeof save === 'string' && save.length <= MAX_SAVE ? save : null;
    const r: Rec = { key, name: name.trim(), salt, hash: (await scrypt(pass, salt)).toString('hex'), created: Date.now(), tokens: [],
      save: s, savedAt: s ? num(savedAt, 0, 1e15) || Date.now() : 0, meta: metaOf(s ?? '{}'), seen: Date.now() };
    const token = this.token(r);
    await this.store.put(r);
    return { token, name: r.name, savedAt: r.savedAt, store: this.where };
  }

  async login(name: unknown, pass: unknown) {
    if (typeof name !== 'string' || typeof pass !== 'string') return { err: 'Name und Passwort fehlen' };
    const r = await this.store.get(keyOf(name));
    const bad = { err: 'Name oder Passwort falsch' };
    if (!r) { await scrypt(pass, 'x'); return bad; }
    const h = await scrypt(pass, r.salt);
    if (!timingSafeEqual(h, Buffer.from(r.hash, 'hex'))) return bad;
    const token = this.token(r);
    r.seen = Date.now();
    await this.store.put(r);
    return { token, name: r.name, save: r.save, savedAt: r.savedAt, meta: r.meta, store: this.where };
  }

  // --- HTTP-Schnittstelle unter /api/ ---
  async http(req: IncomingMessage, res: ServerResponse, path: string) {
    const send = (code: number, body: unknown) => {
      res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'cache-control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    if (req.method === 'OPTIONS') return send(204, {});
    const ip = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim();
    const body = req.method === 'POST' ? await readBody(req, MAX_SAVE + 2000) : null;
    if (body === undefined) return send(413, { err: 'Spielstand zu gross' });
    const auth = async () => this.check(String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, ''));
    switch (path) {
      case 'register': case 'login': {
        if (this.limited(ip)) return send(429, { err: 'Zu viele Versuche – bitte ein paar Minuten warten' });
        const out = path === 'register' ? await this.register(body?.name, body?.pass, body?.save, body?.savedAt) : await this.login(body?.name, body?.pass);
        return send('err' in out ? 400 : 200, out);
      }
      case 'save': {
        const r = await auth();
        if (!r) return send(401, { err: 'Bitte neu anmelden' });
        if (req.method === 'GET') return send(200, { name: r.name, save: r.save, savedAt: r.savedAt, meta: r.meta, store: this.where });
        const save = body?.save, at = num(body?.savedAt, 0, 1e15);
        if (typeof save !== 'string' || save.length > MAX_SAVE) return send(400, { err: 'Spielstand ungültig' });
        try { JSON.parse(save); } catch { return send(400, { err: 'Spielstand ungültig' }); }
        // Ein anderes Gerät hat inzwischen gesichert (oder der Stand ist älter): nur mit force überschreiben
        const base = body?.base;
        const stale = typeof base === 'number' ? base !== r.savedAt : at < r.savedAt;
        if (r.save && stale && !body?.force) return send(409, { err: 'Im Konto liegt ein neuerer Spielstand', savedAt: r.savedAt, meta: r.meta });
        r.save = save; r.savedAt = at || Date.now(); r.meta = metaOf(save); r.seen = Date.now();
        await this.store.put(r);
        return send(200, { ok: true, savedAt: r.savedAt, store: this.where });
      }
      case 'logout': {
        const r = await auth();
        if (r) { r.tokens = r.tokens.filter((t) => t !== sha(String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, ''))); await this.store.put(r); }
        return send(200, { ok: true });
      }
      case 'top': return send(200, { top: await this.store.top(50), store: this.where });
    }
    return send(404, { err: 'unbekannt' });
  }
}

async function readBody(req: IncomingMessage, max: number): Promise<Record<string, unknown> | null | undefined> {
  let size = 0;
  const parts: Buffer[] = [];
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > max) return undefined;
    parts.push(c as Buffer);
  }
  try { const v = JSON.parse(Buffer.concat(parts).toString('utf8') || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; }
}
