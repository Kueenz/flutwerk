// Runde Seekarte: Inseln, Untiefen, Schiff, Glimmer. Ein Klick auf die Karte setzt Kurs dorthin.
import { Heightmap } from '../world/heightmap';
import { WORLD, HALF } from '../config';
import { LIGHTHOUSE, HARBOR } from '../world/layout';
import { zone } from '../world/zones';
import { CELL, COLS, NCELL } from '../world/grid';

const VIEW = 300; // sichtbarer Ausschnitt in Metern (Durchmesser)
const CHART = 1024; // Auflösung der vorberechneten Seekarte (≈ 2 m pro Pixel)

/** Grundkarte der ganzen Welt (wird auch von der grossen Seekarte genutzt) */
export function buildChart(hm: Heightmap) {
  const n = CHART;
  const base = document.createElement('canvas');
  base.width = base.height = n;
  const bctx = base.getContext('2d')!;
  const img = bctx.createImageData(n, n);
  const col = (h: number): [number, number, number] => {
    if (h > 9) return [104, 140, 78];
    if (h > 1.4) return [122, 170, 88];
    if (h > 0) return [232, 212, 160];
    if (h > -1.5) return [120, 214, 200];
    if (h > -4) return [62, 168, 178];
    if (h > -9) return [30, 112, 150];
    return [18, 72, 112];
  };
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = -HALF + ((i + 0.5) / n) * WORLD, z = -HALF + ((j + 0.5) / n) * WORLD;
      const [r, g, b] = col(hm.heightAt(x, z));
      const k = (j * n + i) * 4;
      // feines Papierkorn
      const grain = ((i * 7 + j * 13) % 5) - 2;
      img.data[k] = r + grain; img.data[k + 1] = g + grain; img.data[k + 2] = b + grain; img.data[k + 3] = 255;
    }
  }
  bctx.putImageData(img, 0, 0);
  return base;
}

export class Minimap {
  readonly base: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private size: number;
  onPick?: (x: number, z: number) => void;

