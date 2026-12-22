// Wellen: dieselbe Formel auf der CPU (Schiff schaukelt) und auf der GPU (Wasser, Kielwasser).
import { smoothstep } from '../config';

interface Wave { dx: number; dz: number; amp: number; k: number; c: number }

const RAW = [
  { dir: [1.0, 0.6], amp: 0.34, wl: 44 },
  { dir: [-0.45, 1.0], amp: 0.22, wl: 27 },
  { dir: [0.85, -0.5], amp: 0.13, wl: 15 },
  { dir: [-0.9, -0.35], amp: 0.07, wl: 8.5 },
];
const STEEP = 0.55;
const SPEED = 0.55;

export const WAVES: Wave[] = RAW.map((w) => {
  const len = Math.hypot(w.dir[0], w.dir[1]);
  const k = (Math.PI * 2) / w.wl;
  return { dx: w.dir[0] / len, dz: w.dir[1] / len, amp: w.amp, k, c: Math.sqrt(9.8 / k) * SPEED };
});

export function depthDamp(depth: number) {
  return 0.12 + 0.88 * smoothstep(0, 5, depth);
}

/** Wellenhöhe gesamt (1 = ruhig, Sturm bis ~2.2) – auf CPU und GPU gleich */
export const SEA = { amp: 1 };
export function waveHeight(x: number, z: number, t: number, damp = 1) {
  let y = 0;
  for (const w of WAVES) y += w.amp * Math.sin(w.k * (w.dx * x + w.dz * z - w.c * t));
  return y * damp * SEA.amp;
}

const f = (v: number) => v.toFixed(5);

// Kleine Kräuselwellen nur für die Normalen (Glitzern)
const RIPPLES = [
  [0.7, 0.71, 4.4, 0.05], [-0.3, 0.95, 3.1, 0.035], [0.95, -0.2, 2.3, 0.025],
  [-0.8, -0.6, 1.7, 0.018], [0.2, -0.98, 2.8, 0.03], [-0.97, 0.25, 1.3, 0.012],
].map(([x, z, wl, a]) => {
  const l = Math.hypot(x, z), k = (Math.PI * 2) / wl;
  return { dx: x / l, dz: z / l, k, a, c: Math.sqrt(9.8 / k) * 0.7 };
});

export const NOISE_GLSL = /* glsl */ `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
uniform sampler2D uNoise;
// ein Lesezugriff statt vier Hashes: die Grafikkarte mischt die Nachbarn selbst
float vnoise(vec2 p){
  vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
  return textureLod(uNoise, (i + f + 0.5) / 256.0, 0.0).r;
}
float vnoiseHash(vec2 p){
  vec2 i = floor(p), fr = fract(p);
  vec2 u = fr * fr * (3.0 - 2.0 * fr);
  float a = hash12(i), b = hash12(i + vec2(1.0, 0.0)), c = hash12(i + vec2(0.0, 1.0)), d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm2(vec2 p){ return vnoise(p) * 0.6 + vnoise(p * 2.07 + 13.1) * 0.3 + vnoise(p * 4.3 - 7.2) * 0.1; }
float voroF1(vec2 p){
  vec2 n = floor(p), fr = fract(p);
  float d1 = 8.0;
  for (int j = -1; j <= 1; j++)
  for (int i = -1; i <= 1; i++){
    vec2 g = vec2(float(i), float(j));
    vec2 r = g + hash22(n + g) - fr;
    d1 = min(d1, dot(r, r));
  }
  return sqrt(d1);
}
// Schaum-Spitze: Blasenlöcher (0) und Stege (1)
float foamLace(vec2 p, float t){
  float a = voroF1(p * 1.25 + vec2(t * 0.06, -t * 0.045));
  float b = voroF1(p * 2.8 - vec2(t * 0.05, t * 0.07) + 4.7);
  return clamp(smoothstep(0.16, 0.6, a) * 0.6 + smoothstep(0.2, 0.66, b) * 0.4, 0.0, 1.0);
}
// amount 0..1 = wie dicht der Schaum ist; die Spitze gibt die Form
float foamMask(float amount, float lace){
  float th = 1.0 - amount * 1.15;
  return smoothstep(th, th + 0.2, lace);
}
`;

