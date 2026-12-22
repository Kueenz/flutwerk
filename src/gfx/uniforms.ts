// Gemeinsame Shader-Uniforms: Licht, Wetter, Tageszeit – von allen eigenen Shadern geteilt.
import * as THREE from 'three';
import { WORLD } from '../config';

/** Lichter, die gleichzeitig wirken (siehe lights.ts) */
export const MAX_LIGHTS = 14;
/** Glimmer, die das Wasser erhellen */
export const MAX_GLIM = 14;

/** Zufallswerte 256×256 für vnoise() – siehe waves.ts */
function noiseTexture() {
  const d = new Uint8Array(256 * 256);
  let s = 90210;
  for (let i = 0; i < d.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) | 0; d[i] = (s >>> 16) & 255; }
  const t = new THREE.DataTexture(d, 256, 256, THREE.RedFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export const U = {
  uNoise: { value: noiseTexture() },
  uTime: { value: 0 },
  uHM: { value: null as THREE.Texture | null },
  uWorldSize: { value: WORLD },
  uSunDir: { value: new THREE.Vector3(0.3, 0.8, 0.5).normalize() },
  uSunColor: { value: new THREE.Color(1, 1, 1) }, // Farbe × Intensität (linear)
  uAmbient: { value: new THREE.Color(0.5, 0.6, 0.7) },
  uSkyColor: { value: new THREE.Color('#4aa0ee') },
  uHorizonColor: { value: new THREE.Color('#d6efff') },
  uDeep: { value: new THREE.Color('#0a4b80') },
  uMid: { value: new THREE.Color('#139ab8') },
  uShallow: { value: new THREE.Color('#62e8d6') },
  uSand: { value: new THREE.Color('#ecd7a4') },
  uBio: { value: new THREE.Color('#2ff5d8') },
  uFogColor: { value: new THREE.Color('#b6dcf2') },
  uFogDensity: { value: 0.003 },
  uNight: { value: 0 },
  uQuality: { value: 1 }, // 1 = hoch, 0 = mittel (spart teure Details)
  uCloudTime: { value: 0 },
  uCloudStrength: { value: 0.35 },
  uShip: { value: new THREE.Vector4(0, 0, 0, 0) }, // x, z, Kurs, Fahrt 0..1
  uWaveAmp: { value: 1 }, // Wellenhöhe (Sturm)
  uStorm: { value: 0 }, // 0 = ruhig, 1 = Sturm
  uShipDim: { value: new THREE.Vector2(2.3, 6.3) }, // halbe Breite, halbe Länge des Spielerschiffs
  uSplash: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0)) }, // x, z, Startzeit, Stärke
  uGlim: { value: Array.from({ length: MAX_GLIM }, () => new THREE.Vector4(0, 0, 0, 0)) }, // x, z, Art, Stärke
  uGlimN: { value: 0 },
  uLgtPos: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, 0, 0, 1)) }, // x, y, z, Radius
  uLgtCol: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, 0, 0, 0)) }, // Farbe × Stärke
  uLgtN: { value: 0 },
  /** Kachel aus tiles.ts: Wellennormale (rg), Schaumspitze (b), Lichtmuster (a) */
  uTile: { value: null as THREE.Texture | null },
  /** Schattenkarte der Sonne, damit auch das Wasser echte Schatten bekommt */
  uShadowMap: { value: null as THREE.Texture | null },
  uShadowMat: { value: new THREE.Matrix4() },
  uShadowOn: { value: 0 },
  uShadowTexel: { value: 1 / 2048 },
  /** Meeresgrund: Art (seabed.ts), zwei Farben, Sichtbarkeit */
  uBedKind: { value: 0 },
  uBedA: { value: new THREE.Color('#5a7c88') },
  uBedB: { value: new THREE.Color('#ffb060') },
  uBedVis: { value: 0.5 },
  /** Aufleuchten bei Blitz (0..1) */
  uFlash: { value: 0 },
  uLighthouse: { value: new THREE.Vector4(0, 0, 0, 0) }, // x, z, Winkel, Intensität
};
