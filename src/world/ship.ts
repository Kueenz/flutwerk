// Das Spielerschiff: aus Bauteilen zusammengesetzt, fährt per Klick, schaukelt auf den Wellen.
import * as THREE from 'three';
import { box, cyl, beam, merge, paint, place, canvasTexture } from '../gfx/geo';
import { flatMat, addWorldFX } from '../gfx/materials';
import { hullGeometry, hullTexture, deckTexture, sailTexture, flagTexture, widthProfile, sheerAt, HullShape, SailLook, SAIL_PLAYER, SAIL_RAIDER } from './hull';
import { Heightmap } from './heightmap';
import { waveHeight, depthDamp } from '../gfx/waves';
import { Particles } from '../gfx/particles';
import { clamp, lerp, HALF } from '../config';

const SHAPE: HullShape = { L: 12, B: 4.4, keel: -1.25, sheerMid: 1.0 };
const DECK_Y = 0.55;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

interface Sail { mesh: THREE.Mesh; base: Float32Array; weight: Float32Array; z: number }

// Aussehen und Grundwerte eines Schiffstyps
export interface ShipLook {
  name: string; stripe: string; cabinWall: string; cabinRoof: string;
  sail: SailLook; flag: 'flutwerk' | 'raider'; light: boolean; maxSpeed: number; hp: number;
}
export const PLAYER_LOOK: ShipLook = { name: 'FLUTWERK', stripe: '#2e8b88', cabinWall: '#ead9b8', cabinRoof: '#2f7d7a', sail: SAIL_PLAYER, flag: 'flutwerk', light: true, maxSpeed: 17, hp: 1000 };
export const RAIDER_LOOK: ShipLook = { name: 'ROSTZAHN', stripe: '#8a2a20', cabinWall: '#5a4a40', cabinRoof: '#3a2a24', sail: SAIL_RAIDER, flag: 'raider', light: false, maxSpeed: 12.5, hp: 700 };

// Kanonen-Positionen entlang des Rumpfs (lokal, z)
export const CANNON_Z = [-1.3, 0.9, 2.7];

export class Ship {
  readonly group = new THREE.Group();
  readonly body = new THREE.Group();
  x: number; z: number; heading: number;
  speed = 0;
  maxSpeed = 17;
  hp = 1000;
  maxHp = 1000;
  alive = true;
  sinkT = 0;
  onSunk?: () => void;
  private kickRoll = 0;
  private dmgSmokeT = 0;
  burning = 0;
  turnMul = 1;
  holding = false;
  manual: { throttle: number; turn: number } | null = null;
  target: THREE.Vector2 | null = null;
  readonly sternOffset = 5.6;
  private sails: Sail[] = [];
  private flag!: { mesh: THREE.Mesh; base: Float32Array };
  private pitch = 0; private roll = 0; private y = 0;
  private turnVel = 0;
  private lanternLight: THREE.PointLight | null = null;
  private lanternCore: THREE.MeshBasicMaterial;
  private windowMat: THREE.MeshStandardMaterial;
  private sternMat!: THREE.MeshStandardMaterial;
  private smokeT = 0; private sprayT = 0;
  readonly chimney = new THREE.Vector3(0.75, 3.15, -3.5);
  readonly lanternPos = new THREE.Vector3(0, 3.35, -6.05);
  onArrive?: () => void;
  onBlocked?: () => void;

