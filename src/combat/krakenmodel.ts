// Tiefenkalmar: Körper aus einem Guss über Knochen (Mantel, Flossen, acht Arme, zwei Keulententakel), dazu Leuchtflecken, Augen und altes Eisen in der Haut.
// Blick nach +z, Wasserlinie bei y ≈ 0.6.
import * as THREE from 'three';
import { flatMat } from '../gfx/materials';
import { merge, paint, place, cyl } from '../gfx/geo';

const C = (h: string) => new THREE.Color(h);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2, BIG = 1.36;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const step = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Stützwerte weich verbinden */
const curve = (pts: [number, number][], s: number) => {
  for (let i = 1; i < pts.length; i++) if (s <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], step(pts[i - 1][0], pts[i][0], s));
  return pts[pts.length - 1][1];
};

const VIOLET = C('#4a1a68'), PLUM = C('#7a2a6c'), INDIGO = C('#2e2560'), PINK = C('#f2a2b4'), PEACH = C('#e79a86'), TEAL = C('#1f7f8c'), DARK = C('#260b38');

/** Punkt der Haut: Lage, Farbe, zwei Knochen und ihr Anteil */
interface P { p: THREE.Vector3; c: THREE.Color; a: number; b: number; w: number }

class Skin {
  pos: number[] = []; col: number[] = []; idx: number[] = []; wgt: number[] = [];
  private s = 7;
  /** Dreieck, jede Fläche leicht anders im Ton (gemalt statt gegossen) */
  tri(a: P, b: P, c: P, vary = 0.13) {
    this.s = (this.s * 16807) % 2147483647;
    const k = 1 + (this.s / 2147483647 - 0.5) * vary;
    for (const q of [a, b, c]) {
      this.pos.push(q.p.x, q.p.y, q.p.z); this.col.push(q.c.r * k, q.c.g * k, q.c.b * k);
      this.idx.push(q.a, q.b, 0, 0); this.wgt.push(1 - q.w, q.w, 0, 0);
    }
  }
  quad(a: P, b: P, c: P, d: P, vary?: number) { this.tri(a, b, c, vary); this.tri(a, c, d, vary); }
  /** Ringe zu einem Schlauch verbinden; stagger = jeder zweite Ring um eine halbe Teilung versetzt */
  tube(rings: P[][], vary?: number, stagger = false) {
    for (let i = 1; i < rings.length; i++) {
      const A = rings[i - 1], B = rings[i], n = A.length;
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n;
        if (stagger && i % 2) { this.tri(A[j], A[k], B[j], vary); this.tri(A[k], B[k], B[j], vary); } else this.quad(A[j], A[k], B[k], B[j], vary);
      }
    }
  }
  /** fertige Form an einen Knochen hängen */
  add(g: THREE.BufferGeometry, bone: number) {
    const f = g.index ? g.toNonIndexed() : g, p = f.attributes.position, c = f.attributes.color;
    for (let i = 0; i < p.count; i++) { this.pos.push(p.getX(i), p.getY(i), p.getZ(i)); this.col.push(c.getX(i), c.getY(i), c.getZ(i)); this.idx.push(bone, 0, 0, 0); this.wgt.push(1, 0, 0, 0); }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.idx, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.wgt, 4));
    g.computeVertexNormals();
    return g;
  }
}

