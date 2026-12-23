// Gewitter: dicke, verästelte Blitze mit Glut-Kern und Halo. Regen läuft komplett im Shader:
// feste Tropfen, die um die Kamera "gewickelt" werden.
import * as THREE from 'three';
import { LIGHTS } from './lights';

const BOX = new THREE.Vector3(150, 55, 150);
const MAXSEG = 150;

interface Bolt { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; t: number; dur: number }

export class Storm {
  readonly group = new THREE.Group();
  private mat: THREE.ShaderMaterial;
  private bolts: Bolt[] = [];
  private bi = 0;
  amount = 0;
  /** Richtung zur Kamera: Blitzbänder drehen sich zu ihr */
  view = new THREE.Vector3(0, 1, 1);

  constructor(n = 3400) {
    const base = new Float32Array(n * 6 * 3), end = new Float32Array(n * 6), side = new Float32Array(n * 6), speed = new Float32Array(n * 6), seed = new Float32Array(n * 6);
    const E = [0, 1, 1, 0, 1, 0], S = [-1, -1, 1, -1, 1, 1];
    for (let i = 0; i < n; i++) {
      const x = Math.random() * BOX.x, y = Math.random() * BOX.y, z = Math.random() * BOX.z;
      const sp = 44 + Math.random() * 22, sd = Math.random();
      for (let e = 0; e < 6; e++) {
        const j = i * 6 + e;
        base.set([x, y, z], j * 3);
        end[j] = E[e]; side[j] = S[e]; speed[j] = sp; seed[j] = sd;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(base, 3));
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    g.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
    g.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uFocus: { value: new THREE.Vector3() }, uT: { value: 0 }, uAmt: { value: 0 }, uBox: { value: BOX }, uWind: { value: new THREE.Vector2(0.4, 0.2) }, uLit: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float aEnd; attribute float aSide; attribute float aSpeed; attribute float aSeed;
        uniform vec3 uFocus; uniform float uT; uniform float uAmt; uniform vec3 uBox; uniform vec2 uWind;
        varying float vA; varying float vS;
        void main(){
          vec3 p = position;
          p.y = mod(position.y - uT * aSpeed, uBox.y);
          vec2 drift = uWind * (uBox.y - p.y);
          p.xz = mod(position.xz + drift - uFocus.xz, uBox.xz) - uBox.xz * 0.5 + uFocus.xz;
          vec3 dir = normalize(vec3(uWind.x, -1.0, uWind.y));
          p -= dir * aEnd * 2.4;
          vec3 toC = normalize(cameraPosition - p);
          p += normalize(cross(dir, toC)) * aSide * max(0.03, distance(cameraPosition, p) * 0.0009) * (0.6 + aSeed * 0.6);
          vA = step(aSeed, uAmt * 0.999 - 0.001) * (1.0 - smoothstep(uBox.y * 0.7, uBox.y, p.y)) * (0.25 + 0.75 * (1.0 - aEnd));
          vS = aSide;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA; varying float vS; uniform float uLit;
        void main(){
          if (vA < 0.01) discard;
          gl_FragColor = vec4(vec3(0.62, 0.74, 0.88) * uLit, clamp(vA * 0.42 * (1.0 - vS * vS * 0.6), 0.0, 1.0));
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    const rain = new THREE.Mesh(g, this.mat);
    rain.frustumCulled = false;
    rain.renderOrder = 30;
    this.group.add(rain);
    rain.name = 'regen';

    for (let k = 0; k < 9; k++) {
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAXSEG * 6 * 3), 3));
      bg.setAttribute('aU', new THREE.BufferAttribute(new Float32Array(MAXSEG * 6 * 2), 2));
      const mat = new THREE.ShaderMaterial({
        uniforms: { uI: { value: 0 }, uC: { value: new THREE.Color('#8fb4ff') } },
        vertexShader: 'attribute vec2 aU; varying vec2 vU; void main(){ vU = aU; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `varying vec2 vU; uniform float uI; uniform vec3 uC;
          void main(){
            float a = abs(vU.x), core = exp(-a * a * 260.0), halo = exp(-a * a * 7.0);
            float e = 1.0 - a;
            gl_FragColor = vec4((vec3(1.0) * core * 14.0 + uC * halo * 1.9 * e) * uI * vU.y, 1.0);
          }`,
        transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(bg, mat);
      mesh.frustumCulled = false; mesh.renderOrder = 45; mesh.visible = false;
      this.group.add(mesh);
      this.bolts.push({ mesh, mat, t: 1, dur: 1 });
    }
  }

  /** Blitz zwischen zwei Punkten. w = Breite, jag = Zackigkeit */
  arc(a: THREE.Vector3, b: THREE.Vector3, o: { w?: number; jag?: number; color?: string; dur?: number; forks?: number } = {}) {
    const B = this.bolts[this.bi]; this.bi = (this.bi + 1) % this.bolts.length;
    const pos = B.mesh.geometry.attributes.position as THREE.BufferAttribute, au = B.mesh.geometry.attributes.aU as THREE.BufferAttribute;
    const P = pos.array as Float32Array, A = au.array as Float32Array;
    let n = 0;
    const right = new THREE.Vector3(), d = new THREE.Vector3();
    const seg = (p: THREE.Vector3, q: THREE.Vector3, w0: number, w1: number, i0: number, i1: number) => {
      if (n >= MAXSEG) return;
      d.subVectors(q, p); right.copy(d).cross(this.view).normalize();
      // kleine Überlappung schliesst die Knicke
      const e = d.clone().normalize().multiplyScalar(w0 * 0.12), p2 = p.clone().sub(e), q2 = q.clone().add(e);
      const v = (o3: THREE.Vector3, s: number, w: number, i: number, k: number) => {
        P.set([o3.x + right.x * w * s, o3.y + right.y * w * s, o3.z + right.z * w * s], (n * 6 + k) * 3);
        A.set([s, i], (n * 6 + k) * 2);
      };
      v(p2, -1, w0, i0, 0); v(q2, -1, w1, i1, 1); v(q2, 1, w1, i1, 2); v(p2, -1, w0, i0, 3); v(q2, 1, w1, i1, 4); v(p2, 1, w0, i0, 5);
      n++;
    };
    const path = (p: THREE.Vector3, q: THREE.Vector3, w: number, br: number, depth: number) => {
      const len = p.distanceTo(q), N = Math.max(3, Math.min(22, Math.round(len / (o.w ? Math.max(1.2, o.w * 1.5) : 5.2))));
      const jag = (o.jag ?? 0.16) * len / Math.sqrt(N);
      let last = p.clone();
      const off = new THREE.Vector3();
      for (let k = 1; k <= N; k++) {
        const f = k / N;
        off.x = off.x * 0.72 + (Math.random() - 0.5) * jag; off.y = off.y * 0.72 + (Math.random() - 0.5) * jag * 0.5; off.z = off.z * 0.72 + (Math.random() - 0.5) * jag;
        const c = new THREE.Vector3().lerpVectors(p, q, f).addScaledVector(off, Math.sin(Math.PI * f) * 0.9 + 0.1 * (1 - f));
        if (k === N) c.copy(q);
        seg(last, c, w * (depth ? 1 - f * 0.6 : 1), w * (depth ? 1 - (f + 1 / N) * 0.6 : 1), br * (depth ? 1 - f * 0.7 : 1), br * (depth ? 1 - (f + 1 / N) * 0.7 : 1));
        if (depth < 2 && Math.random() < (o.forks ?? 0.36) && k < N - 1) {
          const dir = new THREE.Vector3().subVectors(q, p).normalize();
          const e = c.clone().addScaledVector(dir, len * (0.12 + Math.random() * 0.2)).add(new THREE.Vector3((Math.random() - 0.5) * len * 0.36, 0, (Math.random() - 0.5) * len * 0.36));
          path(c, e, w * 0.5, br * 0.55, depth + 1);
        }
        last = c;
      }
    };
    path(a, b, o.w ?? 5.2, 1, 0);
    P.fill(0, n * 18); A.fill(0, n * 12);
    pos.needsUpdate = au.needsUpdate = true;
    B.mat.uniforms.uC.value.set(o.color ?? '#7ea6ff');
    B.t = 0; B.dur = o.dur ?? 0.55;
    B.mesh.visible = true;
  }

  /** Einschlag vom Himmel ins Meer */
  strike(x: number, z: number, w = 5.2) {
    const top = new THREE.Vector3(x + (Math.random() - 0.5) * 40, 105, z + (Math.random() - 0.5) * 30);
    this.arc(top, new THREE.Vector3(x, 0, z), w === 5.2 ? {} : { w, jag: 0.15 });
    // nahe Einschläge (schmaler Kanal) beleuchten weniger, sonst ist das ganze Bild weiss
    LIGHTS.flash(x, 7, z, '#9ab8ff', w < 5 ? 22 : 90, w < 5 ? 60 : 110, w < 5 ? 0.4 : 0.6);
  }

  update(dt: number, t: number, focus: THREE.Vector3, cam: THREE.Vector3, light: number) {
    this.mat.uniforms.uT.value = t;
    this.mat.uniforms.uAmt.value = this.amount;
    this.mat.uniforms.uFocus.value.copy(focus);
    this.mat.uniforms.uLit.value = light;
    this.group.children[0].visible = this.amount > 0.02;
    this.view.subVectors(cam, focus).normalize();
    for (const b of this.bolts) {
      if (!b.mesh.visible) continue;
      b.t += dt;
      const k = b.t / b.dur;
      if (k >= 1) { b.mesh.visible = false; continue; }
      // zwei bis drei Nachzuckungen, dann verglüht der Kanal
      const flick = k < 0.12 ? 1 : k < 0.2 ? 0.25 : k < 0.32 ? 0.95 : k < 0.4 ? 0.3 : 0.6 * (1 - (k - 0.4) / 0.6) * (0.7 + 0.3 * Math.sin(b.t * 90));
      b.mat.uniforms.uI.value = flick;
    }
  }
}
