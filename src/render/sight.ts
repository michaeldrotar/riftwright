import * as THREE from 'three';

/** Knows what the camera sees, so models that are neither in the picture nor throw a shadow into it can be left out. */
export class Sight {
  private view = new THREE.Frustum(); private planes = new Float64Array(24); private m = new THREE.Matrix4(); private sx = 0; private sz = 0; private floor = 0;
  /** `sun` is where the light comes from. `floor` is the height of the lowest ground a shadow can fall on. */
  look(cam: THREE.Camera, sun: THREE.Vector3, floor: number) { this.view.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); this.view.planes.forEach(({ normal: n, constant: c }, i) => this.planes.set([n.x, n.y, n.z, c], i * 4)); this.sx = -sun.x / sun.y; this.sz = -sun.z / sun.y; this.floor = floor; }
  /** Whether any of a ball, or of the shadow behind it, is in the picture. Says yes when in doubt. */
  sees(x: number, y: number, z: number, r: number) {
    const drop = Math.max(0, y + r - this.floor), x2 = x + this.sx * drop, y2 = y - drop, z2 = z + this.sz * drop;
    const q = this.planes; for (let i = 0; i < 24; i += 4) { const a = q[i], b = q[i + 1], c = q[i + 2], far = -r - q[i + 3]; if (a * x + b * y + c * z < far && a * x2 + b * y2 + c * z2 < far) return false; } return true;
  }
}
