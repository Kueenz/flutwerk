// Nachbearbeitung in eigener Kette: Szene → Luft (Umgebungsverdeckung, Dunst, Lichtbahnen, halbe Auflösung)
// → weicher Bloom → alles Übrige in EINEM Durchgang (Tonwerte, Farbstimmung, Unschärfe, Vignette).
import * as THREE from 'three';
import { U } from './uniforms';
import { NOISE_GLSL, CLOUD_GLSL } from './waves';

const VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const LEVELS = 6;

export interface Look {
  /** Farbe der Schatten und Lichter (Teiltonung), Kontrast, Sättigung, Dunst 0..1 und seine Farbe */
  shadow: THREE.Color; light: THREE.Color; contrast: number; sat: number; mist: number; mistColor: THREE.Color;
}

export class Post {
  private rt!: THREE.WebGLRenderTarget;
  private air!: THREE.WebGLRenderTarget;
  private airB!: THREE.WebGLRenderTarget;
  private down: THREE.WebGLRenderTarget[] = [];
  private up: THREE.WebGLRenderTarget[] = [];
  private quad: THREE.Mesh;
  private qs = new THREE.Scene();
  private qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mDown: THREE.ShaderMaterial;
  private mUp: THREE.ShaderMaterial;
  private mAir: THREE.ShaderMaterial;
  private mBlur: THREE.ShaderMaterial;
  private mFinal: THREE.ShaderMaterial;
  private airOn = true;
  private msaa = 4;
  private w = 0; private h = 0; private dpr = 1;