// Wolkenschatten, die langsam über die ganze Welt ziehen
export const CLOUD_GLSL = /* glsl */ `
uniform float uCloudTime;
uniform float uCloudStrength;
float cloudShadow(vec2 xz){
  vec2 p = xz * 0.0105 + vec2(uCloudTime * 0.012, uCloudTime * 0.006);
  float n = fbm2(p);
  float c = smoothstep(0.48, 0.72, n);
  return 1.0 - c * uCloudStrength;
}
`;

export const WAVES_GLSL = /* glsl */ `
uniform sampler2D uHM;
uniform float uWorldSize;
uniform float uTime;
uniform float uWaveAmp;
const vec2 WD[4] = vec2[4](${WAVES.map((w) => `vec2(${f(w.dx)}, ${f(w.dz)})`).join(', ')});
const float WA[4] = float[4](${WAVES.map((w) => f(w.amp)).join(', ')});
const float WK[4] = float[4](${WAVES.map((w) => f(w.k)).join(', ')});
const float WC[4] = float[4](${WAVES.map((w) => f(w.c)).join(', ')});
const float WQ = ${f(STEEP)};
const float WAMP = ${f(WAVES.reduce((s, w) => s + w.amp, 0))};
const vec2 RD[6] = vec2[6](${RIPPLES.map((w) => `vec2(${f(w.dx)}, ${f(w.dz)})`).join(', ')});
const float RK[6] = float[6](${RIPPLES.map((w) => f(w.k)).join(', ')});
const float RA[6] = float[6](${RIPPLES.map((w) => f(w.a)).join(', ')});
const float RC[6] = float[6](${RIPPLES.map((w) => f(w.c)).join(', ')});

vec4 hmSample(vec2 xz){
  vec2 uv = xz / uWorldSize + 0.5;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(-16.0, 0.0, 0.0, 1.0);
  return texture(uHM, uv);
}
float depthDamp(float depth){ return 0.12 + 0.88 * smoothstep(0.0, 5.0, depth); }

vec3 gerstnerDisp(vec2 p, float t, float damp){
  vec3 d = vec3(0.0);
  for (int i = 0; i < 4; i++){
    float ph = WK[i] * (dot(WD[i], p) - WC[i] * t);
    float a = WA[i] * damp * uWaveAmp;
    float c = cos(ph);
    d.x += WQ * a * WD[i].x * c;
    d.z += WQ * a * WD[i].y * c;
    d.y += a * sin(ph);
  }
  return d;
}
float waveH(vec2 p, float t, float damp){
  float y = 0.0;
  for (int i = 0; i < 4; i++) y += WA[i] * sin(WK[i] * (dot(WD[i], p) - WC[i] * t));
  return y * damp * uWaveAmp;
}
vec3 waveNormal(vec2 p, float t, float damp){
  vec3 n = vec3(0.0, 1.0, 0.0);
  for (int i = 0; i < 4; i++){
    float ph = WK[i] * (dot(WD[i], p) - WC[i] * t);
    float wa = WK[i] * WA[i] * damp * uWaveAmp;
    float c = cos(ph);
    n.x -= WD[i].x * wa * c;
    n.z -= WD[i].y * wa * c;
    n.y -= WQ * wa * sin(ph);
  }
  return n;
}
vec3 rippleNormal(vec2 p, float t){
  vec3 n = vec3(0.0);
  for (int i = 0; i < 6; i++){
    float ph = RK[i] * (dot(RD[i], p) - RC[i] * t);
    float s = RK[i] * RA[i] * cos(ph);
    n.x -= RD[i].x * s;
    n.z -= RD[i].y * s;
  }
  return n;
}
`;
