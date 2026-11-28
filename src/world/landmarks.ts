// Leuchtturm, versunkene Hochhäuser, rostiger Kran und ein Wrack.
import * as THREE from 'three';
import { box, cyl, beam, ico, merge, paint, canvasTexture } from '../gfx/geo';
import { flatMat, addWorldFX } from '../gfx/materials';
import { rng } from '../noise';
import { Heightmap, Obstacle } from './heightmap';
import { TOWERS, LIGHTHOUSE, WRECK, RUIN_CRANE } from './layout';
import { hullGeometry, hullTexture } from './hull';
import { U } from '../gfx/uniforms';

function windowTexture() {
  const R = rng(17);
  return canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#cfc6b6';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = `rgba(${R() < 0.5 ? '90,80,70' : '255,250,240'},${0.04 + R() * 0.06})`;
      ctx.fillRect(R() * 256, R() * 256, 2 + R() * 10, 2 + R() * 10);
    }
    for (let cy = 0; cy < 2; cy++) {
      for (let cx = 0; cx < 2; cx++) {
        const x = cx * 128 + 16, y = cy * 128 + 22, w = 96, h = 72;
        const r = R();
        // Rostspuren unter dem Fenster
        for (let k = 0; k < 4; k++) {
          ctx.fillStyle = `rgba(140,80,40,${0.08 + R() * 0.12})`;
          ctx.fillRect(x + R() * w, y + h, 2 + R() * 3, 20 + R() * 30);
        }
        ctx.fillStyle = '#8f877a';
        ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
        if (r < 0.18) {
          ctx.fillStyle = '#151b20';
          ctx.fillRect(x, y, w, h);
          ctx.fillStyle = '#3a4a56';
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.6, y); ctx.lineTo(x + w * 0.2, y + h * 0.5); ctx.lineTo(x, y + h * 0.7); ctx.fill();
        } else {
          const g = ctx.createLinearGradient(x, y, x + w, y + h);
          g.addColorStop(0, '#4d6b7c'); g.addColorStop(0.5, '#2b3d49'); g.addColorStop(1, '#203039');
          ctx.fillStyle = g;
          ctx.fillRect(x, y, w, h);
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.beginPath(); ctx.moveTo(x + w * 0.1, y + h); ctx.lineTo(x + w * 0.45, y); ctx.lineTo(x + w * 0.6, y); ctx.lineTo(x + w * 0.25, y + h); ctx.fill();
          ctx.fillStyle = '#8f877a';
          ctx.fillRect(x + w / 2 - 2, y, 4, h);
        }
        if (r > 0.82) {
          ctx.fillStyle = '#5c8a45';
          for (let k = 0; k < 14; k++) { ctx.beginPath(); ctx.arc(x + R() * w, y + h - R() * 20, 4 + R() * 7, 0, 7); ctx.fill(); }
          ctx.fillStyle = '#4b7a3a';
          for (let k = 0; k < 5; k++) ctx.fillRect(x + R() * w, y + h, 2, 10 + R() * 26);
        }
      }
      ctx.fillStyle = '#b9b09f';
      ctx.fillRect(0, cy * 128, 256, 7);
    }
  });
}

