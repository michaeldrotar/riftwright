import { expect, it } from 'vitest';
import * as THREE from 'three';
import { Sight } from '../src/render/sight';

it('sees what is in the picture or throws a shadow into it, and nothing else', () => {
  const cam = new THREE.PerspectiveCamera(40, 1, 1, 200); cam.position.set(0, 30, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  const s = new Sight(); s.look(cam, new THREE.Vector3(1, 1, 0), 0); // The ground shows to about 11 each way, and shadows fall towards -x.
  expect(s.sees(0, 0, 0, 1)).toBe(true);
  expect(s.sees(11.5, 0, 0, 1)).toBe(true); expect(s.sees(20, 0, 0, 1)).toBe(false); expect(s.sees(-20, 0, 0, 1)).toBe(false);
  expect(s.sees(20, 14, 0, 1)).toBe(true); expect(s.sees(-20, 14, 0, 1)).toBe(false); expect(s.sees(0, 14, 20, 1)).toBe(false);
});
