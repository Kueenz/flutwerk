// Prozeduraler Schiffsrumpf + Texturen für Planken, Deck und Segel.
import * as THREE from 'three';
import { canvasTexture } from '../gfx/geo';
import { rng } from '../noise';

export interface HullShape { L: number; B: number; keel: number; sheerMid: number }

export const widthProfile = (t: number) =>
  t < 0.4 ? 0.74 + 0.26 * Math.sin((t / 0.4) * (Math.PI / 2)) : Math.pow(Math.cos(((t - 0.4) / 0.6) * (Math.PI / 2)), 0.8);
export const sheerAt = (s: HullShape, t: number) => s.sheerMid + 0.6 * t ** 3 * (s.L / 12) + 0.35 * (1 - t) ** 4;
export const keelAt = (s: HullShape, t: number) =>
  s.keel + (Math.abs(s.keel) + 0.2) * Math.max(0, (t - 0.7) / 0.3) ** 2 + 0.3 * (1 - t) ** 5;

export function hullGeometry(s: HullShape) {
  const S = 30, P = 16;
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const anti = new THREE.Color('#9e3f30'), white = new THREE.Color(1, 1, 1), c = new THREE.Color();
  for (let i = 0; i <= S; i++) {
    const t = i / S;
    const z = -s.L / 2 + t * s.L;
    const w = (s.B / 2) * widthProfile(t);
    const sh = sheerAt(s, t), kl = keelAt(s, t);
    for (let j = 0; j <= P; j++) {
      const q = -1 + (2 * j) / P;
      const x = w * q;
      const v = Math.pow(Math.abs(q), 2.4);
      const y = kl + (sh - kl) * v;
      pos.push(x, y, z);
      uv.push(t, v);
      c.copy(white).lerp(anti, 1 - THREE.MathUtils.smoothstep(y, -0.05, 0.18));
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < S; i++) {
    for (let j = 0; j < P; j++) {
      const a = i * (P + 1) + j, b = a + 1, d = a + P + 1, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  // Spiegel (Heckplatte)
  const center = pos.length / 3;
  const sh0 = sheerAt(s, 0), kl0 = keelAt(s, 0);
  pos.push(0, (sh0 + kl0) / 2, -s.L / 2);
  uv.push(0, 0.5);
  col.push(1, 1, 1);
  for (let j = 0; j < P; j++) idx.push(center, j + 1, j);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export interface HullTexOpts { ports?: number[]; iron?: boolean }
export function hullTexture(paint = '#2e8b88', seed = 3, weathered = false, opts: HullTexOpts = {}) {
  const R = rng(seed);
  if (opts.iron) return ironHullTexture(paint, seed);
  return canvasTexture(512, 128, (ctx) => {
    ctx.fillStyle = weathered ? '#5a4634' : '#7b4b2a';
    ctx.fillRect(0, 0, 512, 128);
    // Maserung
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = `rgba(${R() < 0.5 ? '40,22,10' : '160,110,70'},${0.05 + R() * 0.08})`;
      ctx.fillRect(R() * 512, R() * 128, 8 + R() * 40, 1);
    }
    // Plankenfugen
    ctx.fillStyle = 'rgba(40,22,10,0.75)';
    for (let y = 26; y < 128; y += 9) {
      ctx.fillRect(0, y, 512, 1);
      for (let k = 0; k < 6; k++) ctx.fillRect(R() * 512, y - 9, 1, 9);
    }
    // Reling-Kappe und Farbstreifen
    ctx.fillStyle = weathered ? '#3a2c20' : '#3e2616';
    ctx.fillRect(0, 0, 512, 9);
    if (!weathered) {
      ctx.fillStyle = paint;
      ctx.fillRect(0, 11, 512, 12);
      for (let i = 0; i < 60; i++) {
        ctx.fillStyle = 'rgba(123,75,42,0.7)';
        ctx.fillRect(R() * 512, 11 + R() * 12, 2 + R() * 8, 1 + R() * 3);
      }
      ctx.fillStyle = 'rgba(255,240,210,0.35)';
      ctx.fillRect(0, 11, 512, 1);
    }
    // Aufgenietete Blechplatten – das Schiff ist aus Schrott gebaut
    for (let k = 0; k < 7; k++) {
      const x = 40 + R() * 420, y = 34 + R() * 50, w = 24 + R() * 30, h = 14 + R() * 14;
      ctx.fillStyle = R() < 0.5 ? '#8c5433' : '#7d6a58';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(x, y + h - 2, w, 2);
      ctx.fillStyle = 'rgba(255,220,180,0.4)';
      for (let r = 0; r < w; r += 6) { ctx.fillRect(x + r + 2, y + 2, 1.5, 1.5); ctx.fillRect(x + r + 2, y + h - 4, 1.5, 1.5); }
    }
    if (weathered) {
      for (let i = 0; i < 300; i++) {
        ctx.fillStyle = `rgba(${R() < 0.5 ? '70,110,60' : '30,40,30'},${0.15 + R() * 0.2})`;
        ctx.fillRect(R() * 512, 60 + R() * 68, 3 + R() * 10, 2 + R() * 6);
      }
    }
    // Stückpforten: Klappen für die Kanonen in einer Reihe unter dem Farbstreifen
    if (opts.ports) {
      for (const t of opts.ports) {
        const x = t * 512;
        ctx.fillStyle = '#e8c878'; ctx.fillRect(x - 11, 28, 22, 18);
        ctx.fillStyle = '#1a0f08'; ctx.fillRect(x - 8, 31, 16, 12);
        ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x - 11, 28, 22, 2);
      }
      ctx.fillStyle = paint; ctx.fillRect(0, 50, 512, 4);
    }
  }, false);
}

// Panzerbarke: genietete Stahlplatten mit Rostläufern
function ironHullTexture(paint: string, seed: number) {
  const R = rng(seed + 7);
  return canvasTexture(512, 128, (ctx) => {
    ctx.fillStyle = '#5d646b'; ctx.fillRect(0, 0, 512, 128);
    for (let y = 0; y < 128; y += 24) {
      for (let x = (y / 24) % 2 ? -32 : 0; x < 512; x += 64) {
        const sh = 0.85 + R() * 0.3;
        ctx.fillStyle = `rgb(${Math.round(93 * sh)},${Math.round(100 * sh)},${Math.round(107 * sh)})`;
        ctx.fillRect(x + 1, y + 1, 62, 22);
        ctx.fillStyle = 'rgba(20,24,28,0.6)'; ctx.fillRect(x, y, 64, 1); ctx.fillRect(x, y, 1, 24);
        ctx.fillStyle = 'rgba(210,220,230,0.35)';
        for (let r = 4; r < 64; r += 8) { ctx.fillRect(x + r, y + 3, 2, 2); ctx.fillRect(x + r, y + 19, 2, 2); }
      }
    }
    // Rostläufer unter den Nieten
    for (let i = 0; i < 70; i++) {
      const x = R() * 512, y = R() * 100, h = 8 + R() * 30;
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, 'rgba(150,70,30,0.55)'); g.addColorStop(1, 'rgba(150,70,30,0)');
      ctx.fillStyle = g; ctx.fillRect(x, y, 1.5 + R() * 3, h);
    }
    ctx.fillStyle = '#2a2d31'; ctx.fillRect(0, 0, 512, 8);
    ctx.fillStyle = paint; ctx.fillRect(0, 10, 512, 8);
    ctx.fillStyle = 'rgba(255,220,180,0.25)'; ctx.fillRect(0, 10, 512, 1);
  }, false);
}

export function deckTexture() {
  const R = rng(11);
  const t = canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#c69a66';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 32) {
      ctx.fillStyle = `rgba(${R() < 0.5 ? '120,80,45' : '230,190,140'},${0.15 + R() * 0.15})`;
      ctx.fillRect(x, 0, 32, 256);
      ctx.fillStyle = 'rgba(70,40,20,0.7)';
      ctx.fillRect(x, 0, 2, 256);
      for (let k = 0; k < 2; k++) ctx.fillRect(x, R() * 256, 32, 2);
    }
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = 'rgba(90,55,30,0.12)';
      ctx.fillRect(R() * 256, R() * 256, 1, 6 + R() * 20);
    }
  });
  t.repeat.set(0.5, 0.25);
  return t;
}

