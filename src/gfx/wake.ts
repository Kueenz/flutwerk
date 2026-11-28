// Kielwasser: ein Schaumband hinter dem Schiff, das sich auffächert und verblasst.
// Nachts leuchtet es durch Plankton türkis.
import * as THREE from 'three';
import { U } from './uniforms';
import { WAVES_GLSL, NOISE_GLSL, CLOUD_GLSL } from './waves';

const LIFE = 5.0;

interface WP { x: number; z: number; px: number; pz: number; age: number; spd: number }

export class Wake {
  readonly mesh: THREE.Mesh;
  private pts: WP[] = [];
  private timer = 0;
  private pos: Float32Array;
  private side: Float32Array;
  private age: Float32Array;
  private spd: Float32Array;

  constructor(private max = 80) {
    const n = max * 2;
    this.pos = new Float32Array(n * 3);
    this.side = new Float32Array(n);
    this.age = new Float32Array(n);
    this.spd = new Float32Array(n);
    const idx: number[] = [];
    for (let i = 0; i < max - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSide', new THREE.BufferAttribute(this.side, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAge', new THREE.BufferAttribute(this.age, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSpd', new THREE.BufferAttribute(this.spd, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: U as any,
      vertexShader: /* glsl */ `
        ${WAVES_GLSL}
        attribute float aSide; attribute float aAge; attribute float aSpd;
        varying float vSide; varying float vAge; varying float vSpd; varying vec3 vWorld;
        void main(){
          vec3 p = position;
          float damp = depthDamp(max(-hmSample(p.xz).r, 0.0));
          p.y = waveH(p.xz, uTime, damp) + 0.07;
          vSide = aSide; vAge = aAge; vSpd = aSpd; vWorld = p;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${NOISE_GLSL}
        ${CLOUD_GLSL}
        uniform float uTime;
        uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uAmbient; uniform vec3 uBio;
        uniform float uNight; uniform vec3 uFogColor; uniform float uFogDensity;
        varying float vSide; varying float vAge; varying float vSpd; varying vec3 vWorld;
        void main(){
          float a = clamp(vAge / ${LIFE.toFixed(1)}, 0.0, 1.0);
          float s = abs(vSide);
          vec2 q = vWorld.xz;
          float n = vnoise(q * 0.9 + vec2(uTime * 0.35, 0.0)) * 0.6 + vnoise(q * 2.6 - uTime * 0.3) * 0.4;
          float n2 = vnoise(q * 1.7 - vec2(0.0, uTime * 0.5));
          // zwei feine Schaumlinien, die auseinanderlaufen (Kelvin-Welle)
          float edge = smoothstep(0.66, 0.84, s) * (1.0 - smoothstep(0.9, 1.0, s));
          edge *= pow(max(1.0 - a, 0.0), 1.2) * (0.55 + 0.45 * smoothstep(0.3, 0.6, n));
          // schmale, aufgewühlte Spur direkt hinter dem Heck
          float core = (1.0 - smoothstep(0.0, 0.42, s)) * pow(max(1.0 - a, 0.0), 2.2) * (0.5 + 0.5 * smoothstep(0.25, 0.6, n2 + (1.0 - a) * 0.25));
          // leichte Trübung dazwischen
          float churn = (1.0 - smoothstep(0.3, 0.8, s)) * pow(max(1.0 - a, 0.0), 3.0) * 0.18;
          float amt = max(max(edge, core), churn) * clamp(vSpd * 1.5, 0.0, 1.0) * smoothstep(0.0, 0.08, vAge + 0.02);
          float f = foamMask(clamp(amt * 1.25, 0.0, 1.0), foamLace(q, uTime)) * (0.55 + 0.45 * amt) + amt * 0.12;
          vec3 light = (uAmbient + uSunColor * cloudShadow(q) * 0.9) / 3.14159;
          vec3 col = mix(light, light * 0.4 + uBio * 1.1, uNight);
          float fog = 1.0 - exp(-uFogDensity * uFogDensity * dot(cameraPosition - vWorld, cameraPosition - vWorld));
          col = mix(col, uFogColor, fog);
          if (any(isnan(col)) || isnan(f)) discard;
          gl_FragColor = vec4(col, clamp(f, 0.0, 1.0) * 0.9);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  update(dt: number, x: number, z: number, heading: number, speedFactor: number, sternOffset: number) {
    for (const p of this.pts) p.age += dt;
    while (this.pts.length && this.pts[0].age > LIFE) this.pts.shift();
    const sx = x - Math.sin(heading) * sternOffset;
    const sz = z - Math.cos(heading) * sternOffset;
    const px = Math.cos(heading), pz = -Math.sin(heading);
    this.timer += dt;
    if (speedFactor > 0.05 && this.timer > 0.1) {
      this.timer = 0;
      this.pts.push({ x: sx, z: sz, px, pz, age: 0, spd: speedFactor });
      if (this.pts.length > this.max - 1) this.pts.shift();
    }
    const list = [...this.pts];
    if (speedFactor > 0.05) list.push({ x: sx, z: sz, px, pz, age: 0, spd: speedFactor });
    const n = list.length;
    for (let i = 0; i < n; i++) {
      const p = list[i];
      const w = (0.9 + p.age * 1.25) * (0.6 + 0.4 * p.spd);
      for (let s = 0; s < 2; s++) {
        const k = i * 2 + s;
        const sign = s === 0 ? -1 : 1;
        this.pos[k * 3] = p.x + p.px * w * sign;
        this.pos[k * 3 + 1] = 0;
        this.pos[k * 3 + 2] = p.z + p.pz * w * sign;
        this.side[k] = sign;
        this.age[k] = p.age;
        this.spd[k] = p.spd;
      }
    }
    const g = this.mesh.geometry;
    g.setDrawRange(0, Math.max(0, (n - 1) * 6));
    for (const name of ['position', 'aSide', 'aAge', 'aSpd']) (g.attributes[name] as THREE.BufferAttribute).needsUpdate = true;
  }
}