  exposure = 1;
  bloom = 0.4;
  tint = new THREE.Color(1, 1, 1);
  look: Look = { shadow: new THREE.Color(1, 1, 1), light: new THREE.Color(1, 1, 1), contrast: 1.06, sat: 1.1, mist: 0, mistColor: new THREE.Color('#c8d8e0') };
  /** Miniatur-Unschärfe oben und unten */
  tilt = 1;
  /** Treffer: Farbsaum und roter Rand (klingt ab) */
  hurt = 0;
  /** Treffer: k = Anteil am Rumpf */
  hit(k: number) { this.hurt = Math.min(1, this.hurt + 0.25 + k * 3); }
  /** Hitzeflimmern */
  heat = 0;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.PerspectiveCamera) {
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.qs.add(this.quad);
    const mk = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    this.mDown = mk(/* glsl */ `
      varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uFirst;
      vec3 s(vec2 o){ return min(texture2D(tSrc, vUv + o * uPx).rgb, vec3(24.0)); }
      float kw(vec3 c){ return 1.0 / (1.0 + max(c.r, max(c.g, c.b)) * uFirst); }
      void main(){
        // 13 Abtastungen: weich und ohne Flackern
        vec3 a = s(vec2(-2, 2)), b = s(vec2(0, 2)), c = s(vec2(2, 2)), d = s(vec2(-2, 0)), e = s(vec2(0)), f = s(vec2(2, 0)), g = s(vec2(-2, -2)), h = s(vec2(0, -2)), i = s(vec2(2, -2));
        vec3 j = s(vec2(-1, 1)), k = s(vec2(1, 1)), l = s(vec2(-1, -1)), m = s(vec2(1, -1));
        vec3 g0 = (j + k + l + m) * 0.25, g1 = (a + b + d + e) * 0.25, g2 = (b + c + e + f) * 0.25, g3 = (d + e + g + h) * 0.25, g4 = (e + f + h + i) * 0.25;
        float w0 = kw(g0) * 0.5, w1 = kw(g1) * 0.125, w2 = kw(g2) * 0.125, w3 = kw(g3) * 0.125, w4 = kw(g4) * 0.125;
        vec3 o = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / (w0 + w1 + w2 + w3 + w4);
        if (uFirst > 0.5) { float l2 = max(o.r, max(o.g, o.b)); o *= smoothstep(0.72, 1.7, l2); }
        gl_FragColor = vec4(o, 1.0);
      }`, { tSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.mUp = mk(/* glsl */ `
      varying vec2 vUv; uniform sampler2D tSrc; uniform sampler2D tAdd; uniform vec2 uPx; uniform float uK;
      void main(){
        vec3 o = texture2D(tSrc, vUv).rgb * 4.0;
        o += (texture2D(tSrc, vUv + vec2(uPx.x, 0)).rgb + texture2D(tSrc, vUv - vec2(uPx.x, 0)).rgb + texture2D(tSrc, vUv + vec2(0, uPx.y)).rgb + texture2D(tSrc, vUv - vec2(0, uPx.y)).rgb) * 2.0;
        o += texture2D(tSrc, vUv + uPx).rgb + texture2D(tSrc, vUv - uPx).rgb + texture2D(tSrc, vUv + vec2(uPx.x, -uPx.y)).rgb + texture2D(tSrc, vUv + vec2(-uPx.x, uPx.y)).rgb;
        gl_FragColor = vec4(texture2D(tAdd, vUv).rgb + o / 16.0 * uK, 1.0);
      }`, { tSrc: { value: null }, tAdd: { value: null }, uPx: { value: new THREE.Vector2() }, uK: { value: 0.85 } });
    this.mAir = mk(/* glsl */ `
      ${NOISE_GLSL}
      ${CLOUD_GLSL}
      varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uInvVP; uniform mat4 uInvP; uniform vec3 uCam; uniform vec2 uPx; uniform vec2 uProj;
      uniform vec3 uSunDir; uniform float uTime; uniform float uMist; uniform float uNight; uniform float uNear; uniform float uFar;
      float lin(vec2 uv){ float z = texture2D(tDepth, uv).r * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
      vec3 vpos(vec2 uv){ float z = lin(uv); return vec3((uv * 2.0 - 1.0) * uProj * z, -z); }
      void main(){
        vec3 P = vpos(vUv);
        float dz = -P.z;
        // Umgebungsverdeckung: 9 Proben in einer Spirale, Radius in Metern
        vec3 dx = vpos(vUv + vec2(uPx.x, 0.0)), dxm = vpos(vUv - vec2(uPx.x, 0.0)), dy = vpos(vUv + vec2(0.0, uPx.y)), dym = vpos(vUv - vec2(0.0, uPx.y));
        vec3 ex = abs(dx.z - P.z) < abs(P.z - dxm.z) ? dx - P : P - dxm, ey = abs(dy.z - P.z) < abs(P.z - dym.z) ? dy - P : P - dym;
        vec3 n = normalize(cross(ex, ey));
        float j = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
        float occ = 0.0;
        const float RAD = 1.9;
        vec2 rs = RAD / (uProj * dz) * 0.5;
        for (int i = 0; i < 9; i++) {
          float fi = (float(i) + j) / 9.0, a = fi * 15.1 + j * 6.283;
          vec3 q = vpos(vUv + vec2(cos(a), sin(a)) * rs * sqrt(fi)) - P;
          float d2 = dot(q, q);
          occ += clamp(dot(q, n) - 0.06, 0.0, 2.0) / (d2 + 0.12) * clamp(1.0 - d2 / (RAD * RAD), 0.0, 1.0);
        }
        float ao = clamp(1.0 - occ * 0.3, 0.0, 1.0);
        // Luft: vier Proben zwischen Mastspitze und Wasser
        vec4 wh = uInvVP * vec4(vUv * 2.0 - 1.0, texture2D(tDepth, vUv).r * 2.0 - 1.0, 1.0);
        vec3 W = wh.xyz / wh.w, rd = normalize(W - uCam);
        float y1 = max(W.y, 0.2), mist = 0.0, shaft = 0.0;
        for (int i = 0; i < 4; i++) {
          float y = mix(y1, 17.0, (float(i) + j) / 4.0);
          if (y < W.y) continue;
          vec3 S = uCam + rd * ((y - uCam.y) / min(rd.y, -0.05));
          float hgt = exp(-y * 0.17);
          vec2 w = S.xz * 0.018 + vec2(uTime * 0.05, uTime * 0.021);
          mist += smoothstep(0.62 - uMist * 0.5, 1.02, vnoise(w) * 0.62 + vnoise(w * 2.7 + y * 0.12 - uTime * 0.03) * 0.38) * hgt;
          // Lichtbahnen: Lücken der Wolkendecke entlang der Sonnenrichtung
          vec2 cs = S.xz - uSunDir.xz / max(uSunDir.y, 0.25) * y;
          float cl = vnoise(cs * vec2(0.055, 0.021) + vec2(uCloudTime * 0.02, 0.0)) * vnoise(cs * 0.017 + 3.0);
          shaft += smoothstep(0.3, 0.62, cl);
        }
        gl_FragColor = vec4(ao, mist * 0.42, shaft * 0.25, 1.0);
      }`, { tDepth: { value: null }, uInvVP: { value: new THREE.Matrix4() }, uInvP: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uPx: { value: new THREE.Vector2() }, uProj: { value: new THREE.Vector2() },
      uNoise: U.uNoise, uSunDir: U.uSunDir, uTime: U.uTime, uNight: U.uNight, uCloudTime: U.uCloudTime, uCloudStrength: U.uCloudStrength, uMist: { value: 0 }, uNear: { value: 1 }, uFar: { value: 1400 } });
    this.mBlur = mk(/* glsl */ `
      varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        vec3 o = vec3(0.0);
        for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) o += texture2D(tSrc, vUv + (vec2(float(x), float(y)) * 2.0 - 1.0) * uPx).rgb;
        o += (texture2D(tSrc, vUv + vec2(2.4, 0.0) * uPx).rgb + texture2D(tSrc, vUv - vec2(2.4, 0.0) * uPx).rgb + texture2D(tSrc, vUv + vec2(0.0, 2.4) * uPx).rgb + texture2D(tSrc, vUv - vec2(0.0, 2.4) * uPx).rgb) * 0.5;
        gl_FragColor = vec4(o / 6.0, 1.0);
      }`, { tSrc: { value: null }, uPx: { value: new THREE.Vector2() } });
    this.mFinal = mk(/* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tAir; uniform float uAir;
      uniform float uTilt; uniform float uAspect; uniform vec3 uTint; uniform float uTime; uniform vec2 uRes; uniform float uExp; uniform float uBloom;
      uniform vec3 uSh; uniform vec3 uLi; uniform float uCon; uniform float uSat; uniform float uMist; uniform vec3 uMistC; uniform float uHurt; uniform float uHeat; uniform vec3 uSunColor; uniform float uNight; uniform float uFlash; uniform float uStorm;
      float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      vec3 fit(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
      vec3 aces(vec3 c){
        c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * (c / 0.6);
        c = fit(c);
        return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0);
      }
      vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      vec3 grab(vec2 uv){ return min(texture2D(tScene, uv).rgb, vec3(30.0)); }
      void main(){
        vec2 uv = vUv;
        if (uHeat > 0.001) uv += vec2(sin(uv.y * 90.0 + uTime * 4.0), cos(uv.x * 70.0 + uTime * 3.4)) * 0.00055 * uHeat;
        vec3 col = grab(uv);
        vec2 q = vUv - 0.5;
        float edge = dot(q, q);
        // Farbsaum nur bei Treffern und ganz leicht in den Ecken
        float ca = uHurt * 0.007 + edge * 0.0016;
        if (ca > 0.0004) { col.r = grab(uv + q * ca).r; col.b = grab(uv - q * ca).b; }
        float blur = smoothstep(0.32, 0.6, abs(vUv.y - 0.5)) * uTilt;
        if (blur > 0.01) {
          vec3 acc = col; float w = 1.0;
          for (int i = 0; i < 12; i++) {
            float fi = float(i), a = fi * 2.39996, r = sqrt(fi + 0.5) / 3.5;
            vec3 s = min(grab(uv + vec2(cos(a), sin(a)) * r * blur * vec2(1.0 / uAspect, 1.0) * 0.0085), vec3(6.0));
            float k = 1.0 + max(s.r, max(s.g, s.b)) * 0.35; // helle Punkte werden zu runden Scheiben
            acc += s * k; w += k;
          }
          col = acc / w;
        }
        if (uAir > 0.5) {
          vec3 air = texture2D(tAir, vUv).rgb;
          col *= mix(1.0, air.r, 0.85);
          float sunL = dot(uSunColor, vec3(0.3, 0.59, 0.11));
          col += uSunColor * air.b * 0.022 * (1.0 - uNight * 0.75) * (1.0 - uStorm);
          col = mix(col, uMistC * (0.16 + sunL * 0.2 + uFlash * 1.5), clamp(air.g * uMist, 0.0, 0.82));
        }
        col += texture2D(tBloom, vUv).rgb * uBloom;
        col = aces(col * uExp);
        // Teiltonung je Seegebiet: Schatten und Lichter getrennt färben
        float l = dot(col, vec3(0.299, 0.587, 0.114));
        col *= mix(uSh, uLi, smoothstep(0.05, 0.65, l));
        col = mix(vec3(l), col, uSat * (1.0 - 0.2 * uNight));
        col = srgb(clamp(col, 0.0, 1.0));
        // Kontrast: nachts tiefer angesetzt, damit Schatten Zeichnung behalten
        col = mix(vec3(mix(0.46, 0.2, uNight)), col, uCon);
        col *= uTint;
        col *= 1.0 - dot(q * vec2(1.0, 1.2), q * vec2(1.0, 1.2)) * 0.62;
        col = mix(col, vec3(0.62, 0.05, 0.03), smoothstep(0.12, 0.5, edge) * uHurt * 0.55);
        col += (h12(vUv * uRes + fract(uTime) * 100.0) - 0.5) * 0.013;
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }`, { tScene: { value: null }, tBloom: { value: null }, tAir: { value: null }, uAir: { value: 1 }, uTilt: { value: 1 }, uAspect: { value: 1.6 }, uTint: { value: this.tint }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uExp: { value: 1 }, uBloom: { value: 0.4 },
      uSh: { value: this.look.shadow }, uLi: { value: this.look.light }, uCon: { value: 1 }, uSat: { value: 1 }, uMist: { value: 0 }, uMistC: { value: this.look.mistColor }, uHurt: { value: 0 }, uHeat: { value: 0 }, uSunColor: U.uSunColor, uNight: U.uNight, uFlash: U.uFlash, uStorm: U.uStorm });
  }

  /** Luft-Durchgang (Verdeckung, Dunst, Lichtbahnen) und Kantenglättung je Qualität */
  setQuality(high: boolean) {
    if (this.airOn === high && this.w) return;
    this.airOn = high; this.msaa = high ? 4 : 2;
    if (this.w) this.build();
  }

  setSize(w: number, h: number, dpr: number) {
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w; this.h = h; this.dpr = dpr;
    this.build();
  }

  private build() {
    for (const t of [this.rt, this.air, this.airB, ...this.down, ...this.up]) { t?.depthTexture?.dispose(); t?.dispose(); }
    const W = Math.max(2, Math.round(this.w * this.dpr)), H = Math.max(2, Math.round(this.h * this.dpr));
    const hf = { type: THREE.HalfFloatType, depthBuffer: false } as const;
    this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.msaa });
    if (this.airOn) {
      this.rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
      this.air = new THREE.WebGLRenderTarget(W >> 1, H >> 1, { ...hf });
      this.airB = new THREE.WebGLRenderTarget(W >> 1, H >> 1, { ...hf });
    }
    this.down = []; this.up = [];
    let a = W, b = H;
    for (let k = 0; k < LEVELS; k++) {
      a = Math.max(2, a >> 1); b = Math.max(2, b >> 1);
      this.down.push(new THREE.WebGLRenderTarget(a, b, { ...hf }));
      if (k < LEVELS - 1) this.up.push(new THREE.WebGLRenderTarget(a, b, { ...hf }));
    }
    this.mFinal.uniforms.uAspect.value = W / H;
    this.mFinal.uniforms.uRes.value.set(W, H);
  }

  private pass(mat: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.qs, this.qc);
  }

  render(dt: number) {
    const r = this.renderer, cam = this.camera;
    r.setRenderTarget(this.rt);
    r.render(this.scene, cam);
    if (this.airOn) {
      const u = this.mAir.uniforms;
      u.tDepth.value = this.rt.depthTexture;
      u.uInvVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert();
      u.uCam.value.copy(cam.position);
      u.uProj.value.set(1 / cam.projectionMatrix.elements[0], 1 / cam.projectionMatrix.elements[5]);
      u.uPx.value.set(1 / this.air.width, 1 / this.air.height);
      u.uNear.value = cam.near; u.uFar.value = cam.far;
      u.uMist.value = this.look.mist;
      this.pass(this.mAir, this.air);
      this.mBlur.uniforms.tSrc.value = this.air.texture;
      this.mBlur.uniforms.uPx.value.copy(u.uPx.value);
      this.pass(this.mBlur, this.airB);
    }
    let src = this.rt;
    this.down.forEach((d, k) => {
      this.mDown.uniforms.tSrc.value = src.texture;
      this.mDown.uniforms.uPx.value.set(1 / src.width, 1 / src.height);
      this.mDown.uniforms.uFirst.value = k === 0 ? 1 : 0;
      this.pass(this.mDown, d);
      src = d;
    });
    for (let k = LEVELS - 2; k >= 0; k--) {
      this.mUp.uniforms.tSrc.value = src.texture;
      this.mUp.uniforms.tAdd.value = this.down[k].texture;
      this.mUp.uniforms.uPx.value.set(1 / src.width, 1 / src.height);
      this.pass(this.mUp, this.up[k]);
      src = this.up[k];
    }
    const f = this.mFinal.uniforms;
    this.hurt = Math.max(0, this.hurt - dt * 2.2);
    f.tScene.value = this.rt.texture; f.tBloom.value = src.texture; f.tAir.value = this.airOn ? this.airB.texture : null;
    f.uAir.value = this.airOn ? 1 : 0; f.uTilt.value = this.tilt; f.uTime.value += dt; f.uExp.value = this.exposure; f.uBloom.value = this.bloom;
    f.uCon.value = this.look.contrast; f.uSat.value = this.look.sat; f.uMist.value = this.look.mist; f.uHurt.value = this.hurt; f.uHeat.value = this.heat;
    this.pass(this.mFinal, null);
  }
}
