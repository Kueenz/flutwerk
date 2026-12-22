// Schwebende Teilchen, die jedem Seegebiet seine Luft geben: Glut, Schnee, Sporen, Asche, Irrlichter, Sternenstaub.
// Komplett im Shader, um die Kamera gewickelt – kein Aufwand auf der CPU.
import * as THREE from 'three';
import { U } from './uniforms';

const KIND = {
  glut: { n: 420, c: ['#ff7a20', '#ffc060'], size: 0.34, rise: 2.4, sway: 1.6, glow: 3.2, add: true, day: 1, blink: 0.5 },
  schnee: { n: 700, c: ['#ffffff', '#dcefff'], size: 0.34, rise: -2.6, sway: 1.5, glow: 0.8, add: false, day: 1, blink: 0 },
  sporen: { n: 320, c: ['#3affe0', '#9a7aff'], size: 0.42, rise: 0.5, sway: 1.9, glow: 1.9, add: true, day: 0.25, blink: 0.8 },
  asche: { n: 260, c: ['#b8a890', '#6a5a4a'], size: 0.3, rise: -0.9, sway: 2.2, glow: 0.7, add: false, day: 1, blink: 0 },
  irrlicht: { n: 150, c: ['#7affc0', '#d8ffa0'], size: 0.95, rise: 0.25, sway: 3.4, glow: 2.4, add: true, day: 0.6, blink: 0.9 },
  sterne: { n: 420, c: ['#cfe0ff', '#ffb8f0'], size: 0.4, rise: 0.9, sway: 1.1, glow: 2.8, add: true, day: 0.7, blink: 0.9 },
} as const;
export type MoteKind = keyof typeof KIND;

export class Motes {
  readonly mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private day: number;
  private glow: number;

  constructor(kind: MoteKind) {
    const K = KIND[kind];
    this.day = K.day; this.glow = K.glow;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const s = new Float32Array(K.n * 4), b = new Float32Array(K.n * 3);
    for (let i = 0; i < K.n; i++) { for (let k = 0; k < 4; k++) s[i * 4 + k] = Math.random(); for (let k = 0; k < 3; k++) b[i * 3 + k] = Math.random(); }
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4));
    g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 3));
    g.instanceCount = K.n;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uC: { value: new THREE.Vector3() }, uI: { value: 1 }, uA: { value: new THREE.Color(K.c[0]) }, uB: { value: new THREE.Color(K.c[1]) }, uAmbient: U.uAmbient },
      vertexShader: /* glsl */ `
        attribute vec4 aS; attribute vec3 aB; uniform float uTime; uniform vec3 uC;
        varying vec2 vU; varying float vA; varying float vM;
        void main(){
          const vec3 B = vec3(170.0, 26.0, 150.0);
          vec3 p = aB * B;
          p.y = mod(p.y + uTime * ${K.rise.toFixed(2)} * (0.5 + aS.x), B.y);
          p.x += sin(uTime * (0.3 + aS.y * 0.5) + aS.z * 40.0) * ${K.sway.toFixed(2)} + uTime * 0.7;
          p.z += cos(uTime * (0.25 + aS.x * 0.5) + aS.w * 40.0) * ${K.sway.toFixed(2)} + uTime * 0.3;
          p.xz = mod(p.xz - uC.xz, B.xz) - B.xz * 0.5 + uC.xz;
          vec2 e = abs(p.xz - uC.xz) / (B.xz * 0.5);
          vA = (1.0 - smoothstep(0.8, 1.0, max(e.x, e.y))) * smoothstep(0.0, 1.5, p.y) * (1.0 - smoothstep(B.y * 0.65, B.y, p.y));
          vA *= 1.0 - ${K.blink.toFixed(2)} * (0.5 + 0.5 * sin(uTime * (1.0 + aS.w * 2.5) + aS.x * 50.0));
          vM = aS.z; vU = position.xy * 2.0;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          mv.xy += position.xy * ${K.size.toFixed(2)} * (0.5 + aS.y);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vU; varying float vA; varying float vM; uniform vec3 uA; uniform vec3 uB; uniform float uI; uniform vec3 uAmbient;
        void main(){
          float d = length(vU), a = pow(max(1.0 - d, 0.0), 1.8) * vA;
          vec3 c = mix(uA, uB, vM);
          gl_FragColor = ${K.add ? 'vec4(c * a * uI, 1.0)' : 'vec4(c * (0.25 + uAmbient * 0.5), a * 0.85)'};
        }`,
      transparent: true, depthWrite: false, blending: K.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 24;
  }

  update(focus: THREE.Vector3, night: number) {
    this.mat.uniforms.uC.value.copy(focus);
    this.mat.uniforms.uI.value = this.glow * (this.day + (1 - this.day) * night);
  }
}
