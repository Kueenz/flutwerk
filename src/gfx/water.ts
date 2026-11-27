// Das Wasser – Herzstück der Grafik.
// Gerstner-Wellen, Farbe nach Tiefe, durchscheinender Sandboden mit Lichtmustern,
// Brandung, Sonnenglitzern, Wolkenschatten und nachts Leuchtplankton.
import * as THREE from 'three';
import { U } from './uniforms';
import { WAVES_GLSL, NOISE_GLSL, CLOUD_GLSL } from './waves';

const vertex = /* glsl */ `
${WAVES_GLSL}
varying vec3 vWorld;
varying float vWaveH;
varying float vDamp;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec4 hm = hmSample(wp.xz);
  float damp = depthDamp(max(-hm.r, 0.0));
  vec3 d = gerstnerDisp(wp.xz, uTime, damp);
  wp.xyz += d;
  vWorld = wp.xyz;
  vWaveH = d.y;
  vDamp = damp;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const fragment = /* glsl */ `
${WAVES_GLSL}
${NOISE_GLSL}
${CLOUD_GLSL}
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
uniform vec3 uSkyColor;
uniform vec3 uHorizonColor;
uniform vec3 uDeep;
uniform vec3 uMid;
uniform vec3 uShallow;
uniform vec3 uSand;
uniform vec3 uBio;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uNight;
uniform vec3 uShip;
uniform vec4 uLantern;
uniform vec4 uLighthouse;
varying vec3 vWorld;
varying float vWaveH;
varying float vDamp;
#define PI 3.14159265

float voroEdge(vec2 p, float t){
  vec2 n = floor(p), fr = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int j = -1; j <= 1; j++)
  for (int i = -1; i <= 1; i++){
    vec2 g = vec2(float(i), float(j));
    vec2 o = hash22(n + g);
    o = 0.5 + 0.42 * sin(t * 0.9 + 6.2831 * o);
    vec2 r = g + o - fr;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return sqrt(d2) - sqrt(d1);
}
float caustics(vec2 p, float t){
  float a = voroEdge(p, t);
  float b = voroEdge(p * 1.7 + vec2(3.1, 1.7), t * 1.25);
  return max(1.0 - smoothstep(0.0, 0.14, a), (1.0 - smoothstep(0.0, 0.1, b)) * 0.55);
}

