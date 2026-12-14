// Grosse Seekarte (Taste M): ganzes Seegebiet mit Raster A–T × 1–20, Orten, Aufträgen, Mitspielern und Kurs.
// Klick auf die Karte, einen Ort oder ein eingegebenes Feld (z. B. «D17») setzt Kurs – der Lotse fährt um Inseln herum.
import { HALF, WORLD } from '../config';
import { zone, Poi, PoiKind, ringOf } from '../world/zones';
import { CELL, COLS, NCELL, cellOf, cellCenter } from '../world/grid';
import { CORE } from '../world/worldgen';

export interface ChartMarker { x: number; z: number; r?: number; label: string; color: string; cell?: string }
export interface ChartState {
  ship: { x: number; z: number; heading: number };
  route: { x: number; z: number }[];
  players: { x: number; z: number; name: string }[];
  markers: ChartMarker[];
  boss: { x: number; z: number; name: string } | null;
  swarm: { x: number; z: number } | null;
}

export const RING_NAME = ['Heimatgewässer', 'Mittlere Gewässer', 'Ferne Gewässer'];
export const RING_NOTE = ['', 'Gegner +2 Stufen · mehr Beute', 'Gegner +4 Stufen · reiche Beute'];

const KIND: Record<PoiKind, { label: string; color: string }> = {
  hafen: { label: 'Hafen', color: '#3b2c1e' }, leuchtturm: { label: 'Leuchtturm', color: '#d23a2e' }, ruinen: { label: 'Ruinen', color: '#8a7a6a' },
  wrack: { label: 'Wrack', color: '#9a5a32' }, turm: { label: 'Turm', color: '#7a4a30' }, riff: { label: 'Riff', color: '#e05ab8' },
  schlot: { label: 'Schlot', color: '#ff6a20' }, kristall: { label: 'Kristalle', color: '#e8d22a' }, plattform: { label: 'Bohrinsel', color: '#c9a23a' },
  insel: { label: 'Insel', color: '#2f6a3a' }, eisberg: { label: 'Eisberg', color: '#8ad0ff' },
  posten: { label: 'Aussenposten (sicher)', color: '#2a9a6a' },
};

export class SeaChart {
  readonly el: HTMLElement;
  private cv: HTMLCanvasElement;
  private tip: HTMLElement;
  private here: HTMLElement;
  private list: HTMLElement;
  private qlist: HTMLElement;
  private input: HTMLInputElement;
  private hover: { x: number; z: number } | null = null;
  private st: ChartState | null = null;
  private t = 0;
  isOpen = false;
  /** Kurs setzen (Weltkoordinaten, Name für die Meldung) */
  onCourse?: (x: number, z: number, name: string) => void;
  /** liefert den aktuellen Zustand für die Zeichnung */
  state?: () => ChartState;
  /** schon entdeckter Ort? (unentdeckte erscheinen als «?») */
  private found: (id: string) => boolean = () => true;
  /** Aussenposten sind immer eingezeichnet */
  get isFound() { return (id: string) => id.includes('-posten') || this.found(id); }
  set isFound(f: (id: string) => boolean) { this.found = f; }
  private listKey = '';

