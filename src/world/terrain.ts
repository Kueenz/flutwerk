// Inseln als facettiertes Low-Poly-Gelände: Strand, Wiese, Fels.
import * as THREE from 'three';
import { WORLD, HALF } from '../config';
import { rng, noise2, hash2 } from '../noise';
import { Heightmap } from './heightmap';
import { flatMat } from '../gfx/materials';
import { zone } from './zones';

const C = (hex: string) => new THREE.Color(hex);
const SAND0 = [C('#ecd6a3'), C('#f2dfae'), C('#e6cf9a')];
const WET = C('#cbb07d');
const GRASS0 = [C('#7db451'), C('#6fa647'), C('#8bbf5c'), C('#649d43')];
const GRASS_HIGH0 = [C('#5b9440'), C('#4f8738')];
const ROCK0 = [C('#a69c8c'), C('#958c7d'), C('#b4ab99')];
const tmp = new THREE.Color();

export function buildTerrain(hm: Heightmap) {
  // Farben je Seegebiet (Rostsee: rostbraun, Schwefelgraben: Vulkangestein …)
  const pal = zone().palette;
  const SAND = pal.sand ? pal.sand.map(C) : SAND0, GRASS = pal.grass ? pal.grass.map(C) : GRASS0, ROCK = pal.rock ? pal.rock.map(C) : ROCK0;
  const GRASS_HIGH = pal.grass ? [GRASS[1].clone().multiplyScalar(0.85), GRASS[3].clone().multiplyScalar(0.85)] : GRASS_HIGH0;
  // gleiche Facettengrösse wie früher (≈ 2.1 m), das Gelände ist in Kacheln aufgeteilt,
  // damit nur sichtbare Kacheln gezeichnet werden (die Welt ist 2 km gross)
  const N = Math.round(WORLD / 2.133);
  const TILES = 10, per = Math.ceil(N / TILES);
  const step = WORLD / N;
  const R = rng(42);
  const vx = new Float32Array((N + 1) * (N + 1));
  const vz = new Float32Array((N + 1) * (N + 1));
  const vy = new Float32Array((N + 1) * (N + 1));
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      const k = j * (N + 1) + i;
      const edge = i === 0 || j === 0 || i === N || j === N;
      const x = -HALF + i * step + (edge ? 0 : (R() - 0.5) * step * 0.55);
      const z = -HALF + j * step + (edge ? 0 : (R() - 0.5) * step * 0.55);
      vx[k] = x;
      vz[k] = z;
      vy[k] = Math.max(hm.heightAt(x, z), -7);
    }
  }
  let pos: number[] = [];
  let col: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), nrm = new THREE.Vector3();

  const tri = (k0: number, k1: number, k2: number) => {
    if (Math.max(vy[k0], vy[k1], vy[k2]) < -4.5) return;
    a.set(vx[k0], vy[k0], vz[k0]);
    b.set(vx[k1], vy[k1], vz[k1]);
    c.set(vx[k2], vy[k2], vz[k2]);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    nrm.crossVectors(ab, ac);
    if (nrm.y < 0) { const t = b.clone(); b.copy(c); c.copy(t); nrm.negate(); }
    nrm.normalize();
    const cx = (a.x + b.x + c.x) / 3, cy = (a.y + b.y + c.y) / 3, cz = (a.z + b.z + c.z) / 3;
    const n = noise2(cx * 0.12, cz * 0.12, 3);
    const hsh = hash2(Math.floor(cx * 7), Math.floor(cz * 7), 1);
    if (cy < 0.2) tmp.copy(WET);
    else if (cy < 1.35 + n * 0.6) tmp.copy(SAND[Math.floor(hsh * 3)]);
    else if (nrm.y < 0.74) tmp.copy(ROCK[Math.floor(hsh * 3)]);
    else if (cy > 9 + n * 2) tmp.copy(GRASS_HIGH[Math.floor(hsh * 2)]);
    else tmp.copy(GRASS[Math.floor(hsh * 4)]);
    // feine Helligkeitsvariation pro Facette
    const k = 0.94 + hash2(Math.floor(cx * 13), Math.floor(cz * 13), 2) * 0.1;
    tmp.multiplyScalar(k);
    for (const v of [a, b, c]) {
      pos.push(v.x, v.y, v.z);
      col.push(tmp.r, tmp.g, tmp.b);
    }
  };

  const group = new THREE.Group();
  const mat = flatMat({ roughness: 0.95 });
  for (let tj = 0; tj < TILES; tj++) {
    for (let ti = 0; ti < TILES; ti++) {
      pos = []; col = [];
      for (let j = tj * per; j < Math.min(N, (tj + 1) * per); j++) {
        for (let i = ti * per; i < Math.min(N, (ti + 1) * per); i++) {
          const k00 = j * (N + 1) + i, k10 = k00 + 1, k01 = k00 + N + 1, k11 = k01 + 1;
          if ((i + j) % 2 === 0) { tri(k00, k01, k11); tri(k00, k11, k10); }
          else { tri(k00, k01, k10); tri(k10, k01, k11); }
        }
      }
      if (!pos.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      group.add(mesh);
    }
  }
  return group;
}
