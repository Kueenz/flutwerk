// Kamera schräg von oben, folgt dem Schiff. Mausrad = Zoom, Q/E oder rechte Maustaste = drehen.
import * as THREE from 'three';
import { clamp, lerp } from '../config';

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  readonly target = new THREE.Vector3();
  dist = 70;
  distGoal = 70;
  yaw = 0;
  yawGoal = 0;
  pitch = THREE.MathUtils.degToRad(54);
  readonly minDist = 42;
  readonly maxDist = 150;
  zoomSpeed = 6;
  /** grosse Schiffe: Kamera rückt mit (Faktor auf den Abstand) */
  size = 1;
  get viewDist() { return this.dist * this.size; }
  private shakeAmt = 0;
  shake(a: number) { this.shakeAmt = Math.min(1.2, this.shakeAmt + a); }

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(38, aspect, 1, 1400);
  }

  zoom(delta: number) {
    this.distGoal = clamp(this.distGoal * Math.exp(delta), this.minDist, this.maxDist);
  }

  rotate(delta: number) {
    this.yawGoal += delta;
  }

  update(dt: number, follow: THREE.Vector3, snap = false) {
    const k = snap ? 1 : 1 - Math.exp(-dt * 2.6);
    this.target.lerp(follow, k);
    this.dist = lerp(this.dist, this.distGoal, 1 - Math.exp(-dt * this.zoomSpeed));
    this.yaw = lerp(this.yaw, this.yawGoal, snap ? 1 : 1 - Math.exp(-dt * 6));
    const d = this.viewDist;
    const pitch = this.pitch + (d - 78) * 0.0016;
    const off = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(this.yaw) * Math.cos(pitch)).multiplyScalar(d);
    this.camera.position.copy(this.target).add(off);
    this.camera.lookAt(this.target.x, this.target.y + 1, this.target.z);
    // Wackeln bei Treffern und Kanonenschüssen
    if (this.shakeAmt > 0.001) {
      const k = this.shakeAmt * this.shakeAmt * 0.9;
      this.camera.position.x += (Math.random() - 0.5) * k;
      this.camera.position.y += (Math.random() - 0.5) * k * 0.6;
      this.camera.position.z += (Math.random() - 0.5) * k;
      this.shakeAmt *= Math.exp(-dt * 7);
    }
  }
}