// --- Mantel: gebogene Achse, nach hinten geneigt -------------------------------------------------
const SPINE = new THREE.CatmullRomCurve3([V(0, -1.2, 0.3), V(0, 1.6, 0.5), V(0, 4.6, 0.1), V(0.5, 8.2, -1.4), V(1.3, 11.8, -3.7), V(2.4, 15.6, -7)], false, 'centripetal');
const GIRTH: [number, number][] = [[0, 2.3], [0.12, 2.45], [0.2, 2.6], [0.275, 3.3], [0.36, 3.35], [0.5, 2.85], [0.64, 2.2], [0.76, 1.7], [0.88, 1.05], [1, 0.03]];
const SPINE_AT = [0, 0.26, 0.45, 0.62, 0.78];
const frame = (s: number) => {
  const c = SPINE.getPointAt(s), t = SPINE.getTangentAt(s), x = V(1, 0, 0).addScaledVector(t, -t.x).normalize(), f = V().crossVectors(x, t).normalize();
  return { c, t, x, f };
};
/** Hautpunkt des Mantels: th 0 = Gesicht, + = linke Körperseite; off = Abstand über der Haut */
const mantle = (s: number, th: number, off = 0) => {
  const { c, t, x, f } = frame(s), r = curve(GIRTH, s) * (1 + 0.035 * Math.cos(th * 5 + s * 9)) + off;
  const n = V().addScaledVector(x, Math.sin(th)).addScaledVector(f, Math.cos(th) * 0.94);
  return { p: c.addScaledVector(n, r), n: n.normalize(), t };
};
const spineBone = (s: number): [number, number, number] => {
  const mid = SPINE_AT.map((v, i) => (i ? v : 0));
  for (let i = 1; i < mid.length; i++) { const k = step(mid[i] - 0.08, mid[i] + 0.08, s); if (k < 1) return [i - 1, i, k]; }
  return [mid.length - 1, mid.length - 1, 0];
};

// --- Arme und Tentakel ----------------------------------------------------------------------------
const ARM_LEN = [1.75, 1.6, 1.4, 1.25, 1.1, 0.92, 0.76, 0.62, 0.5];
/** Ruhehaltung: erst flach hinaus, dann nach oben und innen einrollen */
export const ARM_REST = [-0.2, 0.04, -0.18, -0.42, -0.6, -0.74, -0.86, -0.98, -1.05];
const TEN_LEN = [1.6, 1.6, 1.6, 1.5, 1.4, 1.3, 1.2, 1.1];
export const TEN_REST = [-0.02, 0.05, 0.03, -0.03, -0.08, -0.12, -0.1, -0.08];
export const ARM_ANGLE = [0.92, 1.5, 2.12, 2.76, -0.92, -1.5, -2.12, -2.76];
const TEN_ANGLE = [0.36, -0.36];

export interface KrakenParts {
  root: THREE.Group; skin: THREE.MeshStandardMaterial; eye: THREE.MeshStandardMaterial; glow: THREE.MeshBasicMaterial;
  spine: THREE.Bone[]; fins: THREE.Bone[]; arms: THREE.Bone[][]; tents: THREE.Bone[][];
}

let cache: { skin: THREE.BufferGeometry; glow: THREE.BufferGeometry; iron: THREE.BufferGeometry; eye: THREE.BufferGeometry } | null = null;