function towerGeometry(w: number, d: number, top: number) {
  const bottom = -15;
  const H = top - bottom;
  const g = new THREE.BoxGeometry(w, H, d, 1, Math.max(2, Math.ceil(H / 1.5)), 1).toNonIndexed();
  g.translate(0, bottom + H / 2, 0);
  const p = g.attributes.position, n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  const col = new Float32Array(p.count * 3);
  const moss = new THREE.Color('#6a8a4a'), concrete = new THREE.Color('#ffffff'), wet = new THREE.Color('#7f8a7a'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    uv[i * 2] = (ax > 0.5 ? z : x) / 8;
    uv[i * 2 + 1] = (ay > 0.5 ? z : y) / 8;
    if (y < 0.2) c.copy(wet);
    else c.copy(moss).lerp(concrete, THREE.MathUtils.smoothstep(y, 0.2, 3.8));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

export interface Landmarks {
  group: THREE.Group;
  obstacles: Obstacle[];
  update: (t: number, lamps: number) => void;
}

export function buildLandmarks(hm: Heightmap): Landmarks {
  const R = rng(55);
  const group = new THREE.Group();
  const obstacles: Obstacle[] = [];
  const parts: THREE.BufferGeometry[] = [];

  // --- Versunkene Hochhäuser ---
  const towerMat = addWorldFX(new THREE.MeshStandardMaterial({ map: windowTexture(), vertexColors: true, roughness: 0.92 }));
  const towerGeos: THREE.BufferGeometry[] = [];
  for (const t of TOWERS) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(t.x, 0, t.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(t.tilt * 0.5, t.rot, t.tilt, 'YXZ')),
      new THREE.Vector3(1, 1, 1),
    );
    const g = towerGeometry(t.w, t.d, t.h);
    g.applyMatrix4(m);
    towerGeos.push(g);
    obstacles.push({ x: t.x, z: t.z, r: Math.min(t.w, t.d) * 0.5 });
    const roof: THREE.BufferGeometry[] = [];
    if (t.broken) {
      for (let k = 0; k < 5; k++) {
        const bw = 1.5 + R() * 3, bh = 0.8 + R() * 2.5;
        roof.push(box(bw, bh, 1 + R() * 2, '#c4bba9', { x: (R() - 0.5) * (t.w - bw), y: t.h + bh / 2 - 0.3, z: (R() < 0.5 ? -1 : 1) * (t.d / 2 - 0.8), rz: (R() - 0.5) * 0.3 }, 0.1));
      }
      for (let k = 0; k < 4; k++) roof.push(ico(0.9 + R() * 0.8, R() < 0.5 ? '#5e9b45' : '#4f8a3c', { x: (R() - 0.5) * t.w * 0.7, y: t.h + 0.4, z: (R() - 0.5) * t.d * 0.7 }, 0, 0.15));
    } else {
      for (const sgn of [-1, 1]) {
        roof.push(box(t.w + 0.2, 0.7, 0.4, '#b9b09f', { y: t.h + 0.35, z: sgn * (t.d / 2) }));
        roof.push(box(0.4, 0.7, t.d, '#b9b09f', { x: sgn * (t.w / 2), y: t.h + 0.35 }));
      }
      const kind = R();
      if (kind < 0.4) {
        // Wassertank
        roof.push(cyl(1.3, 1.3, 2.2, 10, '#8a6a4a', { x: t.w * 0.2, y: t.h + 3.2, z: -t.d * 0.15 }));
        roof.push(place3(new THREE.ConeGeometry(1.45, 0.9, 10), '#6b5038', t.w * 0.2, t.h + 4.75, -t.d * 0.15));
        for (const [lx, lz] of [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]]) roof.push(cyl(0.1, 0.1, 2.1, 5, '#4a3a2a', { x: t.w * 0.2 + lx, y: t.h + 1.05, z: -t.d * 0.15 + lz }));
      } else if (kind < 0.75) {
        // Dachgarten
        for (let k = 0; k < 6; k++) roof.push(ico(0.8 + R() * 0.9, ['#5e9b45', '#6aa94d', '#4f8a3c'][k % 3], { x: (R() - 0.5) * t.w * 0.7, y: t.h + 0.6, z: (R() - 0.5) * t.d * 0.7 }, 0, 0.15));
        roof.push(cyl(0.18, 0.25, 2.4, 6, '#6e5236', { x: 0, y: t.h + 1.2, z: 0 }));
        roof.push(ico(1.6, '#5a9842', { y: t.h + 3.0 }, 0, 0.15));
      } else {
        // Antenne
        roof.push(beam(new THREE.Vector3(0, t.h, 0), new THREE.Vector3(0.3, t.h + 7, 0.2), 0.12, '#7a7a7a'));
        roof.push(cyl(0.6, 0.6, 0.15, 8, '#9a9a9a', { x: 0.2, y: t.h + 4, z: 0.1, rx: 1.0 }));
      }
    }
    for (const g2 of roof) parts.push(g2.applyMatrix4(m));
  }
  const towers = new THREE.Mesh(merge2(towerGeos), towerMat);
  towers.castShadow = true;
  towers.receiveShadow = true;
  group.add(towers);

  // --- Rostiger Kran in den Ruinen ---
  {
    const { x, z } = RUIN_CRANE;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05, 0.4, 0.2)), new THREE.Vector3(1, 1, 1));
    const crane: THREE.BufferGeometry[] = [];
    const col = '#9a4a2a';
    const legs = [[-1.4, -1.4], [1.4, -1.4], [1.4, 1.4], [-1.4, 1.4]];
    const top = 15;
    for (const [lx, lz] of legs) crane.push(beam(new THREE.Vector3(lx, -8, lz), new THREE.Vector3(lx * 0.7, top, lz * 0.7), 0.16, col));
    for (let y = -1; y < top - 1; y += 2.4) {
      for (let i = 0; i < 4; i++) {
        const [ax, az] = legs[i], [bx, bz] = legs[(i + 1) % 4];
        const s0 = 1 - ((y + 8) / (top + 8)) * 0.3, s1 = 1 - ((y + 2.4 + 8) / (top + 8)) * 0.3;
        crane.push(beam(new THREE.Vector3(ax * s0, y, az * s0), new THREE.Vector3(bx * s1, y + 2.4, bz * s1), 0.07, col));
      }
    }
    crane.push(box(2.8, 2.2, 2.8, '#7d6a58', { y: top + 1.1 }));
    crane.push(beam(new THREE.Vector3(1, top + 1.5, 0), new THREE.Vector3(12, top - 4, 3), 0.24, col));
    crane.push(beam(new THREE.Vector3(12, top - 4, 3), new THREE.Vector3(14, 0.5, 5), 0.2, '#8a4428'));
    for (let k = 0; k < 5; k++) crane.push(ico(0.6 + R() * 0.5, '#4f8a3c', { x: (R() - 0.5) * 2, y: top + 2.2, z: (R() - 0.5) * 2 }, 0, 0.15));
    for (const g of crane) parts.push(g.applyMatrix4(m));
    obstacles.push({ x, z, r: 2.4 }, { x: x + 13, z: z - 2, r: 1.2 });
  }

  // --- Wrack ---
  {
    const hull = new THREE.Mesh(hullGeometry({ L: 14, B: 5, keel: -1.5, sheerMid: 1.1 }),
      addWorldFX(new THREE.MeshStandardMaterial({ map: hullTexture('#555', 8, true), vertexColors: false, roughness: 0.95, side: THREE.DoubleSide })));
    hull.position.set(WRECK.x, -0.35, WRECK.z);
    hull.rotation.set(-0.1, WRECK.heading, 0.36, 'YXZ');
    hull.castShadow = true;
    group.add(hull);
    const fx = Math.sin(WRECK.heading), fz = Math.cos(WRECK.heading);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(WRECK.x, -0.35, WRECK.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, WRECK.heading, 0.36, 'YXZ')), new THREE.Vector3(1, 1, 1));
    const det = [
      cyl(0.15, 0.2, 5.5, 7, '#4e3b2a', { y: 2.5, z: 0.5, rx: 0.15 }),
      beam(new THREE.Vector3(0, 4.6, 0.8), new THREE.Vector3(1.8, 3.2, 2.5), 0.08, '#4e3b2a'),
      box(3.0, 0.15, 5, '#5a4634', { y: 0.7, z: -1, rz: 0.1 }, 0.15),
      ico(0.7, '#4f7a3a', { x: 1, y: 1.0, z: 3 }, 0, 0.2),
      ico(0.5, '#5e8a45', { x: -0.8, y: 0.9, z: -3 }, 0, 0.2),
    ];
    for (const g of det) parts.push(g.applyMatrix4(m));
    for (const k of [-4.5, 0, 4.5]) obstacles.push({ x: WRECK.x + fx * k, z: WRECK.z + fz * k, r: 1.3 });
  }

  // --- Leuchtturm ---
  const lh = LIGHTHOUSE;
  const lhBase = hm.heightAt(lh.x, lh.z) - 0.3;
  const lampY = lhBase + 17.2;
  {
    const bands = ['#f2ede4', '#c6403a', '#f2ede4', '#c6403a', '#f2ede4'];
    const H = 15, r0 = 2.3, r1 = 1.5;
    for (let i = 0; i < bands.length; i++) {
      const y0 = (i / bands.length) * H, y1 = ((i + 1) / bands.length) * H;
      const ra = r0 + (r1 - r0) * (y0 / H), rb = r0 + (r1 - r0) * (y1 / H);
      parts.push(cyl(rb, ra, y1 - y0, 14, bands[i], { x: lh.x, y: lhBase + (y0 + y1) / 2, z: lh.z }, 0.02));
    }
    parts.push(cyl(2.6, 2.6, 0.9, 14, '#9c9282', { x: lh.x, y: lhBase + 0.2, z: lh.z }));
    parts.push(cyl(2.2, 2.0, 0.35, 14, '#2b2e33', { x: lh.x, y: lhBase + H + 0.15, z: lh.z }));
    const rail = paint(new THREE.TorusGeometry(2.1, 0.05, 4, 24), '#2b2e33', 0);
    rail.rotateX(Math.PI / 2);
    rail.translate(lh.x, lhBase + H + 0.95, lh.z);
    parts.push(rail);
    parts.push(cyl(1.2, 1.2, 0.25, 12, '#2b2e33', { x: lh.x, y: lampY + 1.0, z: lh.z }));
    parts.push(place3(new THREE.ConeGeometry(1.35, 1.3, 12), '#c6403a', lh.x, lampY + 1.75, lh.z));
    parts.push(ico(0.25, '#2b2e33', { x: lh.x, y: lampY + 2.5, z: lh.z }));
    // Wärterhaus
    const hx = lh.x + 4.2, hz = lh.z + 2.5, hb = hm.heightAt(hx, hz);
    parts.push(box(3.6, 2.6, 3.0, '#f2ede4', { x: hx, y: hb + 1.1, z: hz, ry: 0.3 }, 0.03));
    parts.push(cyl(2.4, 2.4, 3.6, 3, '#c6403a', { x: hx, y: hb + 3.0, z: hz, rx: -Math.PI / 2, ry: 0.3 + Math.PI / 2 }, 0.03));
  }
  const glassMat = new THREE.MeshBasicMaterial({ color: '#fff2c8' });
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 1.5, 12), glassMat);
  glass.position.set(lh.x, lampY + 0.1, lh.z);
  group.add(glass);

  // Lichtkegel
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uI: { value: 0 } },
    vertexShader: /* glsl */ `
      varying float vAlong; varying vec3 vN; varying vec3 vV;
      void main(){
        vAlong = position.x / 70.0;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uI;
      varying float vAlong; varying vec3 vN; varying vec3 vV;
      void main(){
        float edge = pow(max(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0), 1.6);
        float a = pow(1.0 - clamp(vAlong, 0.0, 1.0), 2.2) * (0.35 + edge * 0.65) * uI;
        gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * a, a);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const beamPivot = new THREE.Group();
  beamPivot.position.set(lh.x, lampY + 0.1, lh.z);
  for (const s of [0, Math.PI]) {
    const cone = new THREE.ConeGeometry(5.5, 70, 24, 1, true);
    cone.translate(0, -35, 0);
    cone.rotateZ(Math.PI / 2);
    cone.rotateZ(-0.06);
    const mesh = new THREE.Mesh(cone, beamMat);
    mesh.rotation.y = s;
    mesh.renderOrder = 30;
    beamPivot.add(mesh);
  }
  group.add(beamPivot);
  const lampLight = new THREE.PointLight('#ffd9a0', 0, 40, 1.5);
  lampLight.position.set(lh.x, lampY, lh.z);
  group.add(lampLight);

  const land = new THREE.Mesh(merge(parts), flatMat());
  land.castShadow = true;
  land.receiveShadow = true;
  group.add(land);

  const update = (t: number, lamps: number) => {
    const ang = t * 0.55;
    beamPivot.rotation.y = -ang;
    beamMat.uniforms.uI.value = lamps * 0.2;
    const k = 0.7 + lamps * 7;
    glassMat.color.setRGB(1 * k, 0.92 * k, 0.72 * k);
    lampLight.intensity = lamps * 24;
    // Richtung des Lichtkegels für den Wasser-Shader (x/z-Ebene)
    U.uLighthouse.value.set(lh.x, lh.z, ang, lamps);
  };
  return { group, obstacles, update };
}

function place3(geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number) {
  const g = paint(geo, color, 0.04);
  g.translate(x, y, z);
  return g;
}

function merge2(list: THREE.BufferGeometry[]) {
  // Türme behalten UVs (für die Fenstertextur)
  const out = new THREE.BufferGeometry();
  let n = 0;
  for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of list) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array as Float32Array, o * 3);
    nor.set(g.attributes.normal.array as Float32Array, o * 3);
    uv.set(g.attributes.uv.array as Float32Array, o * 2);
    col.set(g.attributes.color.array as Float32Array, o * 3);
    o += c;
  }
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
