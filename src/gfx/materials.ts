// Erweiterung der Standard-Materialien: Wolkenschatten überall, Wind in Bäumen.
import * as THREE from 'three';
import { U } from './uniforms';
import { NOISE_GLSL, CLOUD_GLSL } from './waves';

export function addWorldFX<T extends THREE.Material>(mat: T, opts: { sway?: number } = {}): T {
  const sway = opts.sway ?? 0;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCloudTime = U.uCloudTime;
    shader.uniforms.uCloudStrength = U.uCloudStrength;
    shader.uniforms.uTime = U.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vWorldFx;
uniform float uTime;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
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
${NOISE_GLSL}
${CLOUD_GLSL}`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
  float fxCloud = cloudShadow(vWorldFx.xz);
  reflectedLight.directDiffuse *= fxCloud;
  reflectedLight.directSpecular *= fxCloud;`,
      );
  };
  mat.customProgramCacheKey = () => `worldfx-${sway}`;
  return mat;
}

export function flatMat(opts: THREE.MeshStandardMaterialParameters = {}, sway = 0) {
  return addWorldFX(
    new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.88, metalness: 0, ...opts }),
    { sway },
  );
}
