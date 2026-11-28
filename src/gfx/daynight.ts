// Tag-Nacht-Zyklus: Schlüsselbilder für Licht, Wasser, Nebel und Stimmung.
import * as THREE from 'three';
import { U } from './uniforms';
import { smoothstep } from '../config';

interface Key {
  h: number;
  sun: string; sunI: number;
  sky: string; ground: string; hemiI: number;
  fog: string; fogD: number; exp: number;
  deep: string; mid: string; shallow: string;
  zenith: string; horizon: string;
  bloom: number; night: number; tint: string; clouds: number;
}

const KEYS: Key[] = [
  { h: 0, sun: '#9fb4ff', sunI: 1.5, sky: '#3a5590', ground: '#121a30', hemiI: 1.8, fog: '#0f2240', fogD: 0.0040, exp: 1.25,
    deep: '#06264a', mid: '#0d4366', shallow: '#17707a', zenith: '#132350', horizon: '#2a4070', bloom: 0.6, night: 1, tint: '#d4ddff', clouds: 0.1 },
  { h: 4.6, sun: '#a8a8ff', sunI: 1.4, sky: '#454a88', ground: '#1a1530', hemiI: 1.8, fog: '#22234f', fogD: 0.0040, exp: 1.3,
    deep: '#0a2448', mid: '#123e60', shallow: '#1b6a74', zenith: '#1c2655', horizon: '#45387a', bloom: 0.6, night: 1, tint: '#d8d8ff', clouds: 0.1 },
  { h: 6.0, sun: '#ff8a5c', sunI: 1.8, sky: '#8a7fb0', ground: '#3a2a2a', hemiI: 1.4, fog: '#d9a08a', fogD: 0.0038, exp: 1.05,
    deep: '#0f3d66', mid: '#1f7a96', shallow: '#56c6c0', zenith: '#4a6aa8', horizon: '#ffb08a', bloom: 0.6, night: 0.3, tint: '#ffe0d0', clouds: 0.2 },
  { h: 8.0, sun: '#ffdcae', sunI: 2.8, sky: '#a9d2f0', ground: '#6b5a40', hemiI: 1.5, fog: '#bfdcef', fogD: 0.0032, exp: 1.0,
    deep: '#0b4a7a', mid: '#1a8fb0', shallow: '#5fe0d2', zenith: '#5ea8e8', horizon: '#cfe6f5', bloom: 0.4, night: 0, tint: '#fff6ea', clouds: 0.32 },
  { h: 12.5, sun: '#fff4e0', sunI: 3.3, sky: '#b8e0ff', ground: '#7a6a4a', hemiI: 1.6, fog: '#b6dcf2', fogD: 0.0028, exp: 1.0,
    deep: '#0a4b80', mid: '#139ab8', shallow: '#62e8d6', zenith: '#4aa0ee', horizon: '#d6efff', bloom: 0.35, night: 0, tint: '#ffffff', clouds: 0.36 },
  { h: 16.0, sun: '#ffe2b0', sunI: 3.0, sky: '#b0d8f6', ground: '#7a6040', hemiI: 1.55, fog: '#bfd9ea', fogD: 0.003, exp: 1.0,
    deep: '#0b4a7a', mid: '#1890ad', shallow: '#62dfcc', zenith: '#5aa2e6', horizon: '#e0ecf2', bloom: 0.38, night: 0, tint: '#fff8ec', clouds: 0.34 },
  { h: 18.3, sun: '#ffc286', sunI: 2.7, sky: '#d9c6c0', ground: '#6a5040', hemiI: 1.45, fog: '#efc6a6', fogD: 0.0032, exp: 1.0,
    deep: '#124a78', mid: '#1f86a0', shallow: '#6fd0c0', zenith: '#6a8ac0', horizon: '#ffc08a', bloom: 0.5, night: 0, tint: '#fff1e4', clouds: 0.28 },
  { h: 19.4, sun: '#ff9a62', sunI: 1.7, sky: '#a890b8', ground: '#40304a', hemiI: 1.35, fog: '#b98aa6', fogD: 0.0036, exp: 1.08,
    deep: '#174275', mid: '#25688c', shallow: '#4aa0a2', zenith: '#4a4f8a', horizon: '#ff9a70', bloom: 0.6, night: 0.38, tint: '#ffe8e2', clouds: 0.15 },
  { h: 20.6, sun: '#8a9cff', sunI: 1.4, sky: '#36487e', ground: '#16142a', hemiI: 1.8, fog: '#182448', fogD: 0.0040, exp: 1.3,
    deep: '#082a4c', mid: '#10466a', shallow: '#18707a', zenith: '#16204a', horizon: '#33386e', bloom: 0.6, night: 0.92, tint: '#d4d9ff', clouds: 0.1 },
];

const c1 = new THREE.Color(), c2 = new THREE.Color();
function mixHex(a: string, b: string, t: number, out: THREE.Color) {
  c1.set(a); c2.set(b);
  return out.copy(c1).lerp(c2, t);
}

const tmpC = new THREE.Color();
export interface Mood { exposure: number; bloom: number; tint: THREE.Color; night: number; lamps: number }

export class DayNight {
  hour = 18.6;
  speed = 1 / 30; // Spielstunden pro Sekunde (1 Tag = 12 Minuten)
  running = true;
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  /** Sturmstärke 0..1 und Blitzhelligkeit (von aussen gesetzt) */
  storm = 0;
  flash = 0;
  readonly mood: Mood = { exposure: 1, bloom: 0.4, tint: new THREE.Color(1, 1, 1), night: 0, lamps: 0 };

