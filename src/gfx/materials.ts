// Erweiterung der Standard-Materialien: Wolkenschatten, Wind in Bäumen, gemeinsamer Lichttopf,
// Kantenlicht vom Himmel, tanzende Lichtreflexe vom Wasser und nasse Bordwände.
import * as THREE from 'three';
import { U, MAX_LIGHTS } from './uniforms';
import { NOISE_GLSL, CLOUD_GLSL } from './waves';
import { LIGHTS_GLSL } from './lights';

export function addWorldFX<T extends THREE.Material>(mat: T, opts: { sway?: number; jelly?: boolean } = {}): T {
  const sway = opts.sway ?? 0;
  /** gallertig: Rand leuchtet, Mitte bleibt durchsichtig */
  const jelly = !!opts.jelly;
  mat.onBeforeCompile = (shader) => {
    for (const k of ['uNoise', 'uCloudTime', 'uCloudStrength', 'uTime', 'uLgtPos', 'uLgtCol', 'uLgtN', 'uTile', 'uShallow', 'uHorizonColor', 'uAmbient', 'uSunColor', 'uNight', 'uFlash', 'uQuality'] as const) shader.uniforms[k] = U[k];
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vWorldFx;
${jelly ? 'varying vec3 vNormalJ; varying vec3 vPosJ;' : ''}
uniform float uTime;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
${jelly ? 'vNormalJ = normalMatrix * normal; vPosJ = position;' : ''}
${sway > 0 ? `
  #ifdef USE_INSTANCING
    float swayPhase = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17;
  #else
    float swayPhase = 0.0;
  #endif
  float swayH = max(position.y - 1.0, 0.0);
  transformed.x += sin(uTime * 1.4 + swayPhase) * ${sway.toFixed(3)} * swayH * 0.05;
  transformed.z += cos(uTime * 1.05 + swayPhase * 1.3) * ${sway.toFixed(3)} * swayH * 0.035;
` : ''}`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
  vec4 fxWorld = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    fxWorld = instanceMatrix * fxWorld;
  #endif
  vWorldFx = (modelMatrix * fxWorld).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vWorldFx;
${jelly ? 'varying vec3 vNormalJ; varying vec3 vPosJ;' : ''}
uniform float uTime;
uniform sampler2D uTile;
uniform vec3 uShallow; uniform vec3 uHorizonColor; uniform vec3 uAmbient; uniform vec3 uSunColor;
uniform float uNight; uniform float uFlash; uniform float uQuality;
${NOISE_GLSL}
${CLOUD_GLSL}
${LIGHTS_GLSL}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  // feine Unregelmässigkeit: wirkt wie Material statt wie Farbeimer
  float fxGrain = uQuality < 0.5 ? 0.5 : vnoise(vWorldFx.xz * 1.7 + vWorldFx.y * 2.3) * 0.6 + vnoise(vWorldFx.zx * 5.3 + vWorldFx.y * 6.1) * 0.4;
  diffuseColor.rgb *= 0.9 + 0.2 * fxGrain;
  // nass an der Wasserlinie
  float fxWet = 1.0 - smoothstep(0.35, 1.25, vWorldFx.y + (fxGrain - 0.5) * 0.7);
  diffuseColor.rgb *= 1.0 - 0.38 * fxWet;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
${jelly ? `
  float jr = pow(1.0 - clamp(abs(dot(normalize(vNormalJ), normalize(vViewPosition))), 0.0, 1.0), 1.7);
  totalEmissiveRadiance *= 0.22 + 2.1 * jr + 0.35 * smoothstep(0.62, 0.9, sin(atan(vPosJ.z, vPosJ.x) * 8.0) * 0.5 + 0.5);
  diffuseColor.a = clamp(diffuseColor.a * (0.45 + 0.9 * jr), 0.0, 1.0);` : ''}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, 0.28, fxWet * 0.8);`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
  float fxCloud = cloudShadow(vWorldFx.xz);
  reflectedLight.directDiffuse *= fxCloud;
  reflectedLight.directSpecular *= fxCloud;
  vec3 fxN = inverseTransformDirection(normal, viewMatrix);
  vec3 fxAlb = material.diffuseColor;
  vec3 fxL = vec3(0.0);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uLgtN) break;
    vec3 ld = uLgtPos[i].xyz - vWorldFx; float d2 = dot(ld, ld), lr = uLgtPos[i].w;
    if (d2 > lr * lr) continue;
    float nl = clamp(dot(fxN, ld / sqrt(d2 + 0.01)) * 0.7 + 0.3, 0.0, 1.0);
    fxL += uLgtCol[i].rgb * lgtAtt(d2, lr) * nl;
  }
  // viele Lichter auf einmal (Breitseite) sollen nicht ausbrennen
  reflectedLight.directDiffuse += fxAlb * fxL * 1.5 / (1.0 + max(fxL.r, max(fxL.g, fxL.b)) * 0.34);
  // Rückwurf vom Meer: türkiser Schein und Lichtnetze auf den Bordwänden
  float fxLow = exp(-max(vWorldFx.y, 0.0) * 0.32) * clamp(0.75 - fxN.y, 0.0, 1.0);
  float fxCau = uQuality < 0.5 ? 0.12 : min(texture2D(uTile, (vWorldFx.xz + vWorldFx.y * 0.8) * 0.05 + uTime * 0.012).a, texture2D(uTile, (vWorldFx.zx - vWorldFx.y * 0.6) * 0.057 - uTime * 0.01).a);
  reflectedLight.directDiffuse += fxAlb * uShallow * (0.16 * dot(uAmbient, vec3(0.333)) + fxCau * 0.55 * dot(uSunColor, vec3(0.333)) * (1.0 - uNight * 0.7)) * fxLow * fxCloud;
  // Kantenlicht vom Himmel hebt die Silhouette vom Wasser ab
  float fxRim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.6);
  reflectedLight.directDiffuse += (uHorizonColor * 0.34 + fxAlb * 0.25) * fxRim * (0.32 + 0.3 * uNight) * smoothstep(-0.5, 0.4, fxN.y + 0.35);
  // Blitz erhellt alles für einen Augenblick
  reflectedLight.directDiffuse += fxAlb * vec3(0.62, 0.74, 1.0) * uFlash * (0.5 + 0.9 * clamp(fxN.y, 0.0, 1.0));`,
      );
  };
  mat.customProgramCacheKey = () => `worldfx-${sway}-${jelly}`;
  return mat;
}

export function flatMat(opts: THREE.MeshStandardMaterialParameters = {}, sway = 0) {
  return addWorldFX(
    new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.88, metalness: 0, ...opts }),
    { sway },
  );
}

/** Umgebungsbild aus dem Himmelsverlauf: gibt Eisen, Messing und Eis etwas zum Spiegeln */
export function skyEnvironment(renderer: THREE.WebGLRenderer) {
  const g = new THREE.SphereGeometry(50, 24, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `varying vec3 vP;
      void main(){
        vec3 c = mix(vec3(0.95, 0.86, 0.74), vec3(0.30, 0.47, 0.72), smoothstep(0.0, 0.7, vP.y));
        c = mix(c, vec3(0.05, 0.16, 0.2), smoothstep(0.02, -0.2, vP.y));
        c += vec3(1.0, 0.9, 0.7) * 5.0 * smoothstep(0.93, 0.99, dot(vP, normalize(vec3(0.5, 0.6, 0.4))));
        c += vec3(0.7, 0.8, 1.0) * 1.2 * smoothstep(0.2, 0.0, abs(vP.y - 0.35)) * smoothstep(0.6, 0.9, sin(atan(vP.z, vP.x) * 3.0));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(g, m));
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(s, 0.02).texture;
  pm.dispose(); g.dispose(); m.dispose();
  return tex;
}
