import * as THREE from 'three';

/** Knows what the camera sees, so models that are neither in the picture nor throw a shadow into it can be left out. */
export class Sight {
  private view = new THREE.Frustum(); private m = new THREE.Matrix4(); private sx = 0; private sz = 0; private floor = 0;
  /** `sun` is where the light comes from. `floor` is the height of the lowest ground a shadow can fall on. */
  look(cam: THREE.Camera, sun: THREE.Vector3, floor: number) { this.view.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); this.sx = -sun.x / sun.y; this.sz = -sun.z / sun.y; this.floor = floor; }
  /** Whether any of a ball, or of the shadow behind it, is in the picture. Says yes when in doubt. */
  sees(x: number, y: number, z: number, r: number) {
    const drop = Math.max(0, y + r - this.floor), x2 = x + this.sx * drop, y2 = y - drop, z2 = z + this.sz * drop;
    for (const { normal: n, constant: c } of this.view.planes) if (Math.max(n.x * x + n.y * y + n.z * z, n.x * x2 + n.y * y2 + n.z * z2) + c < -r) return false; return true;
  }
}