void main(){
  vec2 p = vWorld.xz;
  float t = uTime;
  vec4 hm = hmSample(p);
  float depth = max(-hm.r, 0.0);
  float damp = vDamp;

  // Normalen: grosse Wellen + Kräuseln + unregelmässiges Rauschen
  vec3 N = waveNormal(p, t, damp);
  N += rippleNormal(p, t) * (0.55 + 0.45 * damp);
  vec2 np = p * 0.85 + vec2(t * 0.22, -t * 0.16);
  float e = 0.3;
  float n0 = vnoise(np), nx = vnoise(np + vec2(e, 0.0)), nz = vnoise(np + vec2(0.0, e));
  N += vec3(-(nx - n0), 0.0, -(nz - n0)) * 0.28;
  N = normalize(N);

  vec3 V = normalize(cameraPosition - vWorld);
  vec3 L = normalize(uSunDir);
  float cloud = cloudShadow(p);

  // Wasserfarbe nach Tiefe
  vec3 body = mix(uShallow, uMid, smoothstep(0.2, 4.5, depth));
  body = mix(body, uDeep, smoothstep(4.5, 14.0, depth));

  // Sandboden im Flachwasser mit Lichtmustern (Kaustik)
  float bedVis = exp(-depth * 0.62);
  if (bedVis > 0.02) {
    float cau = caustics(p * 0.24 + N.xz * 0.8, t) * (1.0 - uNight) * cloud;
    vec3 bed = uSand * (0.8 + cau * 1.15);
    body = mix(body, bed * mix(vec3(1.0), uShallow * 1.35, 0.5), bedVis * 0.72);
  }

  float ndl = max(dot(N, L), 0.0);
  vec3 lum = vec3(0.299, 0.587, 0.114);
  vec3 sunW = mix(vec3(dot(uSunColor, lum)), uSunColor, 0.45);
  vec3 ambW = mix(vec3(dot(uAmbient, lum)), uAmbient, 0.6);
  vec3 lit = body * (ambW + sunW * cloud * (0.45 + 0.55 * ndl)) / PI;

  // Himmelsreflexion
  vec3 R = reflect(-V, N);
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 sky = mix(uHorizonColor, uSkyColor, pow(clamp(R.y, 0.0, 1.0), 0.55));
  vec3 col = mix(lit, sky * 0.9, clamp(fres * 1.15, 0.0, 1.0));

  // Sonnenglitzern
  vec3 H = normalize(L + V);
  float nh = max(dot(N, H), 0.0);
  float spec = pow(nh, 900.0) * 34.0 + pow(nh, 110.0) * 0.5;
  col += uSunColor / PI * spec * cloud * smoothstep(-0.02, 0.18, L.y);

  // Schaum
  float fnA = vnoise(p * 0.32 + vec2(t * 0.05, t * 0.03));
  float fnB = vnoise(p * 1.25 - vec2(t * 0.11, -t * 0.04));
  float fn = fnA * 0.6 + fnB * 0.4;
  float shoreLine = 1.0 - smoothstep(0.0, 0.16 + fn * 0.32, depth);
  float wavesIn = sin(depth * 4.5 - t * 1.6 + fnA * 4.0) * 0.5 + 0.5;
  float bands = smoothstep(0.84, 0.97, wavesIn) * (1.0 - smoothstep(0.15, 1.3, depth)) * smoothstep(0.4, 0.62, fn);
  float ob = hm.g;
  float obRing = smoothstep(0.8, 0.97, ob + (fn - 0.5) * 0.3) * 0.85;
  float obBands = smoothstep(0.84, 0.97, sin(ob * 10.0 - t * 1.8) * 0.5 + 0.5) * smoothstep(0.15, 0.6, ob) * smoothstep(0.42, 0.62, fn);
  float crest = smoothstep(0.8, 0.98, vWaveH / WAMP * 0.5 + 0.5) * smoothstep(0.74, 0.88, fnB) * damp;
  float foam = clamp(shoreLine + bands + obRing + obBands + crest * 0.32, 0.0, 1.0);

  vec3 foamDay = (uAmbient + uSunColor * cloud * (0.55 + 0.45 * ndl)) / PI;
  vec3 foamCol = mix(foamDay, foamDay * 0.5 + uBio * 0.75, uNight);
  col = mix(col, foamCol, foam * 0.85);

  // Nachts: Leuchtplankton
  if (uNight > 0.01) {
    vec2 g = floor(p * 1.4);
    float h = hash12(g);
    float tw = sin(t * (1.2 + h * 3.0) + h * 40.0) * 0.5 + 0.5;
    vec2 fp = fract(p * 1.4) - 0.5;
    float dotm = smoothstep(0.2, 0.0, length(fp)) * step(0.991 - bedVis * 0.05, h);
    col += uBio * dotm * tw * 1.6 * uNight;
    col += uBio * bedVis * 0.035 * uNight;
  }

  // Schatten des Schiffs auf dem Wasser
  vec2 sd = p + L.xz / max(L.y, 0.3) * 1.4 - uShip.xy;
  float cs = cos(uShip.z), sn = sin(uShip.z);
  float lz = dot(sd, vec2(sn, cs));
  float lx = dot(sd, vec2(cs, -sn));
  float shadow = exp(-(lx * lx / 5.0 + lz * lz / 34.0) * 1.6);
  col *= 1.0 - shadow * 0.4 * (1.0 - uNight * 0.8);

  // Laternenschein
  vec2 ld = p - uLantern.xy;
  col += vec3(1.0, 0.62, 0.3) * exp(-dot(ld, ld) / 12.0) * uLantern.z;

  // Leuchtturm-Lichtkegel auf dem Wasser
  if (uLighthouse.w > 0.001) {
    vec2 q = p - uLighthouse.xy;
    vec2 b = vec2(cos(uLighthouse.z), sin(uLighthouse.z));
    float along = dot(q, b);
    float perp = abs(q.x * b.y - q.y * b.x);
    float beam = 0.0;
    for (int k = 0; k < 2; k++) {
      float a = k == 0 ? along : -along;
      float w = a * 0.085 + 1.0;
      beam += exp(-perp * perp / (w * w)) * smoothstep(3.0, 16.0, a) * exp(-a / 95.0) * step(0.0, a);
    }
    col += vec3(1.0, 0.82, 0.5) * beam * uLighthouse.w * 0.3;
  }

  float dist = length(cameraPosition - vWorld);
  float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  col = mix(col, uFogColor, fogF);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createWater() {
  const geo = new THREE.PlaneGeometry(760, 760, 300, 300);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: U as any,
    vertexShader: vertex,
    fragmentShader: fragment,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 0;
  return mesh;
}