export interface SailLook { top: string; bottom: string; stripe: string; patch: string[]; emblem: 'flutwerk' | 'raider' }
export const SAIL_PLAYER: SailLook = { top: '#f4ead2', bottom: '#e3d4b2', stripe: 'rgba(42,138,135,0.75)', patch: ['#d8c39a', '#cdb7a0'], emblem: 'flutwerk' };
export const SAIL_RAIDER: SailLook = { top: '#c47a58', bottom: '#8f4c38', stripe: 'rgba(30,22,20,0.8)', patch: ['#7a4a3a', '#a0704a'], emblem: 'raider' };

export function sailTexture(emblem: boolean, seed = 5, look: SailLook = SAIL_PLAYER, tattered = false) {
  const R = rng(seed);
  return canvasTexture(256, 256, (ctx) => {
    if (tattered) { tatteredSail(ctx, R, emblem); return; }
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, look.top);
    g.addColorStop(1, look.bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(150,120,80,0.25)';
    for (let x = 0; x < 256; x += 32) ctx.fillRect(x, 0, 2, 256);
    // Flicken
    for (let k = 0; k < 2; k++) {
      const x = 20 + R() * 180, y = 30 + R() * 170, w = 30 + R() * 26, h = 26 + R() * 24;
      ctx.fillStyle = look.patch[k % 2];
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(110,80,50,0.6)';
      ctx.setLineDash([3, 3]);
      ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.setLineDash([]);
    }
    if (emblem && look.emblem === 'raider') {
      // Plünderer: schwarzes Sägeblatt
      ctx.fillStyle = '#1e1614';
      ctx.beginPath();
      for (let k = 0; k <= 24; k++) {
        const a = (k / 24) * Math.PI * 2, r = k % 2 ? 50 : 62;
        const x = 128 + Math.cos(a) * r, y = 122 + Math.sin(a) * r;
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.fill();
      ctx.fillStyle = '#c94a32';
      ctx.beginPath(); ctx.arc(128, 122, 20, 0, Math.PI * 2); ctx.fill();
    } else if (emblem) {
      ctx.fillStyle = '#2a8a87';
      ctx.beginPath();
      ctx.arc(128, 122, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c9a25a';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = '#f4ead2';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      for (let r = 0; r < 2; r++) {
        ctx.beginPath();
        for (let x = 0; x <= 80; x += 4) {
          const y = 112 + r * 26 + Math.sin((x / 80) * Math.PI * 2) * 9;
          if (x === 0) ctx.moveTo(88 + x, y); else ctx.lineTo(88 + x, y);
        }
        ctx.stroke();
      }
    }
    // Reffbänder mit Reffbändseln
    for (const ry of [52, 92]) {
      ctx.fillStyle = 'rgba(120,90,60,0.35)';
      ctx.fillRect(0, ry, 256, 3);
      ctx.fillStyle = 'rgba(90,65,40,0.6)';
      for (let x = 10; x < 256; x += 22) ctx.fillRect(x, ry - 4, 2, 10);
    }
    // Liek (verstärkter Rand)
    ctx.strokeStyle = 'rgba(110,80,50,0.55)';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 250, 250);
    if (!emblem) {
      ctx.fillStyle = look.stripe;
      ctx.fillRect(0, 196, 256, 16);
    }
    ctx.fillStyle = 'rgba(120,90,60,0.12)';
    ctx.fillRect(0, 230, 256, 26);
  }, false);
}

