// Leben in der Bucht: Möwen am Himmel, Fischerboote auf festen Routen.
import * as THREE from 'three';
import { box, merge, ico } from '../gfx/geo';
import { flatMat } from '../gfx/materials';
import { smallBoat } from './ship';
import { waveHeight } from '../gfx/waves';
import { Heightmap } from './heightmap';

interface Gull { g: THREE.Group; wl: THREE.Object3D; wr: THREE.Object3D; cx: number; cz: number; r: number; h: number; sp: number; ph: number }
interface Npc { g: THREE.Group; path: THREE.Vector2[]; len: number; pos: number; speed: number; seg: number[] }

export class Life {
  readonly group = new THREE.Group();
  private gulls: Gull[] = [];
  private npcs: Npc[] = [];

  constructor(private hm: Heightmap) {
    const mat = flatMat();
    const bodyGeo = merge([box(0.35, 0.3, 1.1, '#f4f2ee', {}, 0), box(0.12, 0.12, 0.3, '#e8a23a', { z: 0.65, y: -0.02 }, 0), box(0.3, 0.05, 0.4, '#d9d6d0', { z: -0.6 }, 0)]);
    const wingGeo = merge([box(1.3, 0.05, 0.45, '#ecebe7', { x: 0.65 }, 0), box(0.4, 0.06, 0.4, '#3a3d42', { x: 1.35 }, 0)]);
    const spots = [[-40, 10, 22], [-20, -50, 16], [-70, 20, 26], [-30, 40, 30], [60, -60, 26], [100, -100, 30], [10, 0, 34]];
    spots.forEach(([cx, cz, r], i) => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(bodyGeo, mat));
      const wl = new THREE.Mesh(wingGeo, mat), wr = new THREE.Mesh(wingGeo, mat);
      wr.scale.x = -1;
      g.add(wl, wr);
      g.scale.setScalar(1.15);
      this.group.add(g);
      this.gulls.push({ g, wl, wr, cx, cz, r, h: 13 + (i % 3) * 3, sp: (0.22 + (i % 4) * 0.04) * (i % 2 ? 1 : -1), ph: i * 1.7 });
    });

    // Fischerboote
    const routes = [
      [[-30, 60], [20, 50], [40, 10], [10, -20], [-25, 0]],
      [[60, 40], [100, 70], [150, 62], [95, -10], [50, 0]],
    ];
    routes.forEach((r, i) => {
      const g = smallBoat(i ? '#e3b13c' : '#e0704f', 40 + i, true);
      this.group.add(g);
      const path = r.map(([x, z]) => new THREE.Vector2(x, z));
      const seg: number[] = [];
      let len = 0;
      for (let k = 0; k < path.length; k++) { const d = path[k].distanceTo(path[(k + 1) % path.length]); seg.push(d); len += d; }
      this.npcs.push({ g, path, len, pos: i * 40, speed: 4.5 + i, seg });
    });
  }

  update(dt: number, t: number, night: number) {
    for (const s of this.gulls) {
      const a = t * s.sp + s.ph;
      const x = s.cx + Math.cos(a) * s.r, z = s.cz + Math.sin(a) * s.r;
      const y = s.h + Math.sin(t * 0.7 + s.ph) * 1.5;
      s.g.position.set(x, y, z);
      s.g.rotation.y = Math.atan2(-Math.sin(a) * Math.sign(s.sp), Math.cos(a) * Math.sign(s.sp)) ;
      s.g.rotation.z = -Math.sign(s.sp) * 0.25;
      const flap = Math.sin(t * 7 + s.ph) * 0.5 * (0.5 + 0.5 * Math.sin(t * 0.8 + s.ph));
      s.wl.rotation.z = flap;
      s.wr.rotation.z = -flap;
      s.g.visible = night < 0.6;
    }
    for (const n of this.npcs) {
      n.pos = (n.pos + n.speed * dt) % n.len;
      // Position entlang der Route (mit weicher Kurve)
      const at = (d: number) => {
        d = ((d % n.len) + n.len) % n.len;
        let k = 0;
        while (d > n.seg[k]) { d -= n.seg[k]; k++; }
        const a = n.path[k], b = n.path[(k + 1) % n.path.length];
        return new THREE.Vector2().lerpVectors(a, b, d / n.seg[k]);
      };
      const p = new THREE.Vector2();
      for (let k = -4; k <= 4; k++) p.add(at(n.pos + k * 3));
      p.multiplyScalar(1 / 9);
      const ahead = new THREE.Vector2();
      for (let k = -4; k <= 4; k++) ahead.add(at(n.pos + 4 + k * 3));
      ahead.multiplyScalar(1 / 9);
      const heading = Math.atan2(ahead.x - p.x, ahead.y - p.y);
      n.g.position.set(p.x, waveHeight(p.x, p.y, t) - 0.05, p.y);
      n.g.rotation.set(Math.sin(t * 1.1) * 0.03, heading, Math.sin(t * 1.4 + 1) * 0.05, 'YXZ');
    }
  }
}

export { ico };
