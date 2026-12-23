// Das Wasser – Herzstück der Grafik.
// Gerstner-Wellen, Farbe nach Tiefe, versunkene Welt am Grund, gespiegelter Wolkenhimmel, echte Schatten,
// Licht von Laternen, Schüssen und Blitzen, Brandung, Regenringe und nachts Leuchtplankton.
import * as THREE from 'three';
import { U, MAX_GLIM, MAX_LIGHTS } from './uniforms';
import { WAVES_GLSL, NOISE_GLSL, CLOUD_GLSL } from './waves';
import { TILE_GLSL } from './tiles';
import { LIGHTS_GLSL } from './lights';
import { SEABED_GLSL } from './seabed';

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
#include <packing>
${WAVES_GLSL}
${NOISE_GLSL}
${CLOUD_GLSL}
${TILE_GLSL}
${LIGHTS_GLSL}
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
uniform float uStorm;
uniform float uFlash;
uniform vec4 uShip;
uniform vec2 uShipDim;
uniform vec4 uGlim[${MAX_GLIM}];
uniform int uGlimN;
uniform vec4 uSplash[8];
uniform vec4 uLighthouse;
uniform sampler2D uShadowMap;
uniform mat4 uShadowMat;
uniform float uShadowOn;
uniform float uShadowTexel;
varying vec3 vWorld;
varying float vWaveH;
varying float vDamp;
#define PI 3.14159265
${SEABED_GLSL}

float shTap(vec2 uv, float z){ return step(z, unpackRGBAToDepth(texture2D(uShadowMap, uv))); }
// Schatten der Schiffe, Türme und Bäume; die Wellen verzerren ihn leicht
float sunShadow(vec3 P, vec3 N){
  if (uShadowOn < 0.5) return 1.0;
  vec4 s = uShadowMat * vec4(P + vec3(N.x, 0.0, N.z) * 0.9, 1.0);
  s.xyz /= s.w;
  if (s.x < 0.01 || s.y < 0.01 || s.x > 0.99 || s.y > 0.99 || s.z > 1.0) return 1.0;
  float z = s.z - 0.0012, e = uShadowTexel * 1.6, a = 0.0;
  a += shTap(s.xy, z) * 2.0;
  if (uQuality < 0.5) { a += shTap(s.xy + vec2(e, e * 0.6), z) + shTap(s.xy - vec2(e, e * 0.6), z); return mix(a * 0.25, 1.0, smoothstep(0.86, 0.98, max(abs(s.x - 0.5), abs(s.y - 0.5)) * 2.0)); }
  a += shTap(s.xy + vec2(e, e * 0.4), z) + shTap(s.xy + vec2(-e * 0.4, e), z) + shTap(s.xy + vec2(-e, -e * 0.4), z) + shTap(s.xy + vec2(e * 0.4, -e), z);
  a += shTap(s.xy + vec2(e * 2.0, 0.0), z) + shTap(s.xy + vec2(-e * 2.0, 0.0), z) + shTap(s.xy + vec2(0.0, e * 2.0), z) + shTap(s.xy + vec2(0.0, -e * 2.0), z);
  a /= 10.0;
  // zum Rand der Schattenkarte hin auslaufen lassen
  vec2 b = abs(s.xy - 0.5) * 2.0;
  return mix(a, 1.0, smoothstep(0.86, 0.98, max(b.x, b.y)));
}

vec3 skyAt(vec3 R, vec2 p, float t){
  float up = clamp(R.y, 0.0, 1.0);
  vec3 sky = mix(uHorizonColor, uSkyColor, pow(up, 0.55));
  if (uQuality < 0.5) return sky;
  // Wolken, die sich im Wasser spiegeln
  vec2 q = R.xz / (up + 0.35) * 1.5 + p * 0.0062 + vec2(t * 0.011, t * 0.006);
  float c = vnoise(q * 0.9) * 0.7 + vnoise(q * 2.1 + 5.0) * 0.3;
  float cl = smoothstep(0.42, 0.85, c + uStorm * 0.12);
  vec3 cc = mix(mix(uSkyColor, uHorizonColor, 0.6) * 1.25 + uSunColor * 0.05, uHorizonColor * 0.55, uStorm);
  sky = mix(sky, cc, cl * mix(0.7, 0.35, uNight));
  if (uNight > 0.01 && uBedKind > 3.5 && uBedKind < 4.5) {
    // Polarlicht über dem Eismeer
    float a = vnoise(vec2(q.x * 1.3 + t * 0.05, q.y * 0.35)), b = vnoise(vec2(q.x * 5.0 - t * 0.12, q.y * 0.6));
    sky += (vec3(0.05, 0.95, 0.45) * smoothstep(0.5, 0.85, a) + vec3(0.4, 0.15, 0.9) * smoothstep(0.62, 0.95, a)) * (0.55 + b) * uNight * 1.1;
  }
  return sky;
}

