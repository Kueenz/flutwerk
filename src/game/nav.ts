// Lotse: plant einen Kurs um Inseln und Untiefen herum (A* auf einem 8-m-Raster der Höhenkarte),
// glättet ihn zu wenigen Wegpunkten und führt das Schiff von Punkt zu Punkt.
import { HALF, WORLD } from '../config';
import type { Heightmap } from '../world/heightmap';

const CS = 8; // Zellgrösse in Metern
const N = Math.ceil(WORLD / CS);

export interface Pt { x: number; z: number }

export class Navigator {
  private pass: Uint8Array | null = null;
  constructor(private hm: Heightmap) {}

  /** befahrbar = genug Wasser unter dem Kiel, auch rundherum */
  private grid() {
    if (this.pass) return this.pass;
    const p = new Uint8Array(N * N), hm = this.hm, o = CS * 0.55;
    for (let j = 0; j < N; j++) {
      const z = -HALF + (j + 0.5) * CS;
      for (let i = 0; i < N; i++) {
        const x = -HALF + (i + 0.5) * CS;
        const h = Math.max(hm.heightAt(x, z), hm.heightAt(x + o, z), hm.heightAt(x - o, z), hm.heightAt(x, z + o), hm.heightAt(x, z - o));
        p[j * N + i] = h < -1.8 && Math.abs(x) < HALF - 24 && Math.abs(z) < HALF - 24 ? 1 : 0;
      }
    }
    return (this.pass = p);
  }
  private cell(v: number) { return Math.max(0, Math.min(N - 1, Math.floor((v + HALF) / CS))); }
  private center(i: number) { return -HALF + (i + 0.5) * CS; }

  /** nächste befahrbare Zelle (Spirale) */
  private nearestFree(i: number, j: number, maxR = 40) {
    const p = this.grid();
    if (p[j * N + i]) return j * N + i;
    for (let r = 1; r <= maxR; r++) {
      let best = -1, bd = Infinity;
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= N || b >= N || !p[b * N + a]) continue;
        const d = di * di + dj * dj;
        if (d < bd) { bd = d; best = b * N + a; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  /** freie Sichtlinie zwischen zwei Punkten (auf dem Raster) */
  clear(ax: number, az: number, bx: number, bz: number) {
    const p = this.grid();
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / (CS * 0.5));
    for (let k = 0; k <= n; k++) {
      const t = k / Math.max(1, n), x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      if (!p[this.cell(z) * N + this.cell(x)]) return false;
    }
    return true;
  }

  /** Kurs von a nach b: Liste von Wegpunkten (ohne Startpunkt), null wenn unerreichbar */
  route(ax: number, az: number, bx: number, bz: number): Pt[] | null {
    const p = this.grid();
    const s = this.nearestFree(this.cell(ax), this.cell(az), 6);
    const g = this.nearestFree(this.cell(bx), this.cell(bz));
    if (g < 0) return null;
    const goal = p[this.cell(bz) * N + this.cell(bx)] ? { x: bx, z: bz } : { x: this.center(g % N), z: this.center(Math.floor(g / N)) };
    if (s < 0 || this.clear(ax, az, goal.x, goal.z)) return [goal];
    // A* mit Binärheap
    const gs = new Float32Array(N * N).fill(Infinity), from = new Int32Array(N * N).fill(-1), closed = new Uint8Array(N * N);
    const heap: number[] = [], f: number[] = [];
    const gx = g % N, gz = Math.floor(g / N);
    const hcost = (k: number) => { const dx = Math.abs(k % N - gx), dz = Math.abs(Math.floor(k / N) - gz); return (dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz)); };
    const push = (k: number, pri: number) => {
      heap.push(k); f.push(pri);
      let i = heap.length - 1;
      while (i > 0) { const q = (i - 1) >> 1; if (f[q] <= f[i]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; [f[q], f[i]] = [f[i], f[q]]; i = q; }
    };
    const pop = () => {
      const top = heap[0], lk = heap.pop()!, lf = f.pop()!;
      if (heap.length) {
        heap[0] = lk; f[0] = lf;
        let i = 0;
        for (;;) {
          const l = i * 2 + 1, r = l + 1;
          let m = i;
          if (l < heap.length && f[l] < f[m]) m = l;
          if (r < heap.length && f[r] < f[m]) m = r;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]]; [f[m], f[i]] = [f[i], f[m]]; i = m;
        }
      }
      return top;
    };
    gs[s] = 0; push(s, hcost(s));
    let found = false, steps = 0;
    while (heap.length && steps++ < N * N) {
      const k = pop();
      if (closed[k]) continue;
      closed[k] = 1;
      if (k === g) { found = true; break; }
      const ki = k % N, kj = Math.floor(k / N);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a = ki + di, b = kj + dj;
        if (a < 0 || b < 0 || a >= N || b >= N) continue;
        const nk = b * N + a;
        if (!p[nk] || closed[nk]) continue;
        // keine Ecken abschneiden
        if (di && dj && (!p[kj * N + a] || !p[b * N + ki])) continue;
        const ng = gs[k] + (di && dj ? Math.SQRT2 : 1);
        if (ng < gs[nk]) { gs[nk] = ng; from[nk] = k; push(nk, ng + hcost(nk)); }
      }
    }
    if (!found) return null;
    const path: Pt[] = [];
    for (let k = g; k >= 0 && k !== s; k = from[k]) path.push({ x: this.center(k % N), z: this.center(Math.floor(k / N)) });
    path.reverse();
    path[path.length - 1] = goal;
    // glätten: nur Punkte behalten, die man nicht direkt überspringen kann
    const out: Pt[] = [];
    let cur = { x: ax, z: az }, i = 0;
    while (i < path.length) {
      let j = path.length - 1;
      while (j > i && !this.clear(cur.x, cur.z, path[j].x, path[j].z)) j--;
      out.push(path[j]);
      cur = path[j];
      i = j + 1;
    }
    return out;
  }
}

/** Länge eines Kurses in Metern */
export const routeLength = (x: number, z: number, pts: Pt[]) => {
  let d = 0, px = x, pz = z;
  for (const p of pts) { d += Math.hypot(p.x - px, p.z - pz); px = p.x; pz = p.z; }
  return d;
};
