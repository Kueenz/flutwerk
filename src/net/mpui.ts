// Mehrspieler-Oberfläche: Knopf mit Status, Beitreten-Dialog (Name, Server), Spielerliste, Chat.
import { Net, NetStatus, defaultServer } from './net';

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
  typing = false;

  constructor(private net: Net) {
    const hud = document.getElementById('hud')!;
    // Knopf neben dem Logbuch
    this.btn = document.createElement('button');
    this.btn.className = 'btn icon mp-btn';
    this.btn.title = 'Mehrspieler';
    this.btn.innerHTML = '<svg viewBox="0 0 20 20"><circle cx="7" cy="7" r="3"/><circle cx="14" cy="8" r="2.4"/><path d="M1.5 17 Q7 10 12.5 17 M11 16.5 Q14 12 18.5 16.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg><span class="mp-n" id="mpN"></span><i class="mp-dot"></i>';
    document.querySelector('.corner-row')!.prepend(this.btn);
    this.btn.addEventListener('click', () => this.toggle());

    this.dlg = document.createElement('section');
    this.dlg.className = 'mp-dlg';
    this.dlg.hidden = true;
    this.dlg.setAttribute('aria-label', 'Mehrspieler');
    hud.appendChild(this.dlg);
    this.dlg.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest('[data-mp]') as HTMLElement | null;
      if (!a) return;
      if (a.dataset.mp === 'go') {
        const name = (this.dlg.querySelector('#mpName') as HTMLInputElement).value.trim().slice(0, 20) || 'Kapitän';
        const url = (this.dlg.querySelector('#mpUrl') as HTMLInputElement).value.trim();
        try { localStorage.setItem('flutwerk-name', name); localStorage.setItem('flutwerk-server', url); } catch { /* egal */ }
        if (url) this.onConnect?.(name, url);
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

  get name() { try { return localStorage.getItem('flutwerk-name') || ''; } catch { return ''; } }
  get url() { try { return localStorage.getItem('flutwerk-server') || defaultServer(); } catch { return defaultServer(); } }

  toggle() { this.dlg.hidden = !this.dlg.hidden; if (!this.dlg.hidden) this.render(); }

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
    const label = { aus: 'Nicht verbunden', verbinde: 'Verbinde …', online: `Online · Raum ${this.net.room} · ${players.length + 1} Kapitäne · ${this.net.rtt} ms`, getrennt: 'Verbindung verloren – versuche erneut …' }[s];
    this.dlg.innerHTML = `<header><b>Mehrspieler</b><button class="btn icon" data-mp="close" aria-label="Schliessen">✕</button></header>
      <p class="mp-st st-${s}"><i></i>${label}</p>
      ${artifact ? '<p class="mp-note">Hier im Claude-Artefakt ist kein Mehrspieler möglich. Öffne das Spiel über den Flutwerk-Server (siehe README) oder trage unten eine Server-Adresse ein.</p>' : ''}
      ${s === 'aus' || s === 'getrennt' ? `
        <label>Dein Name<input id="mpName" maxlength="20" value="${esc(this.name)}" placeholder="z. B. Käpt’n Q"></label>
        <label>Server<input id="mpUrl" value="${esc(this.url)}" placeholder="wss://…/ws"></label>
        <button class="btn-log mp-go" data-mp="go">In See stechen</button>` : `
        <ul class="mp-list"><li class="me"><b>Du</b>${this.statLine(this.net.myId)}</li>${players.map((p) => `<li><span class="lv">${p.info.level}</span>${esc(p.info.name)}${p.info.tag ? ` <em>[${esc(p.info.tag)}]</em>` : ''}${this.statLine(p.id)}<small>${p.alive ? '' : 'gesunken'}</small></li>`).join('')}</ul>
        <p class="mp-hint">Enter: Chat · P: Rangliste · Klick auf ein Schiff: anvisieren. Im Hafen und unter Stufe 3 gibt es kein PvP. Wer versenkt wird, verliert Wrackgut – wer es zuerst birgt, behält es.</p>
        <div class="mp-row"><button class="btn-log" data-mp="board">Rangliste</button><button class="btn" data-mp="off">Trennen</button></div>`}`;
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