  constructor(x: number, z: number, heading: number, readonly look: ShipLook = PLAYER_LOOK) {
    this.x = x; this.z = z; this.heading = heading;
    this.maxSpeed = look.maxSpeed;
    this.hp = this.maxHp = look.hp;
    this.group.add(this.body);

    // Rumpf
    const hull = new THREE.Mesh(
      hullGeometry(SHAPE),
      addWorldFX(new THREE.MeshStandardMaterial({ map: hullTexture(look.stripe, look === PLAYER_LOOK ? 3 : 9), vertexColors: true, roughness: 0.75, side: THREE.DoubleSide })),
    );
    hull.castShadow = true; hull.receiveShadow = true;
    this.body.add(hull);
    // Dunkler Umriss um den Rumpf: das Schiff hebt sich klar vom Wasser ab
    const outlineMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color('#1c120a') } },
      vertexShader: /* glsl */ `
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vec3 n = normalize(normalMatrix * -normal);
          mv.xyz += n * (-mv.z) * 0.0028;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        void main(){
          gl_FragColor = vec4(uColor, 1.0);
          #include <colorspace_fragment>
        }`,
      side: THREE.FrontSide,
    });
    const outlineMesh = new THREE.Mesh(hull.geometry, outlineMat);
    this.body.add(outlineMesh);

    // Deck
    const shape = new THREE.Shape();
    const S = 24;
    const outline: [number, number][] = [];
    for (let i = 0; i < S; i++) { const t = i / S; outline.push([(SHAPE.B / 2) * widthProfile(t) * 0.93, -SHAPE.L / 2 + t * SHAPE.L]); }
    shape.moveTo(outline[0][0], -outline[0][1]);
    for (const [x, z] of outline) shape.lineTo(x, -z);
    shape.lineTo(0, -(SHAPE.L / 2 - 0.25));
    for (let i = outline.length - 1; i >= 0; i--) shape.lineTo(-outline[i][0], -outline[i][1]);
    const deckGeo = new THREE.ShapeGeometry(shape);
    deckGeo.rotateX(-Math.PI / 2);
    deckGeo.translate(0, DECK_Y, 0);
    const deck = new THREE.Mesh(deckGeo, addWorldFX(new THREE.MeshStandardMaterial({ map: deckTexture(), roughness: 0.85 })));
    deck.receiveShadow = true;
    this.body.add(deck);

    // Aufbauten und Ausrüstung
    const W = (t: number) => (SHAPE.B / 2) * widthProfile(t);
    const tOf = (z: number) => (z + SHAPE.L / 2) / SHAPE.L;
    const parts: THREE.BufferGeometry[] = [];
    const wood = '#6b4a2e', dark = '#3e2a1a', iron = '#2b2e33', brass = '#c9a25a';
    // Kajüte
    parts.push(box(2.6, 1.55, 3.0, look.cabinWall, { y: DECK_Y + 0.77, z: -4.1 }, 0.03));
    parts.push(box(3.1, 0.2, 3.45, look.cabinRoof, { y: DECK_Y + 1.64, z: -4.1 }, 0.04));
    parts.push(box(0.7, 1.1, 0.08, dark, { y: DECK_Y + 0.6, z: -2.57 }));
    parts.push(cyl(0.16, 0.18, 1.2, 8, '#8b4a2b', { x: this.chimney.x, y: DECK_Y + 2.15, z: this.chimney.z }));
    parts.push(cyl(0.24, 0.2, 0.18, 8, iron, { x: this.chimney.x, y: DECK_Y + 2.8, z: this.chimney.z }));
    // Masten
    parts.push(cyl(0.11, 0.17, 10.1, 8, wood, { y: DECK_Y + 5.05, z: 0.4 }));
    parts.push(cyl(0.1, 0.15, 7.9, 8, wood, { y: DECK_Y + 3.95, z: 3.6 }));
    parts.push(cyl(0.55, 0.45, 0.45, 10, wood, { y: 8.9, z: 0.4 }));
    // Rahen
    for (const [y, len, z] of [[4.4, 5.6, 0.4], [7.9, 4.4, 0.4], [4.0, 4.6, 3.6], [6.8, 3.6, 3.6]]) {
      parts.push(cyl(0.07, 0.07, len, 6, wood, { y, z: z + 0.12, rz: Math.PI / 2 }));
    }
    // Bugspriet
    parts.push(beam(new THREE.Vector3(0, 1.3, 5.2), new THREE.Vector3(0, 2.2, 8.7), 0.1, wood));
    // Kanonen
    for (const cz of [-1.3, 0.9, 2.7]) {
      const w = W(tOf(cz));
      for (const sgn of [-1, 1]) {
        parts.push(cyl(0.13, 0.17, 1.25, 8, iron, { x: sgn * (w - 0.05), y: DECK_Y + 0.5, z: cz, rz: Math.PI / 2 }));
        parts.push(cyl(0.19, 0.19, 0.12, 8, brass, { x: sgn * (w + 0.5), y: DECK_Y + 0.5, z: cz, rz: Math.PI / 2 }));
        parts.push(box(0.6, 0.32, 0.55, '#5a3b22', { x: sgn * (w - 0.55), y: DECK_Y + 0.2, z: cz }));
      }
    }
    // Ladung
    for (const [bx, bz] of [[1.0, 1.9], [-1.1, 1.6], [-0.6, 2.3]]) {
      parts.push(cyl(0.32, 0.28, 0.75, 10, '#7a5230', { x: bx, y: DECK_Y + 0.38, z: bz }));
      parts.push(cyl(0.33, 0.33, 0.06, 10, iron, { x: bx, y: DECK_Y + 0.55, z: bz }));
    }
    parts.push(box(0.7, 0.6, 0.7, '#a07a4a', { x: 0.95, y: DECK_Y + 0.3, z: -1.75, ry: 0.2 }));
    parts.push(box(0.55, 0.5, 0.55, '#8f6a3e', { x: 0.95, y: DECK_Y + 0.85, z: -1.7, ry: -0.3 }));
    // Reling
    for (let i = 2; i < 22; i++) {
      const t = i / 24, z = -SHAPE.L / 2 + t * SHAPE.L, w = W(t) * 0.97, y = sheerAt(SHAPE, t);
      if (i % 2) for (const sgn of [-1, 1]) parts.push(box(0.08, 0.45, 0.08, dark, { x: sgn * w, y: y + 0.2, z }));
    }
    for (const sgn of [-1, 1]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 2; i < 22; i++) {
        const t = i / 24;
        pts.push(new THREE.Vector3(sgn * W(t) * 0.97, sheerAt(SHAPE, t) + 0.44, -SHAPE.L / 2 + t * SHAPE.L));
      }
      parts.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.06, 5), dark, 0));
    }
    // Laternenpfahl am Heck
    parts.push(beam(new THREE.Vector3(0, DECK_Y + 1.7, -5.5), new THREE.Vector3(0, 3.1, -6.0), 0.06, iron));
    parts.push(box(0.34, 0.08, 0.34, iron, { y: 3.1, z: -6.05 }));
    parts.push(box(0.36, 0.1, 0.36, iron, { y: 3.62, z: -6.05 }));
    // --- Feinschliff ---
    // Steuerrad auf dem Kajütendach
    const wheel = paint(new THREE.TorusGeometry(0.42, 0.05, 5, 14), '#6b4a2e', 0);
    wheel.translate(0, DECK_Y + 2.35, -3.2);
    parts.push(wheel);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI;
      parts.push(beam(new THREE.Vector3(Math.cos(a) * 0.55, DECK_Y + 2.35 + Math.sin(a) * 0.55, -3.2), new THREE.Vector3(-Math.cos(a) * 0.55, DECK_Y + 2.35 - Math.sin(a) * 0.55, -3.2), 0.025, '#8a6440'));
    }
    parts.push(box(0.12, 0.5, 0.12, '#4a3220', { y: DECK_Y + 2.0, z: -3.25 }));
    parts.push(cyl(0.12, 0.12, 0.2, 8, brass, { y: DECK_Y + 2.35, z: -3.2, rx: Math.PI / 2 }));
    // Reling auf dem Kajütendach
    for (const sgn of [-1, 1]) parts.push(box(0.05, 0.35, 3.1, dark, { x: sgn * 1.45, y: DECK_Y + 1.9, z: -4.1 }));
    parts.push(box(2.95, 0.35, 0.05, dark, { y: DECK_Y + 1.9, z: -5.75 }));
    // Rettungsring an der Kajüte
    for (let k = 0; k < 8; k++) {
      const seg = paint(new THREE.TorusGeometry(0.34, 0.09, 6, 4, Math.PI / 4), k % 2 ? '#f4ede2' : '#d9452f', 0);
      seg.rotateZ((k / 8) * Math.PI * 2);
      seg.rotateY(Math.PI / 2);
      seg.translate(1.33, DECK_Y + 0.85, -2.9);
      parts.push(seg);
    }
    // Taurollen auf Deck
    for (const [rx, rz] of [[-0.9, 3.3], [0.8, -0.2], [-1.0, -1.0]]) {
      for (let k = 0; k < 3; k++) {
        const ring = paint(new THREE.TorusGeometry(0.28 - k * 0.07, 0.05, 4, 12), '#c8a46e', 0.05);
        ring.rotateX(Math.PI / 2);
        ring.translate(rx, DECK_Y + 0.05 + k * 0.06, rz);
        parts.push(ring);
      }
    }
    // Ladeluke mit Gitter
    parts.push(box(1.3, 0.22, 1.1, '#5a3b22', { y: DECK_Y + 0.11, z: -0.7 }));
    for (let k = -2; k <= 2; k++) parts.push(box(0.06, 0.05, 1.0, '#3e2a1a', { x: k * 0.22, y: DECK_Y + 0.24, z: -0.7 }));
    // Ankerwinde und Glocke
    parts.push(cyl(0.3, 0.3, 0.9, 10, '#5a3b22', { y: DECK_Y + 0.35, z: 4.5, rz: Math.PI / 2 }));
    parts.push(cyl(0.34, 0.34, 0.08, 10, iron, { x: 0.47, y: DECK_Y + 0.35, z: 4.5, rz: Math.PI / 2 }));
    parts.push(cyl(0.34, 0.34, 0.08, 10, iron, { x: -0.47, y: DECK_Y + 0.35, z: 4.5, rz: Math.PI / 2 }));
    parts.push(place(paint(new THREE.ConeGeometry(0.16, 0.26, 8), brass, 0), { y: DECK_Y + 1.25, z: 1.25 }));
    parts.push(beam(new THREE.Vector3(0, DECK_Y + 1.45, 0.62), new THREE.Vector3(0, DECK_Y + 1.45, 1.25), 0.03, iron));
    // Anker am Bug (Backbord)
    {
      const ax = W(tOf(4.6)) + 0.12;
      parts.push(beam(new THREE.Vector3(ax, 1.5, 4.6), new THREE.Vector3(ax + 0.05, 0.4, 4.7), 0.07, iron));
      const arm = paint(new THREE.TorusGeometry(0.38, 0.06, 5, 10, Math.PI), iron, 0);
      arm.rotateZ(Math.PI);
      arm.rotateY(Math.PI / 2);
      arm.translate(ax + 0.05, 0.62, 4.7);
      parts.push(arm);
      parts.push(cyl(0.05, 0.05, 0.6, 6, iron, { x: ax, y: 1.42, z: 4.6, rx: Math.PI / 2 }));
    }
    // Galionsfigur: vergoldete Welle unter dem Bugspriet
    {
      const scroll = paint(new THREE.TorusGeometry(0.32, 0.09, 6, 12, Math.PI * 1.4), '#d8b45e', 0.05);
      scroll.rotateY(Math.PI / 2);
      scroll.translate(0, 1.25, 6.2);
      parts.push(scroll);
      parts.push(place(paint(new THREE.ConeGeometry(0.16, 0.6, 6), '#d8b45e', 0.05), { y: 1.55, z: 6.35, rx: 0.9 }));
    }
    // Ruderblatt am Heck
    parts.push(box(0.14, 1.6, 0.8, '#5a3b22', { y: 0.2, z: -6.15, rx: 0.12 }));
    parts.push(box(0.08, 0.08, 1.4, '#4a3220', { y: 1.35, z: -5.6 }));
    // Heckspiegel: Name und Fenster
    {
      const sternTex = canvasTexture(256, 96, (ctx) => {
        ctx.fillStyle = '#3a2516'; ctx.fillRect(0, 0, 256, 96);
        ctx.fillStyle = '#c9a25a'; ctx.fillRect(0, 0, 256, 5); ctx.fillRect(0, 91, 256, 5);
        for (let k = 0; k < 3; k++) { ctx.fillStyle = '#c9a25a'; ctx.fillRect(40 + k * 64, 12, 48, 36); ctx.fillStyle = '#2a1c10'; ctx.fillRect(44 + k * 64, 16, 40, 28); }
        ctx.fillStyle = '#e8c878'; ctx.font = 'bold 26px serif'; ctx.textAlign = 'center'; ctx.fillText(look.name, 128, 82);
      }, false);
      const sternGlow = canvasTexture(256, 96, (ctx) => {
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 256, 96);
        for (let k = 0; k < 3; k++) { ctx.fillStyle = '#ffb04a'; ctx.fillRect(44 + k * 64, 16, 40, 28); }
      }, false);
      this.sternMat = new THREE.MeshStandardMaterial({ map: sternTex, emissiveMap: sternGlow, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.7 });
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.0), this.sternMat);
      plate.rotation.y = Math.PI;
      plate.rotation.x = -0.08;
      plate.position.set(0, 0.95, -6.03);
      this.body.add(plate);
    }

    const details = new THREE.Mesh(merge(parts), flatMat());
    details.castShadow = true; details.receiveShadow = true;
    this.body.add(details);

    // Fenster (leuchten nachts)
    const win: THREE.BufferGeometry[] = [];
    for (const sgn of [-1, 1]) for (const wz of [-4.8, -3.5]) win.push(box(0.06, 0.45, 0.6, '#ffffff', { x: sgn * 1.31, y: DECK_Y + 0.95, z: wz }, 0));
    win.push(box(0.8, 0.45, 0.06, '#ffffff', { y: DECK_Y + 0.95, z: -5.61 }, 0));
    this.windowMat = new THREE.MeshStandardMaterial({ color: '#3b2c1e', emissive: '#ffad4a', emissiveIntensity: 0, roughness: 0.3 });
    this.body.add(new THREE.Mesh(merge(win), this.windowMat));

    // Laterne
    this.lanternCore = new THREE.MeshBasicMaterial({ color: '#ffcf7a' });
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), this.lanternCore);
    core.position.copy(this.lanternPos);
    this.body.add(core);
    if (look.light) {
      this.lanternLight = new THREE.PointLight('#ffb35c', 0, 22, 1.6);
      this.lanternLight.position.copy(this.lanternPos);
      this.body.add(this.lanternLight);
    }

    // Segel
    const sailMat = addWorldFX(new THREE.MeshStandardMaterial({ map: sailTexture(false, 5, look.sail), side: THREE.DoubleSide, roughness: 0.92 }));
    const emblemMat = addWorldFX(new THREE.MeshStandardMaterial({ map: sailTexture(true, 5, look.sail), side: THREE.DoubleSide, roughness: 0.92 }));
    this.sailMats = [sailMat, emblemMat];
    this.addSail(0.55, 4.3, 5.1, 1.95, 5.5, emblemMat);
    this.addSail(0.55, 7.8, 4.0, 4.55, 5.0, sailMat);
    this.addSail(3.75, 3.9, 4.1, 1.95, 4.5, sailMat);
    this.addSail(3.75, 6.7, 3.1, 4.15, 4.1, sailMat);
    // Klüver (Dreieckssegel)
    const jib = new THREE.BufferGeometry();
    jib.setAttribute('position', new THREE.Float32BufferAttribute([0, 8.1, 3.75, 0.25, 1.4, 4.8, 0, 2.15, 8.5], 3));
    jib.setAttribute('uv', new THREE.Float32BufferAttribute([0.5, 1, 0, 0, 1, 0], 2));
    jib.computeVertexNormals();
    const jibMesh = new THREE.Mesh(jib, sailMat);
    jibMesh.castShadow = true;
    this.body.add(jibMesh);

    // Flagge
    const fg = new THREE.PlaneGeometry(1.4, 0.8, 8, 3);
    fg.translate(0.7, 0, 0);
    fg.rotateY(Math.PI / 2);
    const flag = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ map: flagTexture(look.flag), side: THREE.DoubleSide, roughness: 0.8 }));
    flag.position.set(0, 10.35, 0.4);
    this.body.add(flag);
    this.flag = { mesh: flag, base: (fg.attributes.position.array as Float32Array).slice() };

    // Takelage
    const rig: number[] = [];
    const line = (a: number[], b: number[]) => rig.push(...a, ...b);
    for (const sgn of [-1, 1]) {
      for (const dz of [-1.0, 0.0, 1.0]) line([0, 9.4, 0.4], [sgn * W(tOf(0.4 + dz)) * 0.96, 1.3, 0.4 + dz]);
      for (const dz of [-0.6, 0.6]) line([0, 7.6, 3.6], [sgn * W(tOf(3.6 + dz)) * 0.96, 1.4, 3.6 + dz]);
    }
    line([0, 10.4, 0.4], [0, 8.2, 3.6]);
    line([0, 8.2, 3.6], [0, 2.2, 8.7]);
    line([0, 10.4, 0.4], [0, 3.6, -5.6]);
    const rigGeo = new THREE.BufferGeometry();
    rigGeo.setAttribute('position', new THREE.Float32BufferAttribute(rig, 3));
    this.body.add(new THREE.LineSegments(rigGeo, new THREE.LineBasicMaterial({ color: '#3a2a1e', transparent: true, opacity: 0.8 })));

    this.group.position.set(x, 0, z);
    this.group.rotation.y = heading;
  }

  private addSail(z: number, yTop: number, wTop: number, yBot: number, wBot: number, mat: THREE.Material) {
    const g = new THREE.PlaneGeometry(1, 1, 10, 8);
    const p = g.attributes.position as THREE.BufferAttribute;
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const weight = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i), v = 1 - uv.getY(i);
      const w = lerp(wTop, wBot, v);
      p.setXYZ(i, (u - 0.5) * w, lerp(yTop, yBot, v), 0);
      weight[i] = (1 - (2 * u - 1) ** 2) * Math.sin(Math.PI * Math.min(1, v * 0.95 + 0.05)) * 0.9 + v * 0.25 * (1 - (2 * u - 1) ** 2);
    }
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.z = z;
    mesh.castShadow = true;
    this.body.add(mesh);
    this.sails.push({ mesh, base: (p.array as Float32Array).slice(), weight, z });
  }

  setTarget(x: number, z: number) {
    this.target = new THREE.Vector2(clamp(x, -HALF + 20, HALF - 20), clamp(z, -HALF + 20, HALF - 20));
  }

  update(dt: number, t: number, hm: Heightmap, lamps: number, smoke: Particles, spray: Particles) {
    const prevHeading = this.heading;
    let desired = 0;
    const turnRate = 1.55 * this.turnMul * (0.45 + 0.55 * Math.min(1, (this.speed / this.maxSpeed) * 1.5));
    if (!this.alive) {
      this.target = null;
    } else if (this.manual && (this.manual.throttle !== 0 || this.manual.turn !== 0)) {
      // Tastatursteuerung (WASD / Pfeile)
      this.target = null;
      this.heading += this.manual.turn * turnRate * dt;
      desired = this.manual.throttle > 0 ? this.maxSpeed : this.manual.throttle < 0 ? 0 : this.speed * 0.98;
    } else if (this.target) {
      const dx = this.target.x - this.x, dz = this.target.y - this.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 2.8 && !this.holding) {
        this.target = null;
        this.onArrive?.();
      } else {
        const diff = wrap(Math.atan2(dx, dz) - this.heading);
        this.heading += clamp(diff * 2.6, -turnRate, turnRate) * dt;
        const align = 0.35 + 0.65 * Math.max(0, Math.cos(diff));
        // Gedrückt halten: immer volle Fahrt, ausser der Zeiger liegt direkt auf dem Schiff
        const throttle = this.holding ? clamp((dist - 3) / 7, 0, 1) : clamp(dist / 26, 0.16, 1);
        desired = this.maxSpeed * throttle * align;
      }
    }
    const accel = desired > this.speed ? 5.5 : 7;
    this.speed += clamp(desired - this.speed, -accel * dt, accel * dt);

    // Nicht aufs Land fahren
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const look = 6.8 + this.speed * 0.25;
    const hBow = hm.heightAt(this.x + fx * look, this.z + fz * look);
    const hMid = hm.heightAt(this.x + fx * 3, this.z + fz * 3);
    if ((hBow > -0.9 || hMid > -0.9) && this.speed > 0) {
      this.speed = Math.max(0, this.speed - 30 * dt);
      if (this.speed < 0.3 && this.target && !this.holding) {
        const dx = this.target.x - this.x, dz = this.target.y - this.z;
        if (Math.abs(wrap(Math.atan2(dx, dz) - this.heading)) < 0.5) { this.target = null; this.onBlocked?.(); }
      }
    }
    this.x = clamp(this.x + fx * this.speed * dt, -HALF + 15, HALF - 15);
    this.z = clamp(this.z + fz * this.speed * dt, -HALF + 15, HALF - 15);
    this.turnVel = lerp(this.turnVel, wrap(this.heading - prevHeading) / Math.max(dt, 1e-4), 1 - Math.exp(-dt * 3));

    // Schaukeln auf den Wellen
    const damp = depthDamp(-hm.heightAt(this.x, this.z));
    const rx = Math.cos(this.heading), rz = -Math.sin(this.heading);
    const hB = waveHeight(this.x + fx * 5, this.z + fz * 5, t, damp);
    const hS = waveHeight(this.x - fx * 5, this.z - fz * 5, t, damp);
    const hP = waveHeight(this.x + rx * 2, this.z + rz * 2, t, damp);
    const hN = waveHeight(this.x - rx * 2, this.z - rz * 2, t, damp);
    const k = 1 - Math.exp(-dt * 4);
    this.y = lerp(this.y, (hB + hS + hP + hN) / 4, k);
    this.pitch = lerp(this.pitch, -Math.atan2(hB - hS, 10) - this.speed * 0.004, k);
    this.roll = lerp(this.roll, Math.atan2(hP - hN, 4) - this.turnVel * this.speed * 0.02, k);
    this.kickRoll *= Math.exp(-dt * 5);
    let sinkY = 0, sinkRoll = 0, sinkPitch = 0;
    if (!this.alive) {
      // Untergang: Schlagseite, dann langsam abtauchen
      this.sinkT += dt;
      sinkRoll = Math.min(1, this.sinkT / 2.5) * 0.55;
      sinkPitch = Math.min(1, this.sinkT / 3) * -0.18;
      sinkY = -Math.max(0, this.sinkT - 0.8) * 1.6;
      if (this.sinkT > 0.3 && Math.random() < dt * 25) {
        const a = Math.random() * Math.PI * 2;
        spray.emit({ x: this.x + Math.cos(a) * 3, y: 0.2, z: this.z + Math.sin(a) * 3, vy: 1.5 + Math.random() * 2, vx: Math.cos(a), vz: Math.sin(a),
          grav: 4, drag: 1, max: 0.9, s0: 0.5, s1: 1.4, r: 0.95, g: 1, b: 1, a: 0.7, fadeIn: 0.05 });
      }
      if (this.sinkT > 5 && this.onSunk) { const cb = this.onSunk; this.onSunk = undefined; cb(); }
    }
    this.group.position.set(this.x, this.y - 0.08 + sinkY, this.z);
    this.group.rotation.y = this.heading;
    this.body.rotation.set(this.pitch + sinkPitch, 0, this.roll + this.kickRoll + sinkRoll);
    this.group.visible = this.sinkT < 9;

    // Segel blähen sich mit der Fahrt
    const sf = this.speed / this.maxSpeed;
    const billow = 0.3 + 0.95 * sf;
    for (const s of this.sails) {
      const p = s.mesh.geometry.attributes.position as THREE.BufferAttribute;
      const arr = p.array as Float32Array;
      for (let i = 0; i < p.count; i++) {
        const bx = s.base[i * 3], by = s.base[i * 3 + 1];
        const fl = Math.sin(t * 7 + bx * 1.3 + by * 0.9) * 0.06 * (1 - sf * 0.6) * s.weight[i];
        arr[i * 3 + 2] = 0.14 + s.weight[i] * billow + fl;
      }
      p.needsUpdate = true;
      s.mesh.geometry.computeVertexNormals();
    }
    // Flagge flattert
    {
      const p = this.flag.mesh.geometry.attributes.position as THREE.BufferAttribute;
      const arr = p.array as Float32Array;
      for (let i = 0; i < p.count; i++) {
        const along = -this.flag.base[i * 3 + 2];
        arr[i * 3] = this.flag.base[i * 3] + Math.sin(t * 9 - along * 4) * 0.12 * along;
      }
      p.needsUpdate = true;
    }

    // Licht
    if (this.lanternLight) this.lanternLight.intensity = lamps * 14;
    this.lanternCore.color.setRGB(1, 0.75, 0.42).multiplyScalar(0.6 + lamps * 5);
    this.windowMat.emissiveIntensity = lamps * 2.4;
    this.sternMat.emissiveIntensity = lamps * 2.0;

    // Beschädigt: dunkler Rauch aus dem Deck; brennend: Flammen
    this.dmgSmokeT += dt;
    if (this.alive && (this.hp < this.maxHp * 0.45 || this.burning > 0) && this.dmgSmokeT > 0.09) {
      this.dmgSmokeT = 0;
      const p = this.body.localToWorld(new THREE.Vector3((Math.random() - 0.5) * 2, 1.0, (Math.random() - 0.5) * 6));
      const g = 0.18 + Math.random() * 0.1;
      smoke.emit({ x: p.x, y: p.y, z: p.z, vx: Math.sin(this.heading) * this.speed * 0.5, vy: 2.2, vz: Math.cos(this.heading) * this.speed * 0.5,
        drag: 0.7, max: 2.6, s0: 1.2, s1: 4.5, r: g, g, b: g, a: 0.38, fadeIn: 0.2 });
    }
    if (this.burning > 0) {
      this.burning -= dt;
      for (let k = 0; k < 2; k++) {
        const p = this.body.localToWorld(new THREE.Vector3((Math.random() - 0.5) * 2.4, 0.9, (Math.random() - 0.5) * 7));
        this.fire?.emit({ x: p.x, y: p.y, z: p.z, vy: 2.5 + Math.random() * 2, vx: Math.sin(this.heading) * this.speed * 0.6, vz: Math.cos(this.heading) * this.speed * 0.6,
          max: 0.5 + Math.random() * 0.3, s0: 1.0, s1: 0.2, r: 2.6, g: 1.0, b: 0.25, a: 1, fadeIn: 0.05, drag: 0.5 });
      }
    }

    // Rauch aus dem Kamin
    this.smokeT += dt;
    if (this.smokeT > 0.05) {
      this.smokeT = 0;
      const wp = this.body.localToWorld(this.chimney.clone());
      const g = 0.55 + Math.random() * 0.15;
      const inh = this.speed * 0.55;
      smoke.emit({ x: wp.x + (Math.random() - 0.5) * 0.3, y: wp.y, z: wp.z + (Math.random() - 0.5) * 0.3,
        vx: 0.5 + Math.random() * 0.3 + Math.sin(this.heading) * inh, vy: 1.5, vz: 0.25 + Math.cos(this.heading) * inh, drag: 0.55,
        max: 3.4, s0: 1.1, s1: 5.2, r: g, g, b: g * 1.02, a: 0.16, fadeIn: 0.35 });
    }
    // Gischt am Bug
    this.sprayT += dt;
    if (sf > 0.35 && this.sprayT > 0.05) {
      this.sprayT = 0;
      for (const sgn of [-1, 1]) {
        const lx = sgn * 1.1, lz = 4.6;
        const wx = this.x + fx * lz + rx * lx, wz = this.z + fz * lz + rz * lx;
        const out = sgn * (1.5 + Math.random() * 1.5) * sf;
        spray.emit({ x: wx, y: this.y + 0.2, z: wz, vx: rx * out + fx * this.speed * 0.6, vy: 1.6 + Math.random() * 1.6 * sf,
          vz: rz * out + fz * this.speed * 0.6, grav: 7, drag: 1.2, max: 0.7, s0: 0.5, s1: 1.1, r: 1, g: 1, b: 1, a: 0.75 * sf, fadeIn: 0.05 });
      }
    }
  }

  lanternWorld() { return this.body.localToWorld(this.lanternPos.clone()); }

  /** Partikelsystem für Flammen (additiv), von aussen gesetzt */
  fire?: Particles;

  /** Weltpunkt → lokale Schiffskoordinaten (x quer, z längs, +z = Bug, +x = Backbord) */
  toLocal(x: number, z: number) {
    const dx = x - this.x, dz = z - this.z;
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    return { lx: dx * c - dz * s, lz: dx * s + dz * c };
  }

  /** Liegt der Punkt im Rumpf (mit Spielraum)? */
  hitTest(x: number, z: number, pad = 0.6) {
    const { lx, lz } = this.toLocal(x, z);
    return (lx / (2.2 + pad)) ** 2 + ((lz - 0.2) / (6.3 + pad)) ** 2 <= 1;
  }

  /** Mündungen einer Breitseite in Weltkoordinaten (side +1 = Backbord/lokal +x, -1 = Steuerbord) */
  muzzles(side: number) {
    return CANNON_Z.map((cz) => {
      const t = (cz + SHAPE.L / 2) / SHAPE.L;
      const w = (SHAPE.B / 2) * widthProfile(t);
      return this.body.localToWorld(new THREE.Vector3(side * (w + 0.6), DECK_Y + 0.5, cz));
    });
  }

  private sailMats: THREE.MeshStandardMaterial[] = [];
  /** neue Segelfarben (Kosmetik) */
  setSails(look: Omit<SailLook, 'emblem'>) {
    const [plain, emblem] = this.sailMats;
    plain.map?.dispose(); emblem.map?.dispose();
    plain.map = sailTexture(false, 5, { ...look, emblem: this.look.sail.emblem });
    emblem.map = sailTexture(true, 5, { ...look, emblem: this.look.sail.emblem });
    plain.needsUpdate = emblem.needsUpdate = true;
  }

  bowTip() { return this.body.localToWorld(new THREE.Vector3(0, 2.2, 8.8)); }

  /** Rückstoss beim Feuern: Schiff krängt kurz zur anderen Seite */
  kick(side: number) { this.kickRoll += side * 0.07; }

  get forwardX() { return Math.sin(this.heading); }
  get forwardZ() { return Math.cos(this.heading); }
  get velX() { return Math.sin(this.heading) * this.speed; }
  get velZ() { return Math.cos(this.heading) * this.speed; }

  /** Schaden nehmen; gibt true zurück, wenn das Schiff dadurch sinkt */
  damage(n: number) {
    if (!this.alive) return false;
    this.hp = Math.max(0, this.hp - n);
    if (this.hp <= 0) {
      this.alive = false;
      this.sinkT = 0;
      this.burning = 0;
      return true;
    }
    return false;
  }

  /** Wieder flott machen (nach dem Untergang) */
  respawn(x: number, z: number, heading: number) {
    this.x = x; this.z = z; this.heading = heading;
    this.speed = 0; this.target = null;
    this.hp = this.maxHp; this.alive = true; this.sinkT = 0; this.burning = 0;
    this.group.visible = true;
  }
}