  constructor(private canvas: HTMLCanvasElement, hm: Heightmap) {
    this.size = canvas.width;
    this.ctx = canvas.getContext('2d')!;
    // Grundkarte einmal vorberechnen (ganze Welt)
    this.base = buildChart(hm);
    canvas.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const r = canvas.getBoundingClientRect();
      const u = (e.clientX - r.left) / r.width - 0.5, v = (e.clientY - r.top) / r.height - 0.5;
      if (Math.hypot(u, v) > 0.5) return;
      const [dx, dz] = this.unrotate(u * VIEW, v * VIEW);
      this.onPick?.(this.cx + dx, this.cz + dz);
    });
  }

  private cx = 0; private cz = 0; private yaw = 0;
  private unrotate(x: number, z: number): [number, number] {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return [x * c + z * s, -x * s + z * c];
  }

  draw(shipX: number, shipZ: number, heading: number, yaw: number, glims: { x: number; z: number; kind: number; alive: boolean }[], target: { x: number; y: number } | null, t: number,
    enemies: { x: number; z: number; hostile: boolean; raider: boolean; target: boolean; elite?: boolean; ghost?: boolean; boss?: boolean; gold?: boolean }[] = [],
    swarm: { x: number; z: number } | null = null, players: { x: number; z: number; target: boolean; wanted?: boolean; nemesis?: boolean }[] = [],
    crates: { x: number; z: number; chest: boolean }[] = []) {
    this.cx = shipX; this.cz = shipZ; this.yaw = yaw;
    const S = this.size, c = this.ctx;
    const scale = S / VIEW;
    c.save();
    c.clearRect(0, 0, S, S);
    c.beginPath();
    c.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2);
    c.clip();
    c.translate(S / 2, S / 2);
    c.rotate(yaw);
    // Weltkarte so verschieben, dass das Schiff in der Mitte liegt
    c.drawImage(this.base, (-HALF - shipX) * scale, (-HALF - shipZ) * scale, WORLD * scale, WORLD * scale);
    // Raster der Seekarte (100-m-Felder) mit Feldnamen
    c.strokeStyle = 'rgba(255,255,255,0.16)';
    c.lineWidth = 1;
    for (let g = -HALF; g <= HALF; g += CELL) {
      if (Math.abs(g - shipX) < VIEW) { c.beginPath(); c.moveTo((g - shipX) * scale, -S); c.lineTo((g - shipX) * scale, S); c.stroke(); }
      if (Math.abs(g - shipZ) < VIEW) { c.beginPath(); c.moveTo(-S, (g - shipZ) * scale); c.lineTo(S, (g - shipZ) * scale); c.stroke(); }
    }
    c.font = '600 10px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(255,255,255,0.32)';
    const i0 = Math.max(0, Math.floor((shipX - VIEW / 2 + HALF) / CELL)), i1 = Math.min(NCELL - 1, Math.floor((shipX + VIEW / 2 + HALF) / CELL));
    const j0 = Math.max(0, Math.floor((shipZ - VIEW / 2 + HALF) / CELL)), j1 = Math.min(NCELL - 1, Math.floor((shipZ + VIEW / 2 + HALF) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const cx = -HALF + (i + 0.5) * CELL, cz = -HALF + (j + 0.5) * CELL;
      c.save(); c.translate((cx - shipX) * scale, (cz - shipZ) * scale); c.rotate(-yaw); c.fillText(`${COLS[i]}${j + 1}`, 0, 0); c.restore();
    }
    // Weltrand
    c.strokeStyle = 'rgba(255,120,90,0.6)'; c.lineWidth = 2;
    c.strokeRect((-HALF - shipX) * scale, (-HALF - shipZ) * scale, WORLD * scale, WORLD * scale);
    // Orte
    const dot = (x: number, z: number, r: number, fill: string) => {
      c.beginPath(); c.arc((x - shipX) * scale, (z - shipZ) * scale, r, 0, Math.PI * 2); c.fillStyle = fill; c.fill();
    };
    const zn = zone();
    if (zn.id === 'bucht') {
      dot(LIGHTHOUSE.x, LIGHTHOUSE.z, 3.2, '#d23a2e');
      dot(HARBOR.x - 24, HARBOR.z, 3.2, '#3b2c1e');
    } else {
      // Ankerplatz: sicherer Bereich als gestrichelter Kreis
      c.setLineDash([4, 4]); c.strokeStyle = 'rgba(184,255,212,0.8)'; c.lineWidth = 1.5;
      c.beginPath(); c.arc((zn.safe.x - shipX) * scale, (zn.safe.z - shipZ) * scale, zn.safe.r * scale, 0, Math.PI * 2); c.stroke();
      c.setLineDash([]);
      dot(zn.safe.x, zn.safe.z, 3.2, '#3b2c1e');
    }
    // Aussenposten: kleine sichere Liegeplätze
    for (const o of zn.outposts) {
      c.setLineDash([4, 4]); c.strokeStyle = 'rgba(184,255,212,0.8)'; c.lineWidth = 1.5;
      c.beginPath(); c.arc((o.x - shipX) * scale, (o.z - shipZ) * scale, Math.max(3, o.r * scale), 0, Math.PI * 2); c.stroke();
      c.setLineDash([]);
      dot(o.x, o.z, 2.6, '#1f7a52');
    }
    // benannte Orte: kleine Rauten
    for (const p of zn.pois) {
      if (Math.abs(p.x - shipX) > VIEW * 0.75 || Math.abs(p.z - shipZ) > VIEW * 0.75 || p.kind === 'insel' || p.kind === 'hafen' || p.kind === 'posten') continue;
      c.save(); c.translate((p.x - shipX) * scale, (p.z - shipZ) * scale); c.rotate(Math.PI / 4);
      c.fillStyle = 'rgba(30,20,10,0.7)'; c.fillRect(-3.6, -3.6, 7.2, 7.2);
      c.fillStyle = '#f4e3b8'; c.fillRect(-2.4, -2.4, 4.8, 4.8);
      c.restore();
    }
    // Glimmer
    for (const g of glims) {
      if (!g.alive) continue;
      const tw = 0.7 + 0.3 * Math.sin(t * 4 + g.x);
      dot(g.x, g.z, g.kind ? 2.6 : 2.0, g.kind ? `rgba(120,240,255,${tw})` : `rgba(255,205,90,${tw})`);
    }
    // Wrackgut und Schatztruhe
    for (const k of crates) {
      const x = (k.x - shipX) * scale, z = (k.z - shipZ) * scale, pulse = (t * 1.5) % 1;
      c.strokeStyle = k.chest ? `rgba(255,194,58,${1 - pulse})` : `rgba(255,90,60,${1 - pulse})`; c.lineWidth = 2;
      c.beginPath(); c.arc(x, z, 4 + pulse * 8, 0, Math.PI * 2); c.stroke();
      c.fillStyle = 'rgba(20,10,6,0.8)'; c.fillRect(x - 4, z - 4, 8, 8);
      c.fillStyle = k.chest ? '#ffc23a' : '#ff8a5a'; c.fillRect(x - 3, z - 3, 6, 6);
    }
    // Gegner
    for (const e of enemies) {
      const r = e.raider ? 3.6 : 2.6;
      dot(e.x, e.z, r + 1.2, 'rgba(20,10,8,0.6)');
      if (e.elite || e.ghost || e.boss || e.gold) {
        // pulsierender Ring: hier lohnt sich die Jagd
        const k = (t * 1.2) % 1;
        c.strokeStyle = e.gold ? `rgba(255,194,58,${1 - k})` : e.ghost ? `rgba(111,255,224,${1 - k})` : e.boss ? `rgba(255,122,74,${1 - k})` : `rgba(255,210,74,${1 - k})`;
        c.lineWidth = 2;
        c.beginPath(); c.arc((e.x - shipX) * scale, (e.z - shipZ) * scale, r + 2 + k * 9, 0, Math.PI * 2); c.stroke();
      }
      dot(e.x, e.z, e.boss || e.gold ? r + 1.5 : r, e.gold ? '#ffc23a' : e.boss ? '#ff7a4a' : e.ghost ? '#6fffe0' : e.elite ? '#ffd24a' : e.hostile ? '#ff5a3c' : e.raider ? '#c96a4a' : '#d9a090');
      if (e.target) { c.strokeStyle = '#ffd0c0'; c.lineWidth = 1.5; c.beginPath(); c.arc((e.x - shipX) * scale, (e.z - shipZ) * scale, r + 3, 0, Math.PI * 2); c.stroke(); }
    }
    // andere Spieler: blaue Rauten, Gesuchte rot mit Puls, Rache-Ziel violett
    for (const pl of players) {
      const px = (pl.x - shipX) * scale, pz = (pl.z - shipZ) * scale;
      if (pl.wanted) {
        const k = (t * 1.4) % 1;
        c.strokeStyle = `rgba(255,70,50,${1 - k})`; c.lineWidth = 2.2;
        c.beginPath(); c.arc(px, pz, 6 + k * 12, 0, Math.PI * 2); c.stroke();
      }
      c.save(); c.translate(px, pz); c.rotate(Math.PI / 4);
      c.fillStyle = 'rgba(10,20,40,0.7)'; c.fillRect(-4.6, -4.6, 9.2, 9.2);
      c.fillStyle = pl.wanted ? '#ff5a4a' : pl.nemesis ? '#c48aff' : '#7fc8ff'; c.fillRect(-3.4, -3.4, 6.8, 6.8);
      c.restore();
      if (pl.target) { c.strokeStyle = '#ffd0c0'; c.lineWidth = 1.5; c.beginPath(); c.arc(px, pz, 7, 0, Math.PI * 2); c.stroke(); }
    }
    // Glimmerschwarm: funkelnder Stern mit Puls
    if (swarm) {
      const sx = (swarm.x - shipX) * scale, sz = (swarm.z - shipZ) * scale;
      const k = (t * 0.9) % 1;
      c.strokeStyle = `rgba(255,214,110,${1 - k})`; c.lineWidth = 2;
      c.beginPath(); c.arc(sx, sz, 6 + k * 14, 0, Math.PI * 2); c.stroke();
      c.save(); c.translate(sx, sz); c.rotate(-yaw + t * 0.6);
      c.fillStyle = '#fff2c0';
      c.beginPath();
      for (let i = 0; i < 8; i++) { const r = i % 2 ? 2.4 : 7, a = (i / 8) * Math.PI * 2; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      c.closePath(); c.fill(); c.restore();
    }
    // Gesuchte und Goldgaleone ausserhalb der Sicht: Pfeil am Rand
    const rim = S / 2 - 9;
    const edge = (x: number, z: number, col: string) => {
      const dx = (x - shipX) * scale, dz = (z - shipZ) * scale, d = Math.hypot(dx, dz);
      if (d <= rim) return;
      const ux = dx / d, uz = dz / d;
      c.save(); c.translate(ux * rim, uz * rim); c.rotate(Math.atan2(uz, ux));
      c.fillStyle = col; c.strokeStyle = 'rgba(10,8,6,0.85)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(7, 0); c.lineTo(-5, -5.5); c.lineTo(-2, 0); c.lineTo(-5, 5.5); c.closePath(); c.stroke(); c.fill();
      c.restore();
    };
    for (const pl of players) if (pl.wanted) edge(pl.x, pl.z, '#ff5a4a');
    for (const e of enemies) if (e.gold) edge(e.x, e.z, '#ffc23a');
    for (const k of crates) if (k.chest) edge(k.x, k.z, '#ffe08a');
    // Kursziel
    if (target) {
      c.strokeStyle = 'rgba(255,240,200,0.9)';
      c.setLineDash([3, 3]);
      c.beginPath(); c.moveTo(0, 0); c.lineTo((target.x - shipX) * scale, (target.y - shipZ) * scale); c.stroke();
      c.setLineDash([]);
      c.beginPath(); c.arc((target.x - shipX) * scale, (target.y - shipZ) * scale, 3, 0, Math.PI * 2); c.stroke();
    }
    // Schiff als Pfeil
    c.rotate(-heading + Math.PI);
    c.beginPath();
    c.moveTo(0, -12); c.lineTo(8, 9); c.lineTo(0, 4.5); c.lineTo(-8, 9); c.closePath();
    c.fillStyle = '#fff6dc';
    c.strokeStyle = '#1b1408';
    c.lineWidth = 2.5;
    c.stroke(); c.fill();
    c.restore();
    // Rand-Vignette
    const grd = c.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S / 2);
    grd.addColorStop(0, 'rgba(0,0,0,0)');
    grd.addColorStop(1, 'rgba(8,22,34,0.45)');
    c.fillStyle = grd;
    c.beginPath(); c.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); c.fill();
  }
}
