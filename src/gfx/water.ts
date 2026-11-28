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
uniform float uQuality;
uniform vec4 uShip;
uniform vec2 uShipDim;
uniform vec4 uGlim[48];
uniform vec4 uSplash[8];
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
  vec3 lum = vec3(0.299, 0.587, 0.114);
  float sunLum = dot(uSunColor, lum) / PI;

  // Meeresboden im Flachwasser: Sandrippel, Seegras, Steine, Lichtmuster, Fische
  float bedVis = exp(-depth * 0.62);
  if (bedVis > 0.02) {
    float rip = sin(dot(p, vec2(0.83, 0.55)) * 2.4 + vnoise(p * 0.28) * 6.0) * 0.5 + 0.5;
    float grass = smoothstep(0.6, 0.74, fbm2(p * 0.055 + 11.0)) * smoothstep(0.7, 2.6, depth);
    float pv = voroF1(p * 0.42 + 2.3);
    float pebble = (1.0 - smoothstep(0.07, 0.19, pv)) * step(0.7, hash12(floor(p * 0.42 + 2.3)));
    vec3 bed = uSand * (0.86 + rip * 0.12);
    bed = mix(bed, vec3(0.13, 0.26, 0.1), grass * 0.75);
    bed = mix(bed, uSand * 0.42, pebble * 0.7);
    float cau = caustics(p * 0.24 + N.xz * 0.8, t) * (1.0 - uNight) * cloud;
    bed *= 0.8 + cau * 1.15;
    // kleine Fischschwärme
    vec2 fc = floor(p / 7.0);
    float fh = hash12(fc + 17.0);
    if (uQuality > 0.5 && fh > 0.8 && depth > 0.7 && depth < 4.5) {
      for (int k = 0; k < 3; k++) {
        float fk = float(k);
        float dirS = fh > 0.9 ? 1.0 : -1.0;
        float ang = t * (0.5 + fh * 0.4) * dirS + fh * 40.0 + fk * 0.55;
        vec2 cen = (fc + 0.5) * 7.0 + vec2(cos(fk * 2.1 + fh * 9.0), sin(fk * 2.1 + fh * 9.0)) * 0.6;
        vec2 fpos = cen + vec2(cos(ang), sin(ang)) * (1.9 + fk * 0.35);
        vec2 fdir = vec2(-sin(ang), cos(ang)) * dirS;
        vec2 rel = p - fpos;
        float al = dot(rel, fdir), ac = dot(rel, vec2(-fdir.y, fdir.x));
        ac += sin(al * 7.0 + t * 14.0) * 0.04;
        float fish = 1.0 - smoothstep(0.75, 1.0, length(vec2(al / 0.42, ac / 0.12)));
        bed *= 1.0 - fish * 0.55;
      }
    }
    body = mix(body, bed * mix(vec3(1.0), uShallow * 1.35, 0.5), bedVis * 0.72);
  }

  float ndl = max(dot(N, L), 0.0);
  vec3 sunW = mix(vec3(dot(uSunColor, lum)), uSunColor, 0.45);
  vec3 ambW = mix(vec3(dot(uAmbient, lum)), uAmbient, 0.6);
  vec3 lit = body * (ambW + sunW * cloud * (0.45 + 0.55 * ndl)) / PI;

  // Licht scheint durch die Wellenkämme
  float crestH = vWaveH / (WAMP * uWaveAmp) * 0.5 + 0.5;
  lit += uShallow * smoothstep(0.55, 1.0, crestH) * damp * sunLum * cloud * 0.16;

  // Himmelsreflexion
  vec3 R = reflect(-V, N);
  float fres = 0.02 + 0.98 * pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 5.0);
  vec3 sky = mix(uHorizonColor, uSkyColor, pow(clamp(R.y, 0.0, 1.0), 0.55));
  vec3 col = mix(lit, sky * mix(0.9, 0.4, uNight), clamp(fres * mix(1.15, 0.7, uNight), 0.0, 1.0));

  // Sonnenglitzern + funkelnde Lichtpunkte
  vec3 H = normalize(L + V);
  float nh = max(dot(N, H), 0.0);
  float gn = vnoise(p * 5.3 + vec2(t * 1.6, -t * 1.1)) * vnoise(p * 4.1 - vec2(t * 0.9, t * 1.3));
  float sparkle = smoothstep(0.62, 0.78, gn) * pow(nh, 90.0) * 2.5;
  float broad = min(pow(nh, 900.0) * 20.0 + pow(nh, 110.0) * 0.4, 6.0);
  // nachts kein breiter Mondpfad, nur feine funkelnde Punkte
  float spec = broad * (1.0 - smoothstep(0.25, 0.75, uNight)) + sparkle * mix(1.0, 0.12, uNight);
  col += uSunColor / PI * spec * cloud * smoothstep(-0.02, 0.18, L.y);

  // --- Schaum ---
  float fnA = vnoise(p * 0.32 + vec2(t * 0.05, t * 0.03));
  // Brandung: Kontaktlinie + Wellen, die ans Ufer laufen
  float shoreAmt = 1.0 - smoothstep(0.0, 0.5 + fnA * 0.3, depth);
  float swash = sin(depth * 3.4 - t * 1.5 + fnA * 3.5);
  shoreAmt = max(shoreAmt, smoothstep(0.5, 0.95, swash) * (1.0 - smoothstep(0.1, 2.4, depth)) * 0.8);
  // Hindernisse: Ring + nach aussen laufende Wellen
  float ob = hm.g;
  float obAmt = smoothstep(0.62, 0.95, ob) * 0.95 + smoothstep(0.55, 0.95, sin(ob * 9.0 - t * 1.7)) * smoothstep(0.08, 0.5, ob) * 0.55;
  // Schaumkronen auf hoher See (in Gruppen, mit dem Wind wandernd)
  float patchN = vnoise(p * 0.04 + vec2(t * 0.02, t * 0.012));
  float capAmt = smoothstep(0.8, 0.99, crestH) * smoothstep(0.6, 0.86, patchN) * damp * 0.6;
  // feine Windstreifen
  vec2 wd = vec2(0.857, 0.514);
  vec2 wp = vec2(dot(p, wd), dot(p, vec2(-wd.y, wd.x)));
  float streak = vnoise(vec2(wp.x * 0.05 - t * 0.12, wp.y * 0.8)) * vnoise(vec2(wp.x * 0.1 + 3.0, wp.y * 0.4 - t * 0.04));
  float streakAmt = smoothstep(0.52, 0.74, streak) * 0.26 * damp * smoothstep(3.0, 8.0, depth);
  // Bugwelle und Schaum am Rumpf
  float cs = cos(uShip.z), sn = sin(uShip.z);
  vec2 hd = p - uShip.xy;
  float lzH = dot(hd, vec2(sn, cs)), lxH = dot(hd, vec2(cs, -sn));
  float spd = uShip.w;
  float hullD = length(vec2(lxH / uShipDim.x, (lzH - 0.2) / uShipDim.y)) - 1.0;
  float hullAmt = (1.0 - smoothstep(0.0, 0.16 + spd * 0.3, hullD)) * smoothstep(-0.14, 0.02, hullD) * (0.55 + 0.45 * spd);
  float bowD = abs(lxH) - (uShipDim.x + (uShipDim.y - 0.1 - lzH) * 0.32);
  float bowLine = exp(-bowD * bowD * 2.5) * smoothstep(-uShipDim.y + 1.3, 2.0, lzH) * (1.0 - smoothstep(uShipDim.y - 0.5, uShipDim.y + 0.5, lzH));
  hullAmt = max(hullAmt, bowLine * spd * 0.85);
  // Lichtringe um Glimmer
  vec3 glimLight = vec3(0.0);
  float glimRing = 0.0;
  for (int i = 0; i < 48; i++) {
    if (uQuality < 0.5 && i >= 0) break;
    vec4 g = uGlim[i];
    if (g.w <= 0.0) continue;
    vec2 d = p - g.xy;
    float dd = dot(d, d);
    if (dd > 120.0) continue;
    float r = sqrt(dd);
    vec3 gc = g.z > 0.5 ? vec3(0.25, 0.85, 1.0) : vec3(1.0, 0.7, 0.28);
    glimLight += gc * exp(-dd / 6.0) * g.w;
    float ph = fract(t * 0.42 + float(i) * 0.37);
    float rd = r - ph * 8.5;
    glimRing += exp(-rd * rd * 5.0) * (1.0 - ph) * g.w;
  }

  // Einschläge: Schaumring, der sich ausbreitet
  float splashAmt = 0.0;
  for (int i = 0; i < 8; i++) {
    vec4 sp = uSplash[i];
    float age = t - sp.z;
    if (age < 0.0 || age > 2.5) continue;
    vec2 sd2 = p - sp.xy;
    float r = length(sd2);
    float rr = age * 5.5;
    float ringD = r - rr;
    splashAmt += exp(-ringD * ringD * 2.5) * (1.0 - age / 2.5) * sp.w * 0.7;
    splashAmt += (1.0 - smoothstep(0.0, 0.8 + age, r)) * (1.0 - smoothstep(0.0, 0.9, age)) * sp.w * 0.8;
  }
  float amt = clamp(max(max(shoreAmt, obAmt), max(capAmt, streakAmt)) + hullAmt + glimRing * 0.35 + splashAmt * 0.6, 0.0, 1.0);
  vec3 foamDay = (uAmbient + uSunColor * cloud * (0.55 + 0.45 * ndl)) / PI;
  vec3 foamCol = mix(foamDay, foamDay * 0.5 + uBio * 0.85, uNight);
  if (amt > 0.01) {
    float lace = foamLace(p, t);
    // wenig Schaum = gar keiner (keine verstreuten Flocken), viel Schaum = dichte Spitze
    float foam = foamMask(clamp((amt - 0.14) / 0.86, 0.0, 1.0), lace);
    // aufgeschäumtes Wasser ist heller und türkiser
    float aer = max(max(shoreAmt, obAmt), hullAmt);
    col += uShallow * aer * 0.06 * (sunLum + uNight * 0.6);
    col = mix(col, foamCol, foam * (0.5 + 0.45 * amt));
  }
  col += glimLight * (0.3 + uNight * 0.7);

  // Nachts: Leuchtplankton und Leuchtalgen in den Lagunen
  if (uNight > 0.01) {
    vec2 g = floor(p * 1.4);
    float h = hash12(g);
    float tw = sin(t * (1.2 + h * 3.0) + h * 40.0) * 0.5 + 0.5;
    vec2 fp = fract(p * 1.4) - 0.5;
    float dotm = smoothstep(0.2, 0.0, length(fp)) * step(0.991 - bedVis * 0.05, h);
    col += uBio * dotm * tw * 1.6 * uNight;
    float algae = smoothstep(0.55, 0.8, fbm2(p * 0.07 + vec2(t * 0.02, -t * 0.015)));
    col += uBio * (bedVis * 0.03 + algae * bedVis * 0.22) * uNight;
  }

  // Schatten des Schiffs auf dem Wasser
  vec2 sd = p + L.xz / max(L.y, 0.3) * 1.4 - uShip.xy;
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
  // Sicherheitsnetz: ungültige Werte nie in den Bildpuffer schreiben (Bloom würde sie verschmieren)
  if (any(isnan(col)) || any(isinf(col))) col = uDeep * 0.2;
  gl_FragColor = vec4(clamp(col, 0.0, 60.0), 1.0);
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