  constructor(private scene: THREE.Scene) {
    this.sun = new THREE.DirectionalLight('#ffffff', 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.04;
    const cam = this.sun.shadow.camera;
    cam.left = -95; cam.right = 95; cam.top = 95; cam.bottom = -95; cam.near = 1; cam.far = 400;
    this.hemi = new THREE.HemisphereLight('#bfe3ff', '#7a6a4a', 1.5);
    scene.add(this.sun, this.sun.target, this.hemi);
    scene.fog = new THREE.FogExp2('#b6dcf2', 0.003);
  }

  update(dt: number, focus: THREE.Vector3) {
    if (this.running) this.hour = (this.hour + dt * this.speed) % 24;
    const h = this.hour;
    let i = 0;
    while (i < KEYS.length - 1 && KEYS[i + 1].h <= h) i++;
    const a = KEYS[i], b = KEYS[(i + 1) % KEYS.length];
    const span = ((b.h - a.h + 24) % 24) || 24;
    const t = smoothstep(0, 1, ((h - a.h + 24) % 24) / span);
    const L = (x: number, y: number) => x + (y - x) * t;

    // Sonne: Ost → Süd → West; nachts der Mond von Südwesten
    const dayF = smoothstep(5.2, 6.4, h) * (1 - smoothstep(19.2, 20.4, h));
    const az = (Math.PI * (h - 6)) / 12;
    const el = Math.max(0.14, Math.sin(Math.max(0, Math.min(1, (h - 6) / 12)) * Math.PI) * 1.15);
    const sunDir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el) * 0.75 + 0.35).normalize();
    const moonDir = new THREE.Vector3(-0.45, 0.78, 0.45).normalize();
    const dir = moonDir.clone().lerp(sunDir, dayF).normalize();
    U.uSunDir.value.copy(dir);

    mixHex(a.sun, b.sun, t, this.sun.color);
    this.sun.intensity = L(a.sunI, b.sunI);
    this.sun.position.copy(focus).addScaledVector(dir, 150);
    this.sun.target.position.copy(focus);
    U.uSunColor.value.copy(this.sun.color).multiplyScalar(this.sun.intensity);

    mixHex(a.sky, b.sky, t, this.hemi.color);
    mixHex(a.ground, b.ground, t, this.hemi.groundColor);
    this.hemi.intensity = L(a.hemiI, b.hemiI);
    U.uAmbient.value.copy(this.hemi.color).multiplyScalar(this.hemi.intensity);

    const fog = this.scene.fog as THREE.FogExp2;
    mixHex(a.fog, b.fog, t, fog.color);
    fog.density = L(a.fogD, b.fogD);
    U.uFogColor.value.copy(fog.color);
    U.uFogDensity.value = fog.density;
    (this.scene.background as THREE.Color | null)?.copy?.(fog.color);

    mixHex(a.deep, b.deep, t, U.uDeep.value);
    mixHex(a.mid, b.mid, t, U.uMid.value);
    mixHex(a.shallow, b.shallow, t, U.uShallow.value);
    mixHex(a.zenith, b.zenith, t, U.uSkyColor.value);
    mixHex(a.horizon, b.horizon, t, U.uHorizonColor.value);
    U.uNight.value = L(a.night, b.night);
    U.uCloudStrength.value = L(a.clouds, b.clouds);

    this.mood.exposure = L(a.exp, b.exp);
    this.mood.bloom = L(a.bloom, b.bloom);
    mixHex(a.tint, b.tint, t, this.mood.tint);
    this.mood.night = U.uNight.value;
    this.mood.lamps = smoothstep(0.15, 0.6, U.uNight.value);

    // Sturm: grauer Himmel, dichter Dunst, dunkles Wasser, starke Wolkenschatten
    const s = this.storm;
    if (s > 0.001) {
      const grey = (c: THREE.Color, hex: string, k: number) => c.lerp(tmpC.set(hex), k);
      this.sun.intensity *= 1 - 0.72 * s;
      grey(this.sun.color, '#c8d4e0', 0.6 * s);
      U.uSunColor.value.copy(this.sun.color).multiplyScalar(this.sun.intensity);
      grey(this.hemi.color, '#7a8a9a', 0.6 * s);
      this.hemi.intensity *= 1 - 0.25 * s;
      U.uAmbient.value.copy(this.hemi.color).multiplyScalar(this.hemi.intensity);
      grey(fog.color, this.mood.night > 0.5 ? '#1a2430' : '#5a6876', 0.75 * s);
      fog.density += 0.0035 * s;
      U.uFogColor.value.copy(fog.color);
      U.uFogDensity.value = fog.density;
      (this.scene.background as THREE.Color | null)?.copy?.(fog.color);
      grey(U.uDeep.value, '#0a2633', 0.6 * s);
      grey(U.uMid.value, '#1a4652', 0.6 * s);
      grey(U.uShallow.value, '#3a7470', 0.5 * s);
      grey(U.uSkyColor.value, '#3a4652', 0.7 * s);
      grey(U.uHorizonColor.value, '#6a7884', 0.7 * s);
      U.uCloudStrength.value = U.uCloudStrength.value + (0.8 - U.uCloudStrength.value) * s;
      grey(this.mood.tint, '#dfe8f0', 0.6 * s);
      this.mood.exposure *= 1 - 0.08 * s;
      this.mood.lamps = Math.max(this.mood.lamps, 0.55 * s);
      // Blitz: kurz alles hell
      if (this.flash > 0) {
        this.hemi.intensity += this.flash * 3;
        U.uAmbient.value.copy(this.hemi.color).multiplyScalar(this.hemi.intensity);
        this.mood.exposure += this.flash * 0.6;
      }
    }
    U.uStorm.value = s;
  }
}