void main(){
  vec2 p = vWorld.xz;
  float t = uTime;
  vec4 hm = hmSample(p);
  float depth = max(-hm.r, 0.0);
  float damp = vDamp;
  vec3 V = normalize(cameraPosition - vWorld);
  float dist = length(cameraPosition - vWorld);

  // Oberfläche: grosse Wellen + drei gegenläufige Lagen derselben Kachel, gedreht und verschieden gross
  vec3 N = waveNormal(p, t, damp);
  vec2 r1 = texture2D(uTile, p * 0.0215 + vec2(t * 0.0115, t * 0.0065)).rg;
  vec2 r2 = texture2D(uTile, mat2(0.80, 0.60, -0.60, 0.80) * p * 0.058 + vec2(-t * 0.014, t * 0.019)).rg;
  vec2 r3 = uQuality < 0.5 ? r2.yx : texture2D(uTile, mat2(0.28, -0.96, 0.96, 0.28) * p * 0.171 + vec2(t * 0.03, t * 0.021)).rg;
  float gust = 0.55 + 0.75 * vnoise(p * 0.021 + vec2(t * 0.03, t * 0.02));
  vec2 rip = (r1 * 0.072 + r2 * 0.066 + r3 * 0.04) * gust * (0.5 + 0.5 * damp) * (1.0 + uStorm * 0.7);
  N.xz -= rip;
  // Regen: Ringe auf dem Wasser
  if (uStorm > 0.05) {
    for (int k = 0; k < 2; k++) {
      if (k == 1 && uQuality < 0.5) break;
      vec2 rp = p * (k == 0 ? 0.62 : 0.94) + float(k) * 5.3, rc = floor(rp), rf = fract(rp) - 0.5;
      vec2 h = hash22(rc + 11.0); float ph = fract(t * (0.9 + h.x * 0.5) + h.y);
      h = hash22(rc + floor(t * (0.9 + h.x * 0.5) + h.y) * 3.1); rf -= (h - 0.5) * 0.5;
      float r = length(rf), ring = sin((r - ph * 0.42) * 46.0) * exp(-abs(r - ph * 0.42) * 26.0) * (1.0 - ph);
      N.xz += rf / max(r, 0.02) * ring * 0.42 * uStorm;
    }
  }
  N = normalize(N);

  vec3 L = normalize(uSunDir);
  float cloud = cloudShadow(p);
  float shade = sunShadow(vWorld, N);
  float sunVis = cloud * shade;

  // Wasserfarbe nach Tiefe, dazu sanfte grossflächige Strömungen
  vec3 body = mix(uShallow, uMid, smoothstep(0.2, 4.5, depth));
  body = mix(body, uDeep, smoothstep(4.0, 13.0, depth));
  float drift = vnoise(p * 0.012 + vec2(t * 0.008, 0.0)) * 0.65 + vnoise(p * 0.043 - t * 0.012) * 0.35;
  body = mix(body, uMid, smoothstep(0.42, 0.85, drift) * 0.2 * smoothstep(5.0, 10.0, depth));
  vec3 lum = vec3(0.299, 0.587, 0.114);
  float sunLum = dot(uSunColor, lum) / PI;
  float cau = causticTex(p + N.xz * 3.0, t);

  // Versunkene Welt unter der Tiefsee
  vec3 bedGlow = vec3(0.0);
  float deepK = smoothstep(5.0, 11.0, depth);
  if (deepK > 0.01) {
    vec3 bc, bg;
    float bv = seabed(p, V, N, t, uNight, bc, bg) * deepK;
    float vis = clamp(bv * uBedVis, 0.0, 1.0);
    bc *= mix(vec3(1.0), uShallow * 1.5 + 0.15, 0.5) * (1.0 + cau * 0.55 * (1.0 - uNight) * cloud);
    body = mix(body, bc, vis);
    bedGlow = bg * deepK * uBedVis;
  }

  // Meeresboden im Flachwasser: Sandrippel, Seegras, Steine, Lichtmuster, Fische
  float bedVis = exp(-depth * 0.62);
  if (bedVis > 0.02) {
    float ripS = sin(dot(p, vec2(0.83, 0.55)) * 2.4 + vnoise(p * 0.28) * 6.0) * 0.5 + 0.5;
    float grass = smoothstep(0.6, 0.74, fbm2(p * 0.055 + 11.0)) * smoothstep(0.7, 2.6, depth);
    float pv = voroF1(p * 0.42 + 2.3);
    float pebble = (1.0 - smoothstep(0.07, 0.19, pv)) * step(0.7, hash12(floor(p * 0.42 + 2.3)));
    vec3 bed = uSand * (0.84 + ripS * 0.14 + (texture2D(uTile, p * 0.09).b - 0.3) * 0.12);
    bed = mix(bed, vec3(0.13, 0.26, 0.1), grass * 0.75);
    bed = mix(bed, uSand * 0.42, pebble * 0.7);
    bed *= 0.78 + cau * 1.25 * (1.0 - uNight) * sunVis;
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
    body = mix(body, bed * mix(vec3(1.0), uShallow * 1.35, 0.5), bedVis * 0.74);
  }

  float ndl = max(dot(N, L), 0.0);
  vec3 sunW = mix(vec3(dot(uSunColor, lum)), uSunColor, 0.45);
  vec3 ambW = mix(vec3(dot(uAmbient, lum)), uAmbient, 0.6);
  // Licht- und Schattenseite der Wellen deutlicher trennen: das Meer bekommt Körper
  float slope = clamp(0.5 + dot(N.xz, normalize(L.xz + 1e-4)) * 1.9, 0.0, 1.0);
  vec3 lit = body * (ambW * (0.8 + 0.2 * N.y) + sunW * sunVis * (0.3 + 0.42 * ndl + 0.5 * slope)) / PI;

  // Licht scheint durch die Wellenkämme
  float crestH = vWaveH / (WAMP * uWaveAmp) * 0.5 + 0.5;
  float sss = smoothstep(0.5, 1.0, crestH) * damp * (0.35 + 0.65 * smoothstep(0.45, 0.8, slope));
  lit += uShallow * sss * (sunLum * sunVis * 0.24 + uStorm * 0.09 * (1.0 - uNight * 0.6));
  lit += bedGlow;

  // Himmelsspiegelung (Glanz künstlerisch angehoben, sonst sieht man von oben fast nichts davon)
  // gespiegelt wird an der beruhigten Oberfläche, sonst zerfällt der Himmel in Flecken
  vec3 R = reflect(-V, normalize(vec3(N.x * 0.55, N.y, N.z * 0.55)));
  R.y = abs(R.y);
  float nv = clamp(dot(N, V), 0.0, 1.0);
  float fres = 0.05 + 0.95 * pow(1.0 - nv, 3.8);
  vec3 col = mix(lit, skyAt(R, p, t) * mix(0.95, 0.6, uNight), clamp(fres * (1.0 + uStorm * 0.4), 0.0, 1.0));

  // Sonnenglitzern: breiter Glanz + scharfe Funken, nachts nur Funken
  vec3 H = normalize(L + V);
  float nh = max(dot(N, H), 0.0);
  float gl = nh < 0.9 ? 0.0 : vnoise(p * 5.3 + vec2(t * 1.6, -t * 1.1)) * vnoise(p * 4.1 - vec2(t * 0.9, t * 1.3));
  float sparkle = smoothstep(0.42, 0.62, gl) * pow(nh, 170.0) * 9.0;
  float broad = min(pow(nh, 700.0) * 10.0 + pow(nh, 90.0) * 0.32, 6.0);
  float spec = broad * (1.0 - 0.85 * smoothstep(0.25, 0.75, uNight)) + sparkle * mix(1.0, 0.5, uNight);
  col += uSunColor / PI * spec * sunVis * smoothstep(-0.02, 0.18, L.y);

  // Laternen, Mündungsfeuer, Explosionen: Schein im Wasser und lange Lichtbahnen auf den Wellen
  vec3 lgtFoam = vec3(0.0), lgtSum = vec3(0.0);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uLgtN) break;
    vec3 ld = uLgtPos[i].xyz - vWorld;
    float d2 = dot(ld, ld), r = uLgtPos[i].w;
    if (d2 > r * r) continue;
    float at = lgtAtt(d2, r);
    vec3 ln = ld / sqrt(d2);
    vec3 lc = uLgtCol[i].rgb * at;
    float s = pow(max(dot(N, normalize(ln + V)), 0.0), 190.0) * 2.6;
    lgtSum += lc * ((body * 1.5 + uShallow * 0.1) * (0.25 + 0.75 * max(dot(N, ln), 0.0)) + s);
    lgtFoam += lc;
  }
  col += lgtSum / (1.0 + max(lgtSum.r, max(lgtSum.g, lgtSum.b)) * 0.3);
  lgtFoam /= 1.0 + max(lgtFoam.r, max(lgtFoam.g, lgtFoam.b)) * 0.4;

  // --- Schaum ---
  float fnA = vnoise(p * 0.32 + vec2(t * 0.05, t * 0.03));
  // Brandung: Kontaktlinie + Wellen, die ans Ufer laufen
  float shoreAmt = 1.0 - smoothstep(0.0, 0.55 + fnA * 0.4, depth);
  float swash = sin(depth * 3.1 - t * 1.25 + fnA * 3.5);
  shoreAmt = max(shoreAmt, smoothstep(0.35, 0.98, swash) * (1.0 - smoothstep(0.1, 2.6, depth)) * 0.72);
  // Hindernisse: Ring + nach aussen laufende Wellen
  float ob = hm.g;
  // innen nur lockere Gischt: ein voller weisser Teller verdeckt Wracks und Kristalle
  float obAmt = smoothstep(0.5, 0.86, ob) * mix(0.72, 0.16, smoothstep(0.86, 0.98, ob)) + smoothstep(0.45, 0.95, sin(ob * 9.0 - t * 1.7)) * smoothstep(0.1, 0.55, ob) * 0.42;
  // Schaumkronen auf hoher See: folgen den Kämmen und ziehen Fahnen hinter sich her
  float patchN = vnoise(p * 0.03 + vec2(t * 0.02, t * 0.012));
  float ch = crestH + (r1.x + r2.y) * 0.035;
  float capAmt = smoothstep(0.78 - uStorm * 0.12, 1.02, ch) * smoothstep(0.52 - uStorm * 0.25, 0.85, patchN) * damp * (0.62 + uStorm * 0.3);
  // feine Windstreifen
  vec2 wd = vec2(0.857, 0.514);
  vec2 wp = vec2(dot(p, wd), dot(p, vec2(-wd.y, wd.x)));
  float streak = uQuality < 0.5 ? 0.0 : vnoise(vec2(wp.x * 0.035 - t * 0.1, wp.y * 0.5)) * vnoise(vec2(wp.x * 0.08 + 3.0, wp.y * 0.27 - t * 0.04));
  float streakAmt = smoothstep(0.46, 0.78, streak) * (0.26 + uStorm * 0.3) * damp * smoothstep(3.0, 8.0, depth);
  // Bugwelle und Schaum am Rumpf
  float cs = cos(uShip.z), sn = sin(uShip.z);
  vec2 hd = p - uShip.xy;
  float lzH = dot(hd, vec2(sn, cs)), lxH = dot(hd, vec2(cs, -sn));
  float spd = uShip.w;
  float hullD = length(vec2(lxH / uShipDim.x, (lzH - 0.2) / uShipDim.y)) - 1.0;
  float hullAmt = (1.0 - smoothstep(0.0, 0.2 + spd * 0.34, hullD)) * smoothstep(-0.14, 0.02, hullD) * (0.5 + 0.5 * spd);
  float bowD = abs(lxH) - (uShipDim.x + (uShipDim.y - 0.1 - lzH) * 0.32);
  float bowW = 0.35 + (uShipDim.y - lzH) * 0.05;
  float bowLine = exp(-bowD * bowD / max(bowW * bowW, 0.05)) * smoothstep(-uShipDim.y * 1.5, 2.0, lzH) * (1.0 - smoothstep(uShipDim.y - 0.5, uShipDim.y + 0.5, lzH));
  hullAmt = max(hullAmt, bowLine * spd * 0.9);
  // Lichtringe um Glimmer
  vec3 glimLight = vec3(0.0);
  float glimRing = 0.0;
  for (int i = 0; i < ${MAX_GLIM}; i++) {
    if (i >= uGlimN) break;
    vec4 g = uGlim[i];
    vec2 d = p - g.xy;
    float dd = dot(d, d);
    if (dd > 150.0) continue;
    float r = sqrt(dd);
    vec3 gc = g.z > 0.5 ? vec3(0.2, 0.75, 1.0) : vec3(1.0, 0.62, 0.2);
    glimLight += gc * (exp(-dd / 3.0) * 0.55 + exp(-dd / 26.0) * 0.3) * g.w;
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
    float ringD = r - age * 5.5;
    splashAmt += exp(-ringD * ringD * 1.8) * (1.0 - age / 2.5) * sp.w * 0.7;
    splashAmt += (1.0 - smoothstep(0.0, 1.0 + age * 1.4, r)) * (1.0 - smoothstep(0.0, 1.5, age)) * sp.w * 0.8;
  }
  float amt = clamp(max(max(shoreAmt, obAmt), max(capAmt, streakAmt)) + hullAmt + glimRing * 0.3 + splashAmt * 0.65, 0.0, 1.0);
  vec3 foamDay = (uAmbient * (0.95 + uStorm * 0.7) + uSunColor * sunVis * (0.45 + 0.55 * ndl)) / PI * (0.86 + 0.16 * (r2.x - r3.y));
  vec3 foamCol = mix(foamDay, foamDay * 0.55 + uBio * 0.6, uNight) + lgtFoam * 0.45;
  if (amt > 0.01) {
    float lace = foamTex(p + N.xz * 1.5, t);
    float foam = foamCover(amt, lace);
    // aufgeschäumtes Wasser ist heller und türkiser
    float aer = max(max(shoreAmt, obAmt), max(hullAmt, splashAmt * 0.6));
    col += uShallow * aer * 0.1 * (sunLum * shade + uNight * 0.35);
    col = mix(col, foamCol, foam * (0.42 + 0.5 * amt));
  }
  col += glimLight * (0.3 + uNight * 0.7) * (1.0 + 0.1 * (r2.x + r3.y));

  // Nachts: Leuchtplankton und Leuchtalgen in den Lagunen
  if (uNight > 0.01) {
    vec2 g = floor(p * 1.4);
    float h = hash12(g);
    float tw = sin(t * (1.2 + h * 3.0) + h * 40.0) * 0.5 + 0.5;
    vec2 fp = fract(p * 1.4) - 0.5;
    float dotm = smoothstep(0.2, 0.0, length(fp)) * step(0.991 - bedVis * 0.05, h);
    col += uBio * dotm * tw * 1.6 * uNight;
    float algae = uQuality < 0.5 || bedVis < 0.02 ? 0.0 : smoothstep(0.5, 0.82, fbm2(p * 0.07 + vec2(t * 0.02, -t * 0.015)));
    col += uBio * (bedVis * 0.03 + algae * bedVis * 0.24 + smoothstep(0.75, 1.0, crestH) * r2.x * 0.012) * uNight;
  }

  // Blitz: das ganze Meer glänzt kurz auf
  col += vec3(0.62, 0.74, 1.0) * uFlash * (0.1 + 0.9 * pow(1.0 - nv, 2.0) + 0.42 * smoothstep(0.5, 0.85, slope)) ;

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

  float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  col = mix(col, uFogColor, fogF);
  // Sicherheitsnetz: ungültige Werte nie in den Bildpuffer schreiben (Bloom würde sie verschmieren)
  if (any(isnan(col)) || any(isinf(col))) col = uDeep * 0.2;
  gl_FragColor = vec4(clamp(col, 0.0, 40.0), 1.0);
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
  mesh.renderOrder = 5; // nach Inseln und Schiffen: verdecktes Wasser wird gar nicht erst gerechnet
  return mesh;
}
