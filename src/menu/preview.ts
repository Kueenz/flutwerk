// Live-3D-Vorschau des Schiffs im Logbuch: eigenes kleines Bühnenbild, mit der Maus drehbar.
import * as THREE from 'three';
import { Ship, PLAYER_LOOK } from '../world/ship';
import type { ShipKey } from '../game/progress';
import type { SailLook } from '../world/hull';

export class ShipPreview {
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private failed = false;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(28, 2, 0.5, 400);
  private ship: Ship | null = null;
  private yaw = -0.75;
  private spin = 0.18;
  private drag = false;
  private lastX = 0;
  private raf = 0;
  private t = 0;
  private last = 0;
  private night = 0;
  private water: THREE.Mesh;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private frameDist = 30;
  private frameY = 4;
  private shipH = 8;
  /** Flaches Bild (Handy-Tafel): ganzes Schiff von Kiel bis Mastspitze zeigen */
  private whole = false;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'prev3d';
    this.canvas.title = 'Ziehen zum Drehen';
    this.canvas.addEventListener('pointerdown', (e) => { this.drag = true; this.lastX = e.clientX; this.canvas.setPointerCapture(e.pointerId); });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      this.yaw += (e.clientX - this.lastX) * 0.012;
      this.lastX = e.clientX;
    });
    const up = () => { this.drag = false; };
    this.canvas.addEventListener('pointerup', up);
    this.canvas.addEventListener('pointercancel', up);

    this.hemi = new THREE.HemisphereLight('#ffe4c4', '#1a4a5a', 1.5);
    this.sun = new THREE.DirectionalLight('#ffd6a0', 3.2);
    this.sun.position.set(-20, 30, 25);
    const rim = new THREE.DirectionalLight('#8fd8ff', 1.6);
    rim.position.set(20, 12, -30);
    this.scene.add(this.hemi, this.sun, rim);

    // Wasser: runde Scheibe mit sanften Ringen, die am Rand ausblendet
    this.water = new THREE.Mesh(new THREE.CircleGeometry(60, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: true,
      uniforms: { uTime: { value: 0 }, uNight: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vP;
        void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uNight;
        varying vec2 vP;
        void main(){
          float r = length(vP);
          vec3 deep = mix(vec3(0.03, 0.30, 0.42), vec3(0.01, 0.06, 0.14), uNight);
          vec3 lite = mix(vec3(0.20, 0.72, 0.74), vec3(0.08, 0.45, 0.50), uNight);
          vec3 col = mix(lite, deep, smoothstep(4.0, 34.0, r));
          float ring = sin(r * 1.3 - uTime * 1.6) * 0.5 + 0.5;
          ring = smoothstep(0.82, 1.0, ring) * (1.0 - smoothstep(8.0, 40.0, r)) * 0.35;
          float sheen = smoothstep(0.6, 1.0, sin(vP.x * 0.35 + uTime * 0.7) * sin(vP.y * 0.28 - uTime * 0.5)) * 0.18;
          col += vec3(0.85, 0.98, 1.0) * (ring + sheen) * (1.0 - smoothstep(10.0, 45.0, r));
          float a = 1.0 - smoothstep(26.0, 58.0, r);
          gl_FragColor = vec4(col, a);
          #include <colorspace_fragment>
        }`,
    }));
    this.water.position.y = 0.05;
    this.water.renderOrder = 1;
    this.scene.add(this.water);
  }

  private ensure() {
    if (this.renderer || this.failed) return !this.failed;
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.05;
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.setClearColor(0x000000, 0);
      return true;
    } catch {
      this.failed = true;
      return false;
    }
  }

  /** Vorschau in einen Platzhalter setzen und starten. Gibt false zurück, wenn WebGL fehlt (dann bleibt das SVG sichtbar). */
  show(slot: HTMLElement, key: ShipKey, sail: Omit<SailLook, 'emblem'>, night = 0, whole = false) {
    if (!this.ensure()) return false;
    this.whole = whole;
    if (this.canvas.parentElement !== slot) slot.appendChild(this.canvas);
    slot.classList.add('live');
    if (!this.ship) {
      this.ship = new Ship(0, 0, 0, PLAYER_LOOK, key);
      this.scene.add(this.ship.group);
      this.frame();
    } else if (this.ship.designKey !== key) {
      this.ship.setDesign(key);
      this.frame();
    }
    this.ship.setSails(sail);
    this.night = night;
    this.resize();
    if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); }
    return true;
  }

  hide() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.canvas.remove();
  }

  private frame() { [this.frameDist, this.frameY, this.shipH] = this.measure(this.ship!); }
  private measure(s: Ship): [number, number, number] {
    s.group.rotation.set(0, 0, 0);
    s.group.position.set(0, 0, 0);
    s.body.rotation.set(0, 0, 0);
    s.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(s.body);
    const size = box.getSize(new THREE.Vector3());
    return [Math.max(size.z * 1.35, size.y * 1.7) + 6, size.y * 0.36, size.y];
  }

  private snapShip: Ship | null = null;
  private snaps = new Map<string, string>();
  /** Standbild eines Schiffs als Bild-URL (für die Flotten-Karten), wird zwischengespeichert */
  snapshot(key: ShipKey, sail: Omit<SailLook, 'emblem'>, sailKey: string): string | null {
    const idk = `${key}|${sailKey}`;
    const hit = this.snaps.get(idk);
    if (hit) return hit;
    if (!this.ensure()) return null;
    const r = this.renderer!;
    if (!this.snapShip) { this.snapShip = new Ship(0, 0, 0, PLAYER_LOOK, key); this.scene.add(this.snapShip.group); }
    else this.snapShip.setDesign(key);
    const sp = this.snapShip;
    sp.setSails(sail);
    sp.group.visible = true;
    if (this.ship) this.ship.group.visible = false;
    const [dist, fy] = this.measure(sp);
    sp.group.rotation.y = -0.95;
    sp.group.position.y = -0.1;
    sp.animateRig(0.8, 0.6);
    const night = key === 'irrlicht' ? 1 : 0;
    sp.setLamps(night);
    const wm = this.water.material as THREE.ShaderMaterial;
    wm.uniforms.uNight.value = night; wm.uniforms.uTime.value = 1.2;
    this.hemi.intensity = 1.5 - night * 0.9; this.sun.intensity = 3.2 - night * 2.6;
    const W = 400, H = 220;
    r.setPixelRatio(1);
    r.setSize(W, H, false);
    this.cam.aspect = W / H;
    this.cam.updateProjectionMatrix();
    const d = dist * 0.92;
    this.cam.position.set(Math.sin(0.35) * d, fy + d * 0.3, Math.cos(0.35) * d);
    this.cam.lookAt(0, fy, 0);
    r.render(this.scene, this.cam);
    const url = this.canvas.toDataURL('image/png');
    sp.group.visible = false;
    if (this.ship) this.ship.group.visible = true;
    if (this.canvas.parentElement) this.resize();
    this.snaps.set(idk, url);
    return url;
  }

  private resize() {
    const r = this.renderer!;
    const w = Math.max(10, this.canvas.parentElement?.clientWidth ?? 600), h = Math.max(10, this.canvas.parentElement?.clientHeight ?? 300);
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    r.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.t += dt;
    if (!this.canvas.isConnected) { this.hide(); return; }
    const pw = this.canvas.parentElement!.clientWidth, ph = this.canvas.parentElement!.clientHeight;
    if (Math.abs(pw / ph - this.cam.aspect) > 0.01) this.resize();
    if (!this.drag) this.yaw += this.spin * dt;
    const s = this.ship!, t = this.t;
    s.group.rotation.y = this.yaw;
    s.body.rotation.set(Math.sin(t * 0.9) * 0.025, 0, Math.sin(t * 0.7) * 0.035);
    s.group.position.y = Math.sin(t * 1.1) * 0.12 - 0.1;
    s.animateRig(t, 0.55);
    s.setLamps(this.night);
    (this.water.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
    (this.water.material as THREE.ShaderMaterial).uniforms.uNight.value = this.night;
    this.hemi.intensity = 1.5 - this.night * 0.9;
    this.sun.intensity = 3.2 - this.night * 2.6;
    // Kamera: leicht von oben, Schiff füllt das Bild (bei schmalem Bild weiter weg)
    const fit = Math.max(1, 1.9 / this.cam.aspect);
    const d = this.whole ? Math.max(this.frameDist * fit * 0.9, this.shipH * 2.3 + 2) : this.frameDist * fit, y = this.whole ? this.shipH * 0.45 : this.frameY;
    this.cam.position.set(Math.sin(0.35) * d, y + d * (this.whole ? 0.24 : 0.32), Math.cos(0.35) * d);
    this.cam.lookAt(0, y, 0);
    this.renderer!.render(this.scene, this.cam);
  };
}