// Geistersegel: zerschlissen, Löcher, ausgefranster Saum (Alpha wird ausgestanzt)
function tatteredSail(ctx: CanvasRenderingContext2D, R: () => number, emblem: boolean) {
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#d8fff6'); g.addColorStop(1, '#7fd8cc');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(40,120,120,0.25)';
  for (let x = 0; x < 256; x += 32) ctx.fillRect(x, 0, 2, 256);
  if (emblem) {
    ctx.strokeStyle = 'rgba(20,90,90,0.8)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(128, 118, 44, 0.3, Math.PI * 2 - 0.3); ctx.stroke();
    ctx.beginPath(); ctx.arc(128, 118, 18, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalCompositeOperation = 'destination-out';
  for (let k = 0; k < 9; k++) {
    const x = 20 + R() * 216, y = 30 + R() * 190, r = 5 + R() * 16;
    ctx.beginPath();
    for (let a = 0; a <= 12; a++) { const ang = (a / 12) * Math.PI * 2, rr = r * (0.6 + R() * 0.6); ctx.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr); }
    ctx.fill();
  }
  ctx.beginPath(); ctx.moveTo(0, 256);
  for (let x = 0; x <= 256; x += 8) ctx.lineTo(x, 214 + R() * 42 - (x % 16 ? 0 : 18));
  ctx.lineTo(256, 256); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}

export function flagTexture(kind: 'flutwerk' | 'raider' = 'flutwerk') {
  return canvasTexture(64, 40, (ctx) => {
    if (kind === 'raider') {
      ctx.fillStyle = '#1e1614';
      ctx.fillRect(0, 0, 64, 40);
      ctx.fillStyle = '#c94a32';
      ctx.beginPath();
      for (let x = 0; x <= 64; x += 8) { ctx.lineTo(x, 16); ctx.lineTo(x + 4, 24); }
      ctx.lineTo(64, 40); ctx.lineTo(0, 40); ctx.fill();
      return;
    }
    ctx.fillStyle = '#2a8a87';
    ctx.fillRect(0, 0, 64, 40);
    ctx.fillStyle = '#f4ead2';
    ctx.fillRect(0, 16, 64, 8);
    ctx.fillStyle = '#c9a25a';
    ctx.fillRect(0, 0, 8, 40);
  }, false);
}
