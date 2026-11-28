// Regen und Blitze für den Sturm. Der Regen läuft komplett im Shader: feste Tropfen, die um die Kamera "gewickelt" werden.
import * as THREE from 'three';

const BOX = new THREE.Vector3(150, 55, 150);

export class Rain {
  readonly group = new THREE.Group();
  private mat: THREE.ShaderMaterial;
  private bolt: THREE.LineSegments;
  private boltT = 0;
  amount = 0;

  constructor(n = 2400) {
    const base = new Float32Array(n * 2 * 3);
    const end = new Float32Array(n * 2);
    const speed = new Float32Array(n * 2);
    const seed = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = Math.random() * BOX.x, y = Math.random() * BOX.y, z = Math.random() * BOX.z;
      const sp = 38 + Math.random() * 18, sd = Math.random();
      for (let e = 0; e < 2; e++) {
        const j = i * 2 + e;
        base.set([x, y, z], j * 3);
        end[j] = e; speed[j] = sp; seed[j] = sd;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(base, 3));
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    g.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uFocus: { value: new THREE.Vector3() }, uT: { value: 0 }, uAmt: { value: 0 }, uBox: { value: BOX }, uWind: { value: new THREE.Vector2(0.35, 0.18) } },
      vertexShader: /* glsl */ `
        attribute float aEnd; attribute float aSpeed; attribute float aSeed;
        uniform vec3 uFocus; uniform float uT; uniform float uAmt; uniform vec3 uBox; uniform vec2 uWind;
        varying float vA;
        void main(){
          vec3 p = position;
          p.y = mod(position.y - uT * aSpeed, uBox.y);
          vec2 drift = uWind * (uBox.y - p.y);
          p.xz = mod(position.xz + drift - uFocus.xz, uBox.xz) - uBox.xz * 0.5 + uFocus.xz;
          vec3 dir = normalize(vec3(uWind.x, -1.0, uWind.y));
          p -= dir * aEnd * 1.9;
          vA = step(aSeed, uAmt) * (1.0 - smoothstep(uBox.y * 0.7, uBox.y, p.y)) * (0.35 + 0.4 * aEnd);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main(){
          if (vA < 0.01) discard;
          gl_FragColor = vec4(vec3(0.78, 0.86, 0.95), vA * 0.55);
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false,
    });
    const lines = new THREE.LineSegments(g, this.mat);
    lines.frustumCulled = false;
    lines.renderOrder = 30;
    this.group.add(lines);

    // Blitz: gezackte Linie vom Himmel ins Meer
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 3), 3));
    this.bolt = new THREE.LineSegments(bg, new THREE.LineBasicMaterial({ color: '#e8f0ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.bolt.frustumCulled = false;
    this.bolt.renderOrder = 31;
    this.group.add(this.bolt);
  }

  /** Blitz an einer Stelle einschlagen lassen */
  strike(x: number, z: number) {
    const arr = this.bolt.geometry.attributes.position.array as Float32Array;
    let px = x + (Math.random() - 0.5) * 20, py = 90, pz = z + (Math.random() - 0.5) * 20;
    let i = 0;
    const seg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
      if (i >= 62) return;
      arr.set([ax, ay, az, bx, by, bz], i * 3); i += 2;
    };
    while (py > 0 && i < 50) {
      const ny = Math.max(0, py - 8 - Math.random() * 10);
      const nx = px + (x - px) * 0.25 + (Math.random() - 0.5) * 9, nz = pz + (z - pz) * 0.25 + (Math.random() - 0.5) * 9;
      seg(px, py, pz, nx, ny, nz);
      // kleine Verästelung
      if (Math.random() < 0.35) seg(nx, ny, nz, nx + (Math.random() - 0.5) * 14, ny - 6 - Math.random() * 6, nz + (Math.random() - 0.5) * 14);
      px = nx; py = ny; pz = nz;
    }
    for (let k = i; k < 64; k++) arr.set([0, -999, 0], k * 3);
    this.bolt.geometry.attributes.position.needsUpdate = true;
    this.boltT = 0.28;
  }

  update(dt: number, t: number, focus: THREE.Vector3) {
    this.mat.uniforms.uT.value = t;
    this.mat.uniforms.uAmt.value = this.amount;
    this.mat.uniforms.uFocus.value.copy(focus);
    this.group.visible = this.amount > 0.01 || this.boltT > 0;
    this.boltT = Math.max(0, this.boltT - dt);
    const m = this.bolt.material as THREE.LineBasicMaterial;
    m.opacity = this.boltT > 0 ? (this.boltT > 0.2 || (this.boltT > 0.08 && this.boltT < 0.13) ? 1 : 0.25) : 0;
  }
}
