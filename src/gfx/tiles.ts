// Kachelbare Grundtextur für Wasser und Schaum, einmal beim Start auf der Grafikkarte berechnet.
// rg = Wellennormale aus 56 Wellen mit ganzzahligen Wellenzahlen (kachelt nahtlos, kein sichtbares Gitter)
// b  = Schaumspitze (Stege zwischen Blasen, mehrere Grössen), a = Lichtmuster am Meeresboden
import * as THREE from 'three';
import { U } from './uniforms';
import { rng } from '../noise';

export function bakeTiles(renderer: THREE.WebGLRenderer) {
  const S = 512, N = 56, R = rng(4711);
  const w: string[] = [];
  let sum = 0;
  for (let k = 0; k < N; k++) {
    // Richtungen streuen um den Wind, kurze Wellen streuen stärker
    const len = 2 + Math.pow(k / N, 1.5) * 34;
    const a = 0.55 + (R() + R() + R() - 1.5) * (0.9 + (k / N) * 1.7);
    const kx = Math.round(Math.cos(a) * len), ky = Math.round(Math.sin(a) * len);
    const l = Math.hypot(kx, ky) || 1;
    const amp = Math.pow(l, -0.72) * (0.6 + R() * 0.8);
    sum += amp * amp;
    w.push(`vec4(${kx.toFixed(1)}, ${ky.toFixed(1)}, ${amp.toFixed(4)}, ${(R() * 6.2832).toFixed(4)})`);
  }
  const mat = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      const vec4 W[${N}] = vec4[${N}](${w.join(', ')});
      vec2 h22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
      // kachelbares Zellmuster: x = Abstand zum nächsten Punkt, y = Abstand zur Zellgrenze
      vec2 cells(vec2 uv, float n, float seed){
        vec2 p = uv * n, i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
          vec2 g = vec2(float(x), float(y));
          vec2 r = g + 0.1 + 0.8 * h22(mod(i + g, n) + seed) - f;
          float d = dot(r, r);
          if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        }
        return vec2(sqrt(d1), sqrt(d2) - sqrt(d1));
      }
      void main(){
        vec2 n = vec2(0.0);
        for (int i = 0; i < ${N}; i++) n += W[i].xy / length(W[i].xy) * W[i].z * cos(6.2831853 * dot(W[i].xy, vUv) + W[i].w);
        n /= ${Math.sqrt(sum / 2).toFixed(4)};
        // leicht verzogene Koordinaten: die Zellen wirken gewachsen statt gerastert
        vec2 q = vUv + 0.012 * vec2(sin(6.2831853 * (vUv.y * 3.0 + 0.2)), cos(6.2831853 * (vUv.x * 4.0 + 0.7)));
        vec2 a = cells(q, 7.0, 1.0), b = cells(q, 15.0, 5.0), c = cells(q, 33.0, 9.0);
        float ridge = (1.0 - smoothstep(0.0, 0.34, a.y)) * 0.55 + (1.0 - smoothstep(0.0, 0.36, b.y)) * 0.42 + (1.0 - smoothstep(0.0, 0.5, c.y)) * 0.26;
        float lace = clamp(ridge * 0.86 + (1.0 - a.x) * 0.12, 0.0, 1.0);
        vec2 e = cells(q + 0.31, 6.0, 21.0), g = cells(q * 1.0 + 0.17, 11.0, 31.0);
        float cau = pow(1.0 - clamp(e.y * 1.5, 0.0, 1.0), 5.0) + pow(1.0 - clamp(g.y * 1.4, 0.0, 1.0), 5.0) * 0.5;
        gl_FragColor = vec4(n, lace, cau);
      }`,
    depthTest: false, depthWrite: false,
  });
  const rt = new THREE.WebGLRenderTarget(S, S, {
    type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: 4,
  });
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  scene.add(quad);
  const old = renderer.getRenderTarget();
  renderer.setRenderTarget(rt);
  renderer.render(scene, cam);
  renderer.setRenderTarget(old);
  quad.geometry.dispose(); mat.dispose();
  U.uTile.value = rt.texture;
}

export const TILE_GLSL = /* glsl */ `
uniform sampler2D uTile;
// Schaum: amt 0..1 = Dichte, die Spitze gibt die Form; weiche Kante statt Krümel
float foamTex(vec2 p, float t){
  float a = texture2D(uTile, p * 0.052 + vec2(t * 0.0035, -t * 0.0025)).b;
  float b = texture2D(uTile, p.yx * 0.131 + vec2(-t * 0.006, t * 0.005)).b;
  return clamp(a * 0.72 + b * 0.5, 0.0, 1.0);
}
float foamCover(float amt, float lace){
  float th = 1.0 - amt * 1.2;
  return smoothstep(th - 0.08, th + 0.34, lace) * smoothstep(0.0, 0.12, amt);
}
float causticTex(vec2 p, float t){
  return min(texture2D(uTile, p * 0.031 + vec2(t * 0.010, t * 0.006)).a, texture2D(uTile, p.yx * 0.037 + vec2(-t * 0.008, t * 0.009)).a) * 1.6;
}
`;
