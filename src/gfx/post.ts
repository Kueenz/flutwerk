// Nachbearbeitung: Bloom, Tonwerte, Tilt-Shift (Miniatur-Look), Farbstimmung, Vignette.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTilt: { value: 1 },
    uAspect: { value: 1.6 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uVignette: { value: 0.55 },
    uSat: { value: 1.08 },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTilt; uniform float uAspect; uniform vec3 uTint;
    uniform float uVignette; uniform float uSat; uniform float uTime; uniform vec2 uRes;
    varying vec2 vUv;
    float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main(){
      vec2 uv = vUv;
      vec3 col = texture2D(tDiffuse, uv).rgb;
      float blur = smoothstep(0.3, 0.58, abs(uv.y - 0.5)) * uTilt;
      if (blur > 0.002) {
        vec3 acc = col; float w = 1.0;
        for (int i = 0; i < 16; i++) {
          float fi = float(i);
          float a = fi * 2.39996;
          float r = sqrt(fi + 0.5) / 4.0;
          vec2 off = vec2(cos(a), sin(a)) * r * blur * vec2(1.0 / uAspect, 1.0) * 0.008;
          acc += texture2D(tDiffuse, uv + off).rgb;
          w += 1.0;
        }
        col = acc / w;
      }
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(l), col, uSat);
      col = (col - 0.5) * 1.05 + 0.5;
      col *= uTint;
      vec2 q = uv - 0.5;
      col *= 1.0 - dot(q * vec2(1.0, 1.25), q * vec2(1.0, 1.25)) * uVignette;
      col += (h12(uv * uRes + fract(uTime) * 100.0) - 0.5) * 0.014;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
};

export class Post {
  readonly composer: EffectComposer;
  readonly bloom: UnrealBloomPass;
  readonly grade: ShaderPass;
  private size = new THREE.Vector2();

  constructor(private renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    renderer.getSize(this.size);
    const rt = new THREE.WebGLRenderTarget(this.size.x, this.size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(this.size.x, this.size.y), 0.4, 0.38, 0.95);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
  }

  setSize(w: number, h: number, dpr: number) {
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.grade.uniforms.uAspect.value = w / h;
    this.grade.uniforms.uRes.value.set(w * dpr, h * dpr);
  }

  render(dt: number) {
    this.grade.uniforms.uTime.value += dt;
    this.composer.render(dt);
  }
}