  constructor(private base: HTMLCanvasElement, host: HTMLElement) {
    const zn = zone();
    this.el = document.createElement('section');
    this.el.className = 'seachart';
    this.el.hidden = true;
    this.el.setAttribute('aria-label', 'Seekarte');
    this.el.innerHTML = `
      <div class="sc-panel">
        <header class="sc-head">
          <div class="sc-title"><h2>Seekarte · ${zn.name}</h2><p class="sc-here"></p></div>
          <form class="sc-go" autocomplete="off"><label>Feld <input maxlength="3" placeholder="D17" aria-label="Feld, z. B. D17"></label><button class="btn" type="submit">Kurs setzen</button></form>
          <button class="btn icon sc-close" type="button" aria-label="Seekarte schliessen" title="Schliessen (M / Esc)">✕</button>
        </header>
        <div class="sc-body">
          <div class="sc-map"><canvas></canvas><div class="sc-tip" hidden></div></div>
          <aside class="sc-side">
            <h3>Aufträge mit Ziel</h3><ul class="sc-quests"></ul>
            <h3>Orte</h3><ul class="sc-pois"></ul>
            <p class="sc-legend"><i class="lg-ring"></i> Ringe: je weiter draussen, desto stärker die Gegner</p>
          </aside>
        </div>
      </div>`;
    host.appendChild(this.el);
    this.cv = this.el.querySelector('canvas')!;
    this.tip = this.el.querySelector('.sc-tip')!;
    this.here = this.el.querySelector('.sc-here')!;
    this.list = this.el.querySelector('.sc-pois')!;
    this.qlist = this.el.querySelector('.sc-quests')!;
    this.input = this.el.querySelector('input')!;
    this.el.querySelector('.sc-close')!.addEventListener('click', () => this.close());
    this.el.addEventListener('pointerdown', (e) => { if (e.target === this.el) this.close(); });
    this.el.querySelector('form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      const c = cellCenter(this.input.value);
      if (!c) { this.input.classList.add('bad'); setTimeout(() => this.input.classList.remove('bad'), 600); return; }
      this.onCourse?.(c.x, c.z, `${zone().name} ${this.input.value.trim().toUpperCase()}`);
      this.input.value = '';
      this.input.blur();
    });
    this.cv.addEventListener('pointermove', (e) => { this.hover = this.toWorld(e); this.draw(); });
    this.cv.addEventListener('pointerleave', () => { this.hover = null; this.tip.hidden = true; this.draw(); });
    this.cv.addEventListener('click', (e) => {
      const w = this.toWorld(e);
      if (!w) return;
      const poi = this.poiAt(w.x, w.z);
      this.onCourse?.(poi ? poi.x : w.x, poi ? poi.z : w.z, poi ? `${poi.name} (${cellOf(poi.x, poi.z)})` : `${zone().name} ${cellOf(w.x, w.z)}`);
    });
    addEventListener('resize', () => { if (this.isOpen) this.layout(); });
  }

  open() { this.isOpen = true; this.el.hidden = false; this.buildList(); this.layout(); this.refresh(0); }

  /** Orte-Liste: nur entdeckte Orte, alphabetisch */
  private buildList() {
    const zn = zone();
    const found = zn.pois.filter((p) => this.isFound(p.id));
    const key = found.map((p) => p.id).join();
    if (key === this.listKey) return;
    this.listKey = key;
    this.list.innerHTML = '';
    const head = this.list.previousElementSibling as HTMLElement;
    head.textContent = `Orte · ${found.length} / ${zn.pois.length} entdeckt`;
    for (const p of [...found].sort((a, b) => a.name.localeCompare(b.name, 'de'))) {
      const li = document.createElement('li');
      li.innerHTML = `<button type="button"><i style="background:${KIND[p.kind].color}"></i><span>${p.name}</span><b>${cellOf(p.x, p.z)}</b></button>`;
      li.querySelector('button')!.addEventListener('click', () => this.onCourse?.(p.x, p.z, `${p.name} (${cellOf(p.x, p.z)})`));
      li.title = `${KIND[p.kind].label} · ${RING_NAME[ringOf(p.x, p.z)]}`;
      this.list.appendChild(li);
    }
    if (found.length < zn.pois.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = `${zn.pois.length - found.length} Orte warten noch – fahr nahe an ein «?» auf der Karte.`;
      this.list.appendChild(li);
    }
  }
  close() { this.isOpen = false; this.el.hidden = true; this.tip.hidden = true; }
  toggle() { if (this.isOpen) this.close(); else this.open(); }

  private S = 600; private M = 22; private dpr = 1;
  private layout() {
    const box = this.cv.parentElement!.getBoundingClientRect();
    const css = Math.max(220, Math.floor(Math.min(box.width, box.height)));
    if (css === this.S && this.cv.width === Math.round(css * this.dpr)) return;
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.cv.style.width = this.cv.style.height = `${css}px`;
    this.cv.width = this.cv.height = Math.round(css * this.dpr);
    this.S = css; this.M = css < 420 ? 16 : 22;
  }
  private get inner() { return this.S - this.M * 2; }
  private px(v: number) { return this.M + ((v + HALF) / WORLD) * this.inner; }
  private toWorld(e: MouseEvent) {
    const r = this.cv.getBoundingClientRect();
    const x = ((e.clientX - r.left - this.M) / this.inner) * WORLD - HALF, z = ((e.clientY - r.top - this.M) / this.inner) * WORLD - HALF;
    return Math.abs(x) <= HALF && Math.abs(z) <= HALF ? { x, z } : null;
  }
  private poiAt(x: number, z: number): Poi | null {
    const rad = (14 / this.inner) * WORLD;
    let best: Poi | null = null, bd = rad;
    for (const p of zone().pois) { if (!this.isFound(p.id)) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
    return best;
  }

  /** Zustand neu holen und zeichnen (läuft nur, solange die Karte offen ist) */
  refresh(t: number) {
    if (!this.isOpen) return;
    this.layout(); // Fenstergrösse oder Schriften können sich geändert haben
    this.t = t;
    this.st = this.state?.() ?? null;
    const s = this.st;
    if (s) {
      const ring = ringOf(s.ship.x, s.ship.z);
      this.here.innerHTML = `Du bist in <b>${cellOf(s.ship.x, s.ship.z)}</b> · ${RING_NAME[ring]}${RING_NOTE[ring] ? ` <span>(${RING_NOTE[ring]})</span>` : ''}`;
      const html = s.markers.length
        ? s.markers.map((m, i) => `<li><button type="button" data-i="${i}"><i style="background:${m.color}"></i><span>${m.label}</span><b>${m.cell ?? cellOf(m.x, m.z)}</b></button></li>`).join('')
        : '<li class="empty">Keine Aufträge mit Ziel – im Hafen gibt es Erkundungs-Aufträge.</li>';
      if (this.qlist.dataset.h !== html) {
        this.qlist.dataset.h = html;
        this.qlist.innerHTML = html;
        this.qlist.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
          const m = this.st?.markers[Number(b.dataset.i)];
          if (m) this.onCourse?.(m.x, m.z, `${m.label} (${m.cell ?? cellOf(m.x, m.z)})`);
        }));
      }
    }
    this.draw();
  }

  private draw() {
    const c = this.cv.getContext('2d')!, S = this.S, M = this.M, I = this.inner, k = I / WORLD;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, S, S);
    // Papierrand
    c.fillStyle = '#e9dcbc'; c.fillRect(0, 0, S, S);
    c.drawImage(this.base, M, M, I, I);
    // Ringe (Gefahrenzonen)
    c.save();
    c.setLineDash([6, 5]); c.lineWidth = 1.4;
    for (const [d, col] of [[CORE, 'rgba(255,230,160,0.55)'], [650, 'rgba(255,140,100,0.6)']] as const) {
      c.strokeStyle = col; c.strokeRect(this.px(-d), this.px(-d), d * 2 * k, d * 2 * k);
    }
    c.restore();
    // Raster
    c.lineWidth = 1;
    for (let g = 0; g <= NCELL; g++) {
      const p = M + g * CELL * k;
      c.strokeStyle = g % 5 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.12)';
      c.beginPath(); c.moveTo(p, M); c.lineTo(p, M + I); c.stroke();
      c.beginPath(); c.moveTo(M, p); c.lineTo(M + I, p); c.stroke();
    }
    // Beschriftung am Rand
    c.fillStyle = '#4a3a22'; c.font = `700 ${M < 20 ? 9 : 11}px 'Barlow Condensed', system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i < NCELL; i++) {
      const p = M + (i + 0.5) * CELL * k;
      c.fillText(COLS[i], p, M / 2); c.fillText(COLS[i], p, S - M / 2);
      c.fillText(String(i + 1), M / 2, p); c.fillText(String(i + 1), S - M / 2, p);
    }
    // Feld unter dem Zeiger
    if (this.hover) {
      const i = Math.floor((this.hover.x + HALF) / CELL), j = Math.floor((this.hover.z + HALF) / CELL);
      c.fillStyle = 'rgba(255,240,200,0.16)'; c.strokeStyle = 'rgba(255,240,200,0.9)'; c.lineWidth = 1.5;
      c.fillRect(M + i * CELL * k, M + j * CELL * k, CELL * k, CELL * k);
      c.strokeRect(M + i * CELL * k, M + j * CELL * k, CELL * k, CELL * k);
    }
    const zn = zone();
    // sicherer Hafen / Ankerplatz
    for (const sp of [zn.safe, ...zn.outposts]) {
      const sx = this.px(sp.x), sz = this.px(sp.z);
      c.strokeStyle = 'rgba(184,255,212,0.95)'; c.setLineDash([3, 3]); c.lineWidth = 1.5;
      c.beginPath(); c.arc(sx, sz, Math.max(5, sp.r * k), 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
      this.anchor(c, sx, sz);
    }
    // Orte
    const small = I < 480;
    for (const p of zn.pois) {
      const x = this.px(p.x), z = this.px(p.z), col = KIND[p.kind].color;
      if (!this.isFound(p.id)) {
        // unentdeckt: nur ein Fragezeichen
        c.fillStyle = 'rgba(20,12,6,0.6)'; c.beginPath(); c.arc(x, z, 6.5, 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgba(244,234,210,0.85)'; c.font = "800 10px 'Barlow Condensed', system-ui, sans-serif"; c.fillText('?', x, z + 0.5);
        continue;
      }
      if (p.kind === 'insel') {
        c.font = `italic 600 ${small ? 9 : 11}px 'Barlow Condensed', system-ui, sans-serif`; c.fillStyle = 'rgba(20,50,24,0.9)';
        c.fillText(p.name, x, z);
        continue;
      }
      if (p.kind === 'hafen') continue;
      if (p.kind === 'posten') {
        c.font = `700 ${small ? 9 : 11}px 'Barlow Condensed', system-ui, sans-serif`; c.fillStyle = 'rgba(16,70,46,0.95)';
        c.fillText(p.name, x, z + 15);
        continue;
      }
      c.save(); c.translate(x, z); c.rotate(Math.PI / 4);
      c.fillStyle = 'rgba(20,12,6,0.75)'; c.fillRect(-5, -5, 10, 10);
      c.fillStyle = col; c.fillRect(-3.6, -3.6, 7.2, 7.2);
      c.restore();
      if (!small || this.hover && Math.hypot(this.hover.x - p.x, this.hover.z - p.z) < 160) {
        c.font = `600 ${small ? 9 : 10.5}px 'Barlow Condensed', system-ui, sans-serif`;
        this.label(c, p.name, x, z + 12);
      }
    }
    const s = this.st;
    if (s) {
      const pulse = (this.t * 1.1) % 1;
      // Boss
      if (s.boss) {
        const x = this.px(s.boss.x), z = this.px(s.boss.z);
        c.fillStyle = '#ff7a4a'; c.strokeStyle = '#2a0a04'; c.lineWidth = 2;
        c.beginPath(); c.arc(x, z, 6, 0, Math.PI * 2); c.fill(); c.stroke();
        c.font = "700 10px 'Barlow Condensed', system-ui, sans-serif"; this.label(c, s.boss.name, x, z - 12, '#ffd0b8');
      }
      // Glimmerschwarm
      if (s.swarm) {
        const x = this.px(s.swarm.x), z = this.px(s.swarm.z);
        c.strokeStyle = `rgba(255,214,110,${1 - pulse})`; c.lineWidth = 2;
        c.beginPath(); c.arc(x, z, 5 + pulse * 12, 0, Math.PI * 2); c.stroke();
        c.fillStyle = '#fff2c0'; c.beginPath(); c.arc(x, z, 3.5, 0, Math.PI * 2); c.fill();
      }
      // Auftrags-Ziele
      for (const m of s.markers) {
        const x = this.px(m.x), z = this.px(m.z), r = Math.max(7, (m.r ?? 0) * k);
        c.strokeStyle = m.color; c.lineWidth = 2.2;
        c.beginPath(); c.arc(x, z, r, 0, Math.PI * 2); c.stroke();
        c.globalAlpha = 1 - pulse; c.beginPath(); c.arc(x, z, r + pulse * 10, 0, Math.PI * 2); c.stroke(); c.globalAlpha = 1;
        c.font = "700 11px 'Barlow Condensed', system-ui, sans-serif"; this.label(c, m.label, x, z - r - 8, '#fff0c8');
      }
      // Mitspieler
      for (const p of s.players) {
        const x = this.px(p.x), z = this.px(p.z);
        c.save(); c.translate(x, z); c.rotate(Math.PI / 4);
        c.fillStyle = 'rgba(10,20,40,0.8)'; c.fillRect(-5, -5, 10, 10); c.fillStyle = '#7fc8ff'; c.fillRect(-3.6, -3.6, 7.2, 7.2);
        c.restore();
        c.font = "600 10px 'Barlow Condensed', system-ui, sans-serif"; this.label(c, p.name, x, z + 12, '#cfe8ff');
      }
      // Kurs
      if (s.route.length) {
        c.strokeStyle = 'rgba(255,246,220,0.95)'; c.lineWidth = 2; c.setLineDash([5, 4]);
        c.beginPath(); c.moveTo(this.px(s.ship.x), this.px(s.ship.z));
        for (const p of s.route) c.lineTo(this.px(p.x), this.px(p.z));
        c.stroke(); c.setLineDash([]);
        const end = s.route[s.route.length - 1];
        this.flag(c, this.px(end.x), this.px(end.z));
      }
      // eigenes Schiff
      c.save(); c.translate(this.px(s.ship.x), this.px(s.ship.z)); c.rotate(-s.ship.heading + Math.PI);
      c.beginPath(); c.moveTo(0, -10); c.lineTo(7, 8); c.lineTo(0, 4); c.lineTo(-7, 8); c.closePath();
      c.fillStyle = '#fff6dc'; c.strokeStyle = '#1b1408'; c.lineWidth = 2.5; c.stroke(); c.fill();
      c.restore();
    }
    // Hinweis unter dem Zeiger
    if (this.hover) {
      const poi = this.poiAt(this.hover.x, this.hover.z);
      const ring = ringOf(this.hover.x, this.hover.z);
      this.tip.hidden = false;
      this.tip.innerHTML = `<b>${cellOf(this.hover.x, this.hover.z)}</b>${poi ? ` · ${poi.name} <i>${KIND[poi.kind].label}</i>` : ''}<br><span>${RING_NAME[ring]}${RING_NOTE[ring] ? ` · ${RING_NOTE[ring]}` : ''}</span><br><em>Klick: Kurs setzen</em>`;
      const x = this.px(this.hover.x), z = this.px(this.hover.z);
      this.tip.style.left = `${Math.min(S - 180, x + 14)}px`;
      this.tip.style.top = `${Math.min(S - 70, z + 14)}px`;
    }
  }

  private label(c: CanvasRenderingContext2D, text: string, x: number, y: number, fill = '#fff8e8') {
    c.lineWidth = 3; c.strokeStyle = 'rgba(16,24,30,0.8)'; c.lineJoin = 'round';
    c.strokeText(text, x, y); c.fillStyle = fill; c.fillText(text, x, y);
  }
  private anchor(c: CanvasRenderingContext2D, x: number, y: number) {
    c.save(); c.translate(x, y); c.strokeStyle = '#1b1408'; c.lineWidth = 3.5;
    const path = () => { c.beginPath(); c.arc(0, -5, 2, 0, Math.PI * 2); c.moveTo(0, -3); c.lineTo(0, 6); c.moveTo(-4, 0); c.lineTo(4, 0); c.moveTo(-6, 3); c.quadraticCurveTo(0, 10, 6, 3); };
    path(); c.stroke(); c.strokeStyle = '#f4ead2'; c.lineWidth = 1.6; path(); c.stroke();
    c.restore();
  }
  private flag(c: CanvasRenderingContext2D, x: number, y: number) {
    c.strokeStyle = '#1b1408'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 16); c.stroke();
    c.fillStyle = '#ff6a4a'; c.beginPath(); c.moveTo(x, y - 16); c.lineTo(x + 11, y - 12); c.lineTo(x, y - 8); c.closePath(); c.fill();
  }
}
