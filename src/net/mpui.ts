// Mehrspieler-Oberfläche: Knopf mit Status, Beitreten-Dialog (Name, Server), Spielerliste, Chat.
import { Net, NetStatus, defaultServer } from './net';
import { Account, apiBase, Summary } from './account';
import { readSave, saveSummary, SHIPS, ShipKey } from '../game/progress';

const fmtG = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(1)} Mio` : n >= 1e4 ? `${Math.round(n / 1000)}k` : String(Math.round(n));
const when = (t: number) => new Date(t).toLocaleString('de-CH', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const ago = (t: number) => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 60 ? `vor ${Math.round(s)} s` : s < 3600 ? `vor ${Math.round(s / 60)} min` : `um ${when(t)}`; };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export class MpUi {
  private btn: HTMLButtonElement;
  private dlg: HTMLElement;
  private log: HTMLElement;
  private input: HTMLInputElement;
  private lines: HTMLElement[] = [];
  /** wird aufgerufen, wenn der Spieler verbinden will */
  onConnect?: (name: string, url: string) => void;
  onDisconnect?: () => void;
  onChat?: (text: string) => void;
  /** PvP-Zahlen je Spieler (versenkt, gesunken, Kopfgeld) und Rangliste öffnen */
  statsOf?: (id: number) => { kills: number; deaths: number; head: number; rank: string; color: string } | null;
  onBoard?: () => void;
  /** Konto: Spielstand aus dem Konto übernehmen (Seite lädt neu) bzw. Anmeldung hat sich geändert */
  onApply?: (save: string, savedAt: number) => void;
  onAccount?: () => void;
  /** vor dem Hochladen: aktuellen Stand in den Browser-Speicher schreiben */
  beforePush?: () => void;
  typing = false;
  private accMode: 'login' | 'register' = 'login';
  private accErr = '';
  private accBusy = false;
  /** Anmeldung dauert, weil der Server erst aufwacht */
  private accWait = false;
  private choice: { server: Summary; local: Summary | null; save: string; savedAt: number } | null = null;

  constructor(private net: Net, readonly acc: Account) {
    const hud = document.getElementById('hud')!;
    // Knopf neben dem Logbuch
    this.btn = document.createElement('button');
    this.btn.className = 'btn icon mp-btn';
    this.btn.title = 'Mehrspieler';
    this.btn.innerHTML = '<svg viewBox="0 0 20 20"><circle cx="7" cy="7" r="3"/><circle cx="14" cy="8" r="2.4"/><path d="M1.5 17 Q7 10 12.5 17 M11 16.5 Q14 12 18.5 16.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg><span class="mp-n" id="mpN"></span><i class="mp-dot"></i>';
    document.querySelector('.corner-tools')!.prepend(this.btn);
    this.btn.addEventListener('click', () => this.toggle());
    // Der Gratis-Server schläft nach 15 Minuten ohne Besuch ein. Solange das Spiel sichtbar offen ist,
    // alle 9 Minuten kurz anklopfen – dann ist er wach, wenn jemand sich anmelden oder verbinden will.
    window.setInterval(() => { if (document.visibilityState === 'visible' && defaultServer()) void this.acc.wake(apiBase(defaultServer()), 30_000); }, 9 * 60_000);

    this.dlg = document.createElement('section');
    this.dlg.className = 'mp-dlg';
    this.dlg.hidden = true;
    this.dlg.setAttribute('aria-label', 'Mehrspieler');
    hud.appendChild(this.dlg);
    this.dlg.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && (e.target as HTMLElement).closest('.mp-acc')) void this.accAction('acc-go');
    });
    this.acc.onChange = () => { if (!this.dlg.hidden) this.render(); this.btn.classList.toggle('acc-warn', this.acc.status === 'konflikt' || this.acc.status === 'fehler'); };
    this.dlg.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest('[data-mp]') as HTMLElement | null;
      if (!a) return;
      const act = a.dataset.mp!;
      if (act.startsWith('acc')) { void this.accAction(act); return; }
      if (act === 'go') {
        const name = this.acc.on ? this.acc.name : (this.dlg.querySelector('#mpName') as HTMLInputElement).value.trim().slice(0, 20) || 'Kapitän';
        const url = (this.dlg.querySelector('#mpUrl') as HTMLInputElement).value.trim();
        try { if (!this.acc.on) localStorage.setItem('flutwerk-name', name); localStorage.setItem('flutwerk-server', url); } catch { /* egal */ }
        if (url) {
          // schläft der Server, zeigt die Anzeige «wacht auf», bis er antwortet; die Verbindung versucht es selbst weiter
          let done = false;
          void this.acc.wake(apiBase(url), 90_000, true).then(() => { done = true; if (!this.dlg.hidden) this.render(); });
          window.setTimeout(() => { if (!done && !this.dlg.hidden) this.render(); }, 1600);
          this.onConnect?.(name, url);
        }
        this.render();
      } else if (a.dataset.mp === 'off') { this.onDisconnect?.(); this.render(); }
      else if (a.dataset.mp === 'board') { this.dlg.hidden = true; this.onBoard?.(); }
      else if (a.dataset.mp === 'close') this.dlg.hidden = true;
    });

    // Chat: Verlauf und Eingabe
    this.log = document.createElement('div');
    this.log.className = 'chat-log';
    hud.appendChild(this.log);
    this.input = document.createElement('input');
    this.input.className = 'chat-in';
    this.input.maxLength = 140;
    this.input.placeholder = 'Nachricht an alle … (Enter senden, Esc abbrechen)';
    this.input.hidden = true;
    hud.appendChild(this.input);
    this.input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { const t = this.input.value.trim(); if (t) this.onChat?.(t); this.closeChat(); }
      else if (e.key === 'Escape') this.closeChat();
    });
    this.input.addEventListener('blur', () => this.closeChat());
  }

  get name() { if (this.acc.on) return this.acc.name; try { return localStorage.getItem('flutwerk-name') || ''; } catch { return ''; } }
  get url() { try { return localStorage.getItem('flutwerk-server') || defaultServer(); } catch { return defaultServer(); } }

  toggle() {
    this.dlg.hidden = !this.dlg.hidden;
    if (this.dlg.hidden) return;
    this.render();
    // schon beim Öffnen anklopfen: bis Name und Passwort getippt sind, ist der Server meist wach
    if (this.url) void this.acc.wake(apiBase(this.url));
  }

  openChat() {
    if (!this.net.online) return false;
    this.input.hidden = false; this.typing = true;
    this.input.value = '';
    setTimeout(() => this.input.focus(), 0);
    return true;
  }
  private closeChat() { this.input.hidden = true; this.typing = false; this.input.blur(); }

  status(s: NetStatus, why?: string) {
    this.btn.dataset.st = s;
    const n = this.net.remotes.size + (s === 'online' ? 1 : 0);
    (this.btn.querySelector('#mpN') as HTMLElement).textContent = s === 'online' ? String(n) : '';
    if (why) this.say(`⚠ ${why}`, 'sys');
    if (!this.dlg.hidden) this.render();
  }

  render() {
    const s = this.net.status;
    const artifact = !defaultServer() && !this.url;
    const players = [...this.net.remotes.values()];
    const label = (s === 'verbinde' || s === 'getrennt') && this.acc.waking ? 'Server wacht auf … das dauert bis zu einer Minute'
      : { aus: 'Nicht verbunden', verbinde: 'Verbinde …', online: `Online · Raum ${this.net.room} · ${players.length + 1} Kapitäne · ${this.net.rtt} ms`, getrennt: 'Verbindung verloren – versuche erneut …' }[s];
    // Eingaben über das Neuzeichnen retten (sonst wäre ein halb getipptes Passwort weg, wenn der Status wechselt)
    const keep = ['accName', 'accPass', 'mpName', 'mpUrl'].map((id) => {
      const el = this.dlg.querySelector<HTMLInputElement>(`#${id}`);
      return { id, v: el?.value, focus: !!el && document.activeElement === el, pos: el?.selectionStart ?? null };
    });
    this.dlg.innerHTML = `<header><b>Mehrspieler</b><button class="btn icon" data-mp="close" aria-label="Schliessen">✕</button></header>
      <p class="mp-st st-${s}"><i></i>${label}</p>
      ${artifact ? '<p class="mp-note">Hier im Claude-Artefakt ist kein Mehrspieler möglich. Öffne das Spiel über den Flutwerk-Server (siehe README) oder trage unten eine Server-Adresse ein.</p>' : ''}
      ${artifact ? '' : this.accHtml()}
      ${s === 'aus' || s === 'getrennt' ? `
        ${this.acc.on ? '' : `<label>Dein Name<input id="mpName" maxlength="20" value="${esc(this.name)}" placeholder="z. B. Käpt’n Q"></label>`}
        <label>Server<input id="mpUrl" value="${esc(this.url)}" placeholder="wss://…/ws"></label>
        <button class="btn-log mp-go" data-mp="go">In See stechen</button>` : `
        <ul class="mp-list"><li class="me"><b>Du</b>${this.statLine(this.net.myId)}</li>${players.map((p) => `<li><span class="lv">${p.info.level}</span>${esc(p.info.name)}${p.info.tag ? ` <em>[${esc(p.info.tag)}]</em>` : ''}${this.statLine(p.id)}<small>${p.alive ? '' : 'gesunken'}</small></li>`).join('')}</ul>
        <p class="mp-hint">Enter: Chat · P: Rangliste · Klick auf ein Schiff: anvisieren. Im Hafen und unter Stufe 3 gibt es kein PvP. Wer versenkt wird, verliert Wrackgut – wer es zuerst birgt, behält es.</p>
        <div class="mp-row"><button class="btn-log" data-mp="board">Rangliste</button><button class="btn" data-mp="off">Trennen</button></div>`}`;
    for (const k of keep) {
      const el = this.dlg.querySelector<HTMLInputElement>(`#${k.id}`);
      if (!el || k.v === undefined) continue;
      el.value = k.v;
      if (k.focus) { el.focus(); if (k.pos !== null) try { el.setSelectionRange(k.pos, k.pos); } catch { /* egal */ } }
    }
  }

  // --- Konto ---
  private accHtml() {
    const a = this.acc;
    const sum = (x: Summary | null) => x ? `Stufe ${x.level} · ${SHIPS[x.ship as ShipKey]?.name ?? x.ship} · ${fmtG(x.gold)} Gold${x.savedAt ? ` · ${when(x.savedAt)}` : ''}` : 'leer';
    if (this.choice) {
      const c = this.choice;
      return `<div class="mp-acc"><b class="acc-h">Welchen Spielstand willst du?</b>
        <button class="acc-pick" data-mp="acc-server"><b>Aus dem Konto</b><span>${sum(c.server)}</span></button>
        <button class="acc-pick" data-mp="acc-local"><b>Von diesem Gerät</b><span>${sum(c.local)}</span><small>überschreibt den Stand im Konto</small></button></div>`;
    }
    if (a.on) {
      const st = a.status === 'konflikt' ? `<span class="acc-bad">${esc(a.why)}</span>`
        : a.status === 'fehler' ? `<span class="acc-bad">⚠ ${esc(a.why)}</span>`
        : `<span>☁ ${a.lastSync ? `gesichert ${ago(a.lastSync)}` : 'wird gesichert …'}</span>`;
      return `<div class="mp-acc on"><p class="acc-me"><b>⚓ ${esc(a.name)}</b>${st}</p>
        ${a.store.includes('verloren') ? '<p class="acc-bad">⚠ Der Server hat keine Datenbank – Konten gehen beim nächsten Neustart verloren.</p>' : ''}
        ${a.status === 'konflikt' ? `<div class="mp-row"><button class="btn-log" data-mp="acc-pullc">Konto-Stand laden</button><button class="btn" data-mp="acc-force">Diesen behalten</button></div>` : ''}
        <div class="mp-row"><button class="btn" data-mp="acc-save">Jetzt sichern</button><button class="btn" data-mp="acc-out">Abmelden</button></div></div>`;
    }
    const reg = this.accMode === 'register';
    return `<div class="mp-acc"><div class="acc-tabs"><button class="${reg ? '' : 'on'}" data-mp="acc-mlogin">Anmelden</button><button class="${reg ? 'on' : ''}" data-mp="acc-mreg">Konto erstellen</button></div>
      <label>Kapitänsname<input id="accName" maxlength="20" autocomplete="username" value="${esc(this.name)}"></label>
      <label>Passwort<input id="accPass" type="password" maxlength="100" autocomplete="${reg ? 'new-password' : 'current-password'}" placeholder="${reg ? 'mindestens 6 Zeichen' : ''}"></label>
      ${this.accErr ? `<p class="acc-bad">${esc(this.accErr)}</p>` : ''}
      <button class="btn-log mp-go" data-mp="acc-go" ${this.accBusy ? 'disabled' : ''}>${this.accBusy ? (this.accWait ? 'Server wacht auf …' : '…') : reg ? 'Konto erstellen' : 'Anmelden'}</button>
      ${this.accBusy && this.accWait ? '<p class="mp-hint">Der Gratis-Server schläft, wenn eine Weile niemand spielt. Das Aufwachen dauert bis zu einer Minute – einfach warten.</p>' : ''}
      <p class="mp-hint">${reg ? 'Dein jetziger Spielstand wird der erste Stand im Konto. Der Name gehört dann nur dir.' : 'Mit Konto spielst du auf jedem Gerät weiter – der Spielstand wird automatisch gesichert.'}</p></div>`;
  }

  private async accAction(act: string) {
    const a = this.acc;
    if (act === 'acc-mlogin' || act === 'acc-mreg') { this.accMode = act === 'acc-mreg' ? 'register' : 'login'; this.accErr = ''; this.render(); return; }
    if (act === 'acc-out') { a.logout(); this.onAccount?.(); this.render(); return; }
    if (act === 'acc-save') { this.beforePush?.(); await a.push(); this.render(); return; }
    if (act === 'acc-force') { this.beforePush?.(); a.conflict = null; await a.push(true); this.render(); return; }
    if (act === 'acc-pullc') { const r = await a.pull(15000); if (r?.save) this.onApply?.(r.save, r.savedAt); return; }
    if (act === 'acc-server' && this.choice) { const c = this.choice; this.choice = null; this.onApply?.(c.save, c.savedAt); return; }
    if (act === 'acc-local' && this.choice) { this.choice = null; this.beforePush?.(); await a.push(true); this.onAccount?.(); this.render(); return; }
    if (act !== 'acc-go' || this.accBusy) return;
    const name = (this.dlg.querySelector('#accName') as HTMLInputElement | null)?.value.trim() ?? '';
    const pass = (this.dlg.querySelector('#accPass') as HTMLInputElement | null)?.value ?? '';
    const url = (this.dlg.querySelector('#mpUrl') as HTMLInputElement | null)?.value.trim() || this.url;
    const base = apiBase(url);
    if (!base) { this.accErr = 'Keine Server-Adresse'; this.render(); return; }
    if (name.length < 3) { this.accErr = 'Name: mindestens 3 Zeichen'; this.render(); return; }
    this.accBusy = true; this.accErr = ''; this.accWait = false; this.render();
    const slow = window.setTimeout(() => { this.accWait = true; this.render(); }, 1500);
    this.beforePush?.();
    if (this.accMode === 'register') {
      this.accErr = await a.register(base, name, pass);
      this.accBusy = false; window.clearTimeout(slow); this.accWait = false;
      if (!this.accErr) { try { localStorage.setItem('flutwerk-name', a.name); } catch { /* egal */ } this.onAccount?.(); }
      this.render();
      return;
    }
    const r = await a.login(base, name, pass);
    this.accBusy = false; window.clearTimeout(slow); this.accWait = false;
    if (r.err) { this.accErr = r.err; this.render(); return; }
    try { localStorage.setItem('flutwerk-name', a.name); } catch { /* egal */ }
    const local = saveSummary(readSave()), server = saveSummary(r.save ?? null);
    if (!r.save || !server) { await a.push(true); this.onAccount?.(); this.render(); return; }
    // frisches Spiel auf diesem Gerät (oder schon derselbe Stand): Konto-Stand nehmen
    if (!local || local.savedAt === server.savedAt) { a.mark(r.savedAt ?? 0); this.onAccount?.(); this.render(); return; }
    if (local.level <= 1 && local.earned < 300) { this.onApply?.(r.save, r.savedAt ?? 0); return; }
    this.choice = { server, local, save: r.save, savedAt: r.savedAt ?? 0 };
    this.onAccount?.();
    this.render();
  }

  private statLine(id: number) {
    const s = this.statsOf?.(id);
    if (!s) return '';
    return `<span class="mp-pvp"><i style="color:${s.color}">${esc(s.rank)}</i> ⚔ ${s.kills} · ☠ ${s.deaths}${s.head ? ` · <b>GESUCHT ${s.head} G</b>` : ''}</span>`;
  }

  /** Zeile im Chat-Verlauf (verblasst nach einer Weile) */
  say(text: string, kind: 'chat' | 'sys' | 'kill' = 'chat', name?: string) {
    const el = document.createElement('p');
    el.className = `cl-${kind}`;
    el.innerHTML = name ? `<b>${esc(name)}:</b> ${esc(text)}` : esc(text);
    this.log.appendChild(el);
    this.lines.push(el);
    while (this.lines.length > 8) this.lines.shift()!.remove();
    setTimeout(() => el.classList.add('old'), 14000);
  }
}