export function buildKraken(): KrakenParts {
  const root = new THREE.Group(), bones: THREE.Bone[] = [];
  const bone = (parent: THREE.Object3D, p: THREE.Vector3, ry = 0) => { const b = new THREE.Bone(); b.position.copy(p); b.rotation.order = 'YXZ'; b.rotation.y = ry; parent.add(b); bones.push(b); return b; };
  // Knochen: 0–4 Mantel, 5–6 Flossen, dann Arme, dann Tentakel
  const spine: THREE.Bone[] = [];
  SPINE_AT.forEach((s, i) => spine.push(bone(i ? spine[i - 1] : root, i ? SPINE.getPointAt(s).sub(SPINE.getPointAt(SPINE_AT[i - 1])) : SPINE.getPointAt(s))));
  const finAt = SPINE.getPointAt(0.84).sub(SPINE.getPointAt(SPINE_AT[4]));
  const fins = [1, -1].map((sd) => bone(spine[4], finAt.clone().add(V(sd * 0.9, 0, 0))));
  const limb = (ang: number, r: number, y: number, len: number[]) => {
    const out: THREE.Bone[] = [];
    len.forEach((_, i) => out.push(i ? bone(out[i - 1], V(0, 0, len[i - 1])) : bone(root, V(Math.sin(ang) * r, y, Math.cos(ang) * r + 0.3), ang)));
    return out;
  };
  const arms = ARM_ANGLE.map((a) => limb(a, 1.7, 1.0, ARM_LEN)), tents = TEN_ANGLE.map((a) => limb(a, 1.7, 0.85, TEN_LEN));
  root.updateMatrixWorld(true);
  cache ??= geometry(bones);

  const skin = flatMat({ roughness: 0.52 }), iron = flatMat({ roughness: 0.42, metalness: 0.55 });
  const eye = new THREE.MeshStandardMaterial({ color: '#ffd21f', emissive: '#ffb400', emissiveIntensity: 1.2, vertexColors: true, flatShading: true, roughness: 0.3 });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
  const skeleton = new THREE.Skeleton(bones), around = new THREE.Sphere(V(0, 5, 0), 20);
  for (const [g, m] of [[cache.skin, skin], [cache.glow, glow], [cache.iron, iron], [cache.eye, eye]] as const) {
    const mesh = new THREE.SkinnedMesh(g, m);
    mesh.boundingSphere = around; mesh.castShadow = m === skin; mesh.bind(skeleton, new THREE.Matrix4());
    if (m === glow) mesh.renderOrder = 3;
    root.add(mesh);
  }
  // grösser als jedes Schiff: gestreckt reichen die Arme fast bis an den Rand des Schlags
  root.scale.setScalar(BIG); root.position.y = 0.6 - 0.6 * BIG;
  return { root, skin, eye, glow, spine, fins, arms, tents };
}