// Kleines Boot für Hafen und Verkehr
export function smallBoat(color: string, seed = 1, withSail = true) {
  const g = new THREE.Group();
  const shape: HullShape = { L: 5.6, B: 2.1, keel: -0.6, sheerMid: 0.55 };
  const hull = new THREE.Mesh(hullGeometry(shape),
    addWorldFX(new THREE.MeshStandardMaterial({ map: hullTexture(color, seed), vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })));
  hull.castShadow = true;
  g.add(hull);
  const parts: THREE.BufferGeometry[] = [
    box(1.6, 0.06, 4.2, '#b48a5a', { y: 0.3, z: -0.2 }),
    box(0.9, 0.7, 1.1, '#e8dcc4', { y: 0.65, z: -1.3 }),
    box(1.1, 0.1, 1.3, color, { y: 1.02, z: -1.3 }),
  ];
  if (withSail) {
    parts.push(cyl(0.06, 0.08, 4.4, 6, '#6b4a2e', { y: 2.4, z: 0.8 }));
    parts.push(cyl(0.12, 0.12, 2.4, 6, '#efe4c8', { y: 1.1, z: 0.1, rx: Math.PI / 2 - 0.25 }));
  }
  const det = new THREE.Mesh(merge(parts), flatMat());
  det.castShadow = true;
  g.add(det);
  return g;
}

export { place };
