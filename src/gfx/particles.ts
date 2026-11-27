// Partikel als Billboards (Vierecke, die immer zur Kamera zeigen): Funken, Rauch, Gischt, Leuchten.
import * as THREE from 'three';
import { U } from './uniforms';

export class Billboards {
  readonly mesh: THREE.Mesh;
  readonly off: Float32Array;
  readonly col: Float32Array;
  readonly size: Float32Array;
  private geo: THREE.InstancedBufferGeometry;

  constructor(readonly max: number, additive: boolean, sharp = 2) {
    this.off = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(this.off, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.instanceCount = 0;
    this.geo = geo;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uFogColor: U.uFogColor, uFogDensity: U.uFogDensity },
      vertexShader: /* glsl */ `
        attribute vec3 aOff; attribute vec4 aCol; attribute float aSize;
        varying vec4 vCol; varying vec2 vUv; varying float vDist;
        void main(){
          vCol = aCol; vUv = position.xy * 2.0;
          vec4 mv = viewMatrix * vec4(aOff, 1.0);
          mv.xy += position.xy * aSize;
          vDist = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uFogColor; uniform float uFogDensity;
        varying vec4 vCol; varying vec2 vUv; varying float vDist;
        void main(){
          float d = length(vUv);
          float a = pow(max(1.0 - d, 0.0), ${sharp.toFixed(1)});
          float fog = 1.0 - exp(-uFogDensity * uFogDensity * vDist * vDist);
          ${additive
            ? 'gl_FragColor = vec4(vCol.rgb * a * vCol.a * (1.0 - fog), 1.0);'
            : 'gl_FragColor = vec4(mix(vCol.rgb, uFogColor, fog), a * vCol.a);'}
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 20 : 10;
  }

  set(i: number, x: number, y: number, z: number, r: number, g: number, b: number, a: number, size: number) {
    this.off[i * 3] = x; this.off[i * 3 + 1] = y; this.off[i * 3 + 2] = z;
    this.col[i * 4] = r; this.col[i * 4 + 1] = g; this.col[i * 4 + 2] = b; this.col[i * 4 + 3] = a;
    this.size[i] = size;
  }

  commit(count: number) {
    this.geo.instanceCount = count;
    for (const k of ['aOff', 'aCol', 'aSize']) (this.geo.attributes[k] as THREE.BufferAttribute).needsUpdate = true;
  }
}

interface P {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; max: number;
  s0: number; s1: number;
  r: number; g: number; b: number; a: number;
  grav: number; drag: number; fadeIn: number;
}

export class Particles {
  readonly points: THREE.Mesh;
  private bb: Billboards;
  private list: P[] = [];

  constructor(private max = 600, additive = true) {
    this.bb = new Billboards(max, additive, additive ? 2.2 : 1.6);
    this.points = this.bb.mesh;
  }

  setScale(_px: number, _fov: number) { /* Grösse ist in Welteinheiten */ }

  emit(o: Partial<P> & { x: number; y: number; z: number }) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({
      vx: 0, vy: 0, vz: 0, life: 0, max: 1, s0: 1, s1: 1,
      r: 1, g: 1, b: 1, a: 1, grav: 0, drag: 0, fadeIn: 0.1, ...o,
    } as P);
  }

  update(dt: number) {
    const l = this.list;
    let w = 0;
    for (let i = 0; i < l.length; i++) {
      const p = l[i];
      p.life += dt;
      if (p.life >= p.max) continue;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy *= k; p.vz *= k;
      p.vy -= p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      l[w++] = p;
    }
    l.length = w;
    for (let i = 0; i < w; i++) {
      const p = l[i];
      const t = p.life / p.max;
      const fade = Math.min(1, p.life / p.fadeIn) * (1 - t) * (1 - t * 0.3);
      this.bb.set(i, p.x, p.y, p.z, p.r, p.g, p.b, p.a * fade, p.s0 + (p.s1 - p.s0) * t);
    }
    this.bb.commit(w);
  }
}