function geometry(bones: THREE.Bone[]) {
  const S = new Skin(), F = 5, A0 = 7, T0 = A0 + ARM_ANGLE.length * ARM_LEN.length;
  // ---- Mantel
  const NS = 22, NT = 14, rings: P[][] = [];
  for (let i = 0; i <= NS; i++) {
    const s = i / NS, [a, b, w] = spineBone(s), ring: P[] = [];
    for (let j = 0; j < NT; j++) {
      const th = (j / NT) * TAU + (i % 2) * (Math.PI / NT), m = mantle(s, th), front = Math.cos(th);
      const c = INDIGO.clone().lerp(VIOLET, step(0.05, 0.3, s)).lerp(PLUM, step(0.3, 0.95, s) * 0.75 + 0.18 * Math.max(0, front));
      if (s > 0.16 && s < 0.27) c.lerp(DARK, 0.5);              // Schatten unter dem Kragen
      if (s < 0.12) c.lerp(TEAL, 0.3);                           // Widerschein des Wassers
      if ((i * 5 + j * 3) % 13 === 0 && s > 0.3) c.lerp(INDIGO, 0.55); // dunkle Flecken
      ring.push({ p: m.p, c, a, b, w });
    }
    rings.push(ring);
  }
  S.tube(rings, 0.16, true);
  // ---- Flossen: breite Pfeilspitze mit nach unten gezogenen Enden
  const NQ = 7, NC = 4, span = 5.2, sLen = SPINE.getLength();
  for (const sd of [1, -1]) {
    const at = (iq: number, k: number, up: number): P => {
      const q = iq / NQ, u0 = 7.2 * Math.pow(q, 1.45), u1 = lerp(6.2, 7.2, q) - Math.sin(q * Math.PI) * 0.55, u = lerp(u0, Math.max(u0, u1), k);
      const { c, x, f } = frame(Math.max(0.01, 1 - u / sLen)), rim = Math.max(step(0.45, 1, q), step(0.6, 1, k) * 0.9, 1 - step(0, 0.25, k)) * step(0.05, 0.4, q);
      const th = up * 0.62 * Math.sin(Math.PI * k) * Math.pow(1 - q, 0.7) + up * 0.05;
      const p = c.addScaledVector(x, sd * (0.15 + q * span)).addScaledVector(f, th + q * q * 1.5);
      return { p, c: PLUM.clone().lerp(PEACH, rim * 0.8), a: 4, b: F + (sd > 0 ? 0 : 1), w: step(0.1, 0.7, q) };
    };
    for (const up of [1, -1]) for (let i = 0; i < NQ; i++) for (let k = 0; k < NC; k++) {
      const a = at(i, k / NC, up), b = at(i + 1, k / NC, up), c = at(i + 1, (k + 1) / NC, up), d = at(i, (k + 1) / NC, up);
      if (sd * up > 0) S.quad(a, d, c, b); else S.quad(a, b, c, d);
    }
  }
  // ---- Brauen, Lider und Schnabelwulst
  for (const sd of [1, -1]) {
    S.add(place(paint(new THREE.SphereGeometry(1, 8, 5), '#4f1d66', 0.14), { x: sd * 1.42, y: 3.42, z: 2.78, s: [1.4, 0.42, 0.8], ry: sd * 0.45, rz: sd * 0.46, rx: 0.1 }), 1);
    S.add(place(paint(new THREE.SphereGeometry(1, 8, 5), '#3f1660', 0.1), { x: sd * 1.36, y: 2.42, z: 2.32, s: [1.05, 0.85, 0.75], ry: sd * 0.5 }), 0);
  }
  S.add(place(paint(new THREE.ConeGeometry(0.62, 2.3, 7), '#4a1a72', 0.12), { y: 1.0, z: 2.9, rx: Math.PI - 0.35 }), 0);

  // ---- Arme und Tentakel: entlang der geraden Ruheknochen gebaut
  const sucker = (R: number) => {
    const rim = paint(new THREE.CylinderGeometry(R * 0.8, R, R * 0.7, 7), '#f2a2b4', 0.08), hole = place(paint(new THREE.CylinderGeometry(R * 0.42, R * 0.42, R * 0.2, 6), '#a83e62', 0.05), { y: R * 0.3 });
    return merge([rim, hole]);
  };
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), UP = V(0, 1, 0);
  const tube = (b0: number, len: number[], rad: (s: number) => number, roll: number, club: boolean, cups: [number, number][]) => {
    const total = len.reduce((a, b) => a + b, 0), start = len.map((_, i) => len.slice(0, i).reduce((a, b) => a + b, 0)), base = bones[b0].matrixWorld;
    const bind = (z: number): [number, number, number] => {
      let i = 0; while (i < len.length - 1 && z > start[i + 1]) i++;
      const k = (z - start[i]) / len[i];
      if (k < 0.5) return i ? [b0 + i - 1, b0 + i, 0.5 + k] : [b0, b0, 0];
      return i < len.length - 1 ? [b0 + i, b0 + i + 1, k - 0.5] : [b0 + i, b0 + i, 0];
    };
    const NR = club ? 18 : 20, N = 7, R: P[][] = [];
    for (let i = 0; i <= NR; i++) {
      const s = i / NR, z = s * total, r = i === NR ? 0.02 : rad(s), [a, b, w] = bind(z), ring: P[] = [];
      for (let j = 0; j < N; j++) {
        const th = (j / N) * TAU, dn = -Math.cos(th - roll);   // 1 = Seite mit den Saugnäpfen
        const c = VIOLET.clone().lerp(PLUM, step(0.2, 1, s) * 0.6).lerp(PINK, Math.max(0, dn) * (0.25 + 0.35 * s));
        if (s < 0.4) c.lerp(TEAL, 0.22 * (1 - s / 0.4) * Math.max(0, dn + 0.4));
        if ((i * 3 + j * 5) % 11 === 0) c.lerp(INDIGO, 0.5);
        ring.push({ p: V(-Math.sin(th) * r, Math.cos(th) * r * 0.9, z).applyMatrix4(base), c, a, b, w });
      }
      R.push(ring);
    }
    S.tube(R);
    for (const [s, side] of cups) {
      const z = s * total, r = rad(s), th = Math.PI + roll + side * 0.62, n = V(-Math.sin(th), Math.cos(th) * 0.95, 0).normalize(), [a, b, w] = bind(z);
      const g = sucker(Math.max(0.1, r * (club ? 0.42 : 0.4)));
      g.applyMatrix4(m4.compose(V(n.x * r * 0.97, n.y * r * 0.9, z), q4.setFromUnitVectors(UP, n), V(1, 1, 1))).applyMatrix4(base);
      S.add(g, w > 0.5 ? b : a);
    }
  };
  const armR = (s: number) => curve([[0, 1.25], [0.3, 1.08], [0.6, 0.84], [0.85, 0.55], [1, 0.24]], s);
  const armCups: [number, number][] = []; for (let s = 0.2; s < 0.97; s += 0.092 - s * 0.045) armCups.push([s, 1], [s + 0.018, -1]);
  ARM_ANGLE.forEach((_, i) => tube(A0 + i * ARM_LEN.length, ARM_LEN, armR, 0, false, armCups));
  const tenR = (s: number) => curve([[0, 0.78], [0.35, 0.56], [0.58, 0.55], [0.8, 1.12], [0.92, 0.8], [1, 0.12]], s);
  const tenCups: [number, number][] = []; for (let s = 0.6; s < 0.97; s += 0.075) tenCups.push([s, 1], [s + 0.02, -1]);
  // Saugnäpfe der Keulen nach oben aussen gerollt, damit man sie von Deck aus sieht
  TEN_ANGLE.forEach((a, i) => tube(T0 + i * TEN_LEN.length, TEN_LEN, tenR, Math.sign(a) * 1.75, true, tenCups));

  // ---- Leuchtflecken und Narbe: weich auslaufend, liegen auf der Haut
  const G = new Skin(), hot = C('#ffc4d6').multiplyScalar(1.05), rose = C('#ff4a8c').multiplyScalar(0.55), off = C('#000000');
  const spot = (s0: number, th0: number, r: number) => {
    const ring = (k: number, c: THREE.Color, n = 10): P[] => Array.from({ length: n }, (_, i) => {
      const w = (i / n) * TAU, s = s0 + Math.sin(w) * r * k / sLen, m = mantle(s, th0 + (Math.cos(w) * r * k) / curve(GIRTH, s0), 0.1), [a, b, wt] = spineBone(s);
      return { p: m.p, c, a, b, w: wt };
    });
    const mid = ring(0, hot, 1)[0], A = ring(0.42, hot), B = ring(0.75, rose), D = ring(1.55, off);
    for (let i = 0; i < 10; i++) { const j = (i + 1) % 10; G.tri(mid, A[i], A[j], 0); G.quad(A[i], B[i], B[j], A[j], 0); G.quad(B[i], D[i], D[j], B[j], 0); }
  };
  ([[0.6, 0.12, 0.62], [0.49, -0.2, 0.82], [0.38, -0.72, 0.42], [0.33, 0.1, 0.36], [0.7, -0.15, 0.36], [0.55, 1.5, 0.6], [0.42, 1.9, 0.42], [0.66, 2.3, 0.42], [0.5, 2.9, 0.75], [0.36, 2.75, 0.45],
    [0.62, -2.6, 0.5], [0.44, -2.3, 0.62], [0.57, -1.4, 0.45], [0.36, -1.55, 0.55]] as [number, number, number][]).forEach((v) => spot(...v));
  const cyan = C('#2fe6f0'), NB = 12;
  let prev: P[] | null = null;
  for (let i = 0; i <= NB; i++) {
    const k = i / NB, s = lerp(0.455, 0.35, k) + Math.sin(k * 9) * 0.004, th = lerp(-0.62, 0.36, k), h = (0.1 + (i % 2) * 0.05) * Math.sin(Math.PI * k) + 0.02, [a, b, w] = spineBone(s);
    const row = [h * 2.6, h * 0.5, -h * 0.5, -h * 2.6].map((d, n): P => ({ p: mantle(s + d / sLen, th, 0.09).p, c: n % 3 ? cyan : off, a, b, w }));
    if (prev) for (let n = 0; n < 3; n++) G.quad(prev[n], prev[n + 1], row[n + 1], row[n], 0);
    prev = row;
  }

  // ---- Altes Eisen: zwei Harpunen, Anker und Ketten stecken in der linken Seite
  const I = new Skin(), brass = '#a8662e', rust = '#7d4524', bright = '#cf9448';
  const mp = mantle(0.335, 0.74, 0.12), ny = mp.t.clone(), nz = mp.n.clone().addScaledVector(ny, -mp.n.dot(ny)).normalize(), nx = V().crossVectors(ny, nz);
  const mount = new THREE.Matrix4().makeBasis(nx, ny, nz).setPosition(mp.p);
  const harpoon = (len: number) => merge([cyl(0.13, 0.15, len, 7, brass, { y: len / 2 }), cyl(0.24, 0.24, 0.22, 7, rust, { y: len * 0.45 }), cyl(0.24, 0.24, 0.22, 7, rust, { y: len * 0.86 }),
    place(paint(new THREE.ConeGeometry(0.42, 1.15, 4), bright, 0.12), { y: len + 0.5 })]);
  const link = (x: number, y: number, z: number, turn: number, r = 0.24) => place(paint(new THREE.TorusGeometry(r, r * 0.33, 5, 7), turn ? rust : brass, 0.1), { x, y, z, ry: turn ? 1.35 : 0.1, s: [0.8, 1.15, 1] });
  const iron = [
    place(harpoon(3.5), { x: 0.1, y: 0.2, z: -0.2, rz: -0.55, rx: 0.5 }), place(harpoon(2.6), { x: 0.75, y: -0.35, z: -0.2, rz: -0.7, rx: 0.55 }),
    // Anker
    cyl(0.15, 0.17, 2.0, 6, brass, { y: -0.75, z: 0.3 }), cyl(0.1, 0.1, 1.25, 6, rust, { y: -0.1, z: 0.3, rz: Math.PI / 2 }), place(paint(new THREE.TorusGeometry(0.27, 0.09, 5, 9), bright, 0.08), { y: 0.42, z: 0.3 }),
    place(paint(new THREE.TorusGeometry(0.85, 0.15, 5, 9, Math.PI), brass, 0.1), { y: -0.95, z: 0.3, rz: Math.PI }),
    ...[1, -1].map((sd) => place(paint(new THREE.ConeGeometry(0.3, 0.62, 4), bright, 0.1), { x: sd * 0.88, y: -0.78, z: 0.3, rz: sd * 0.25 })),
  ];
  for (let i = 0; i < 7; i++) iron.push(link(1.05 + Math.sin(i) * 0.05, 0.45 - i * 0.42, 0.22 - i * 0.03, i % 2));
  for (let i = 0; i < 4; i++) iron.push(link(1.5, 0.3 - i * 0.42, -0.1, (i + 1) % 2));
  for (let i = 0; i < 5; i++) iron.push(link(0.95 - i * 0.34, 0.62 + Math.sin(i * 0.8) * 0.16, 0.2, i % 2, 0.22));
  for (const g of iron) I.add(g.applyMatrix4(mount), 1);

  // ---- Augen
  const E = new Skin();
  for (const sd of [1, -1]) {
    const tilt = { ry: sd * 0.38, rx: -0.5 };
    E.add(place(paint(new THREE.SphereGeometry(0.82, 12, 8), '#ffffff', 0.04), { x: sd * 1.42, y: 2.55, z: 3.05, ...tilt }), 0);
    const pu = new THREE.Matrix4().compose(V(sd * 1.42, 2.55, 3.05), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt.rx, tilt.ry, 0, 'YXZ')), V(1, 1, 1));
    const g = place(paint(new THREE.SphereGeometry(0.42, 8, 6), '#000000'), { z: 0.55, s: [0.42, 1.4, 0.85] });
    E.add(g.applyMatrix4(pu), 0);
  }
  return { skin: S.build(), glow: G.build(), iron: I.build(), eye: E.build() };
}
