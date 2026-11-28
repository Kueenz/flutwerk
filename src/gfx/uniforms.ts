// Gemeinsame Shader-Uniforms: Licht, Wetter, Tageszeit – von allen eigenen Shadern geteilt.
import * as THREE from 'three';
import { WORLD } from '../config';

export const U = {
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
  uGlim: { value: Array.from({ length: 48 }, () => new THREE.Vector4(0, 0, 0, 0)) }, // x, z, Art, Stärke
  uLantern: { value: new THREE.Vector4(0, 0, 0, 0) }, // x, z, Intensität
  uLighthouse: { value: new THREE.Vector4(0, 0, 0, 0) }, // x, z, Winkel, Intensität
};
