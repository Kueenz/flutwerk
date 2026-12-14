// PvP-Anzeigen: grosse Meldungen (Rache, Gesucht, Serien), eigene Serie im Status, Rangliste (Tab halten).
import { Net } from './net';
import { RANKS, WANTED_AT } from '../shared/pvp';

export interface BoardRow { id: number; kills: number; deaths: number; streak: number; head: number; best: number }
export type BannerKind = 'gold' | 'red' | 'violet' | 'teal';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export class PvpUi {
  readonly board = new Map<number, BoardRow>();
  /** wer hat mich versenkt – bis wann zählt Rache */
  readonly nemesis = new Map<number, number>();
  private banner: HTMLElement;
  private sb: HTMLElement;
  private chip: HTMLElement;
  private queue: { title: string; sub: string; kind: BannerKind }[] = [];
  private busy = false;

  constructor(private net: Net, private me: () => { name: string; level: number; rank: number }) {
    const hud = document.getElementById('hud')!;
    this.banner = document.createElement('div');
    this.banner.className = 'pvp-banner';
    this.banner.setAttribute('role', 'status');
    hud.appendChild(this.banner);
    this.sb = document.createElement('section');
    this.sb.className = 'pvp-board';
    this.sb.hidden = true;
    this.sb.setAttribute('aria-label', 'Rangliste');
    hud.appendChild(this.sb);
    this.chip = document.createElement('div');
    this.chip.className = 'pvp-me';
    this.chip.hidden = true;
    document.querySelector('.status .st-row .st-name')?.after(this.chip);
  }

  setBoard(rows: [number, number, number, number, number, number][]) {
    this.board.clear();
    for (const [id, kills, deaths, streak, head, best] of rows) this.board.set(id, { id, kills, deaths, streak, head, best });
    this.renderChip();
    if (!this.sb.hidden) this.renderBoard();
  }
  row(id: number) { return this.board.get(id); }
  /** Kopfgeld auf diesen Spieler (0 = nicht gesucht) */
  wanted(id: number) { const r = this.board.get(id); return r && r.streak >= WANTED_AT ? r.head : 0; }
  isNemesis(id: number) { return (this.nemesis.get(id) ?? 0) > Date.now(); }

  /** grosse Meldung in der Bildmitte (nacheinander, je ~2,6 s) */
  show(title: string, sub: string, kind: BannerKind) {
    this.queue.push({ title, sub, kind });
    if (this.queue.length > 4) this.queue.splice(0, this.queue.length - 4);
    if (!this.busy) this.next();
  }
  private next() {
    const b = this.queue.shift();
    if (!b) { this.busy = false; return; }
    this.busy = true;
    this.banner.className = `pvp-banner k-${b.kind}`;
    this.banner.innerHTML = `<b>${esc(b.title)}</b>${b.sub ? `<span>${esc(b.sub)}</span>` : ''}`;
    void this.banner.offsetWidth;
    this.banner.classList.add('show');
    setTimeout(() => { this.banner.classList.remove('show'); setTimeout(() => this.next(), 350); }, 2600);
  }

  /** Rangliste ein/aus (Tab halten) */
  showBoard(on: boolean) {
    if (on && !this.net.online) return;
    this.sb.hidden = !on;
    if (on) this.renderBoard();
  }
  get boardOpen() { return !this.sb.hidden; }

  /** Zeilen der Rangliste (auch fürs Logbuch) */
  rows() {
    const me = this.me();
    const list = [{ id: this.net.myId, name: me.name, level: me.level, rank: me.rank, mine: true },
      ...[...this.net.remotes.values()].map((r) => ({ id: r.id, name: r.info.name, level: r.info.level, rank: r.info.rank ?? 0, mine: false }))];
    return list.map((p) => {
      const b = this.board.get(p.id) ?? { id: p.id, kills: 0, deaths: 0, streak: 0, head: 0, best: 0 };
      return { ...p, kills: b.kills, deaths: b.deaths, streak: b.streak, head: b.streak >= WANTED_AT ? b.head : 0, best: b.best, nemesis: this.isNemesis(p.id) };
    }).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || b.level - a.level);
  }

  private renderBoard() {
    const rows = this.rows();
    this.sb.innerHTML = `<header><b>Rangliste</b><span>Raum ${this.net.room} · diese Fahrt</span></header>
      <table><thead><tr><th></th><th>Kapitän</th><th title="Stufe">St.</th><th title="Versenkt">⚔</th><th title="Gesunken">☠</th><th title="Laufende Serie">Serie</th><th>Kopfgeld</th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr class="${r.mine ? 'me' : ''} ${r.head ? 'wanted' : ''}"><td>${i + 1}</td>
        <td><b>${esc(r.name)}</b><small style="color:${RANKS[r.rank]?.color ?? '#ccc'}">${RANKS[r.rank]?.name ?? ''}</small>${r.nemesis ? '<em class="rev">Rache offen</em>' : ''}</td>
        <td>${r.level}</td><td>${r.kills}</td><td>${r.deaths}</td><td>${r.streak ? `${r.streak}${r.streak >= WANTED_AT ? ' 🔥' : ''}` : '–'}</td><td>${r.head ? `<span class="head">${r.head} G</span>` : '–'}</td></tr>`).join('')}
      </tbody></table>
      <p>Ab ${WANTED_AT} Versenkungen in Folge ist ein Kapitän <b>gesucht</b>: Alle sehen ihn auf der Karte, auf seinem Kopf liegt Gold.</p>`;
  }

  private renderChip() {
    const r = this.board.get(this.net.myId);
    if (!r || !this.net.online || r.streak < 1) { this.chip.hidden = true; return; }
    this.chip.hidden = false;
    const wanted = r.streak >= WANTED_AT;
    this.chip.className = `pvp-me ${wanted ? 'wanted' : ''}`;
    this.chip.innerHTML = wanted ? `<b>GESUCHT</b>${r.head} G` : `Serie ${r.streak}`;
    this.chip.title = wanted ? `Serie ${r.streak} · ${r.head} Gold Kopfgeld auf dich – alle sehen dich auf der Karte` : `Serie ${r.streak} · noch ${WANTED_AT - r.streak} bis «gesucht»`;
  }

  clear() { this.board.clear(); this.nemesis.clear(); this.chip.hidden = true; this.sb.hidden = true; }
}
