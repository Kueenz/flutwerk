// Ansagen auf dem Wasser: Kreis oder Kegel füllt sich, bis der Angriff einschlägt. Wer drin bleibt, wird getroffen.
import * as THREE from 'three';
import type { Mark } from '../shared/attacks';
import { U } from '../gfx/uniforms';
import { WAVES_GLSL } from '../gfx/waves';

interface T { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; t: number; dur: number; hold: number; on: boolean }
const TINT: Record<Mark['fx'], string> = { blitz: '#6fb0ff', glut: '#ff7a1e', moerser: '#ff4a34' };

const VERT = /* glsl */ `${WAVES_GLSL}
  varying vec2 vP;
  void main(){
    vP = position.xz;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    wp.xyz += gerstnerDisp(wp.xz, uTime, depthDamp(max(-hmSample(wp.xz).r, 0.0)));
    wp.y += 0.16;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const WAVE_U = { uHM: U.uHM, uWorldSize: U.uWorldSize, uTime: U.uTime, uWaveAmp: U.uWaveAmp };
let ringGeo: THREE.BufferGeometry | null = null;

/** Feiner Ring auf dem Wasser (Aura, Warnung): Strichstärke in Metern, egal wie gross der Gegner ist */
export function waterRing(color: string, dashes: number) {
  if (!ringGeo) { ringGeo = new THREE.PlaneGeometry(2.4, 2.4, 22, 22); ringGeo.rotateX(-Math.PI / 2); }
  const mat = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(color) }, uR: { value: 5 }, uO: { value: 1 }, uN: { value: dashes }, ...WAVE_U },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `varying vec2 vP; uniform vec3 uC; uniform float uR, uO, uN, uTime;
      void main(){
        float r = length(vP), m = (r - 1.0) * uR, an = atan(vP.x, vP.y) / 6.28318;
        if (r > 1.18 || r < 0.5) discard;
        float w = 0.1 + uR * 0.007;
        float line = 1.0 - smoothstep(w, w * 2.0, abs(m));
        float seg = uN < 0.5 ? 1.0 : smoothstep(0.08, 0.14, abs(fract(an * uN + uTime * 0.12) - 0.5) * 1.0) ;
        float halo = exp(-m * m / (uR * uR * 0.014)) * 0.15;
        gl_FragColor = vec4(uC * (line * seg * 0.95 + halo) * uO, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -40,
  });
  const mesh = new THREE.Mesh(ringGeo, mat);
  mesh.renderOrder = 38; mesh.visible = false;
  return mesh;
}

export class Telegraphs {
  readonly group = new THREE.Group();
  private pool: T[] = [];
  private geo: THREE.BufferGeometry;

  constructor() {
    this.geo = new THREE.PlaneGeometry(2.16, 2.16, 26, 26);
    this.geo.rotateX(-Math.PI / 2);
  }

  private make(): T {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uC: { value: new THREE.Color() }, uK: { value: 0 }, uR: { value: 8 }, uA: { value: 4 }, uT: { value: 0 }, uO: { value: 1 }, ...WAVE_U },
      // liegt auf den Wellen: der Rumpf verdeckt die Markierung, nicht umgekehrt
      vertexShader: VERT,
      fragmentShader: /* glsl */ `varying vec2 vP; uniform vec3 uC; uniform float uK, uR, uA, uT, uO;
        // Linie in Metern, unabhängig von der Grösse der Zone
        float ln(float d, float w){ return 1.0 - smoothstep(w * 0.5, w, abs(d)); }
        void main(){
          float r = length(vP), an = abs(atan(vP.x, vP.y)), m = r * uR;
          float side = uA < 3.2 ? (uA - an) * m : 99.0;   // Abstand zur Kegelflanke in Metern
          if (r > 1.0 || side < 0.0) discard;
          float front = m - uK * uR;                        // die Füllung wächst von innen nach aussen
          float edge = max(ln((1.0 - r) * uR - 0.2, 0.34), uA < 3.2 ? ln(side - 0.2, 0.34) : 0.0);
          float fill = 1.0 - smoothstep(-0.2, 0.2, front);
          float hatch = smoothstep(0.35, 0.65, abs(fract((vP.x + vP.y) * uR * 0.22 - uT * 0.9) - 0.5) * 2.0);
          float wave = ln(front, 0.45);
          float late = smoothstep(0.72, 1.0, uK) * (0.5 + 0.5 * sin(uT * 34.0));
          float a = edge * 0.95 + wave * 0.6 + fill * (0.17 + 0.1 * hatch + 0.2 * late) + (1.0 - fill) * (0.07 + 0.05 * hatch);
          vec3 c = mix(vec3(1.0, 0.16, 0.07), uC, 0.45 * fill + 0.2) * (0.95 + late * 0.5 + wave * 0.35);
          gl_FragColor = vec4(c, clamp(a, 0.0, 1.0) * uO);
        }`,
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -40,
    });
    const mesh = new THREE.Mesh(this.geo, mat);
    mesh.renderOrder = 39; mesh.visible = false;
    this.group.add(mesh);
    const o: T = { mesh, mat, t: 0, dur: 1, hold: 0, on: false };
    this.pool.push(o);
    return o;
  }

  /** hold: so lange bleibt die Zone nach dem Einschlag gefährlich (Feuerkegel) */
  add(m: Mark, hold = 0) {
    const o = this.pool.find((q) => !q.on) ?? this.make();
    o.on = true; o.t = 0; o.dur = m.dur; o.hold = hold;
    o.mesh.visible = true;
    o.mesh.position.set(m.x, 0, m.z);
    o.mesh.rotation.y = m.h;
    o.mesh.scale.set(m.r, 1, m.r);
    const u = o.mat.uniforms;
    u.uC.value.set(TINT[m.fx]); u.uR.value = m.r; u.uA.value = m.s === 'k' ? m.a : 4;
  }

  update(dt: number, t: number) {
    for (const o of this.pool) {
      if (!o.on) continue;
      o.t += dt;
      const u = o.mat.uniforms;
      u.uK.value = Math.min(1, o.t / o.dur); u.uT.value = t;
      u.uO.value = o.t < 0.12 ? o.t / 0.12 : o.t > o.dur ? Math.max(0, 1 - (o.t - o.dur - o.hold) / 0.2) * (o.hold ? 0.55 : 1) : 1;
      if (o.t > o.dur + o.hold + 0.2) { o.on = false; o.mesh.visible = false; }
    }
  }
}
