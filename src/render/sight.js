// What the camera can see, for instanced things that are culled by hand.
import { Frustum, Matrix4, Sphere } from 'three';
import { VISUALS } from '../config/index.js';

const { viewMargin, face: { spread, near, most } } = VISUALS;

/** {aim(camera) after it moved, sees(x, y, z, r): is any of that ball in view, seesBody(pose, tall): any of a body, or of its shadow, that stands `tall` over the place of its pose, inFace(x, y, z, r, h): is the eye in or right at a body r wide and h high} in three.js space. */
export function createSight() {
  const eye = { x: 0, y: 0, z: 0 }, frustum = new Frustum(), matrix = new Matrix4(), ball = new Sphere();
  function sees(x, y, z, r) {
    ball.center.set(x, y, z);
    ball.radius = r;
    return frustum.intersectsSphere(ball);
  }
  return {
    aim(camera) {
      ({ x: eye.x, y: eye.y, z: eye.z } = camera.position);
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    },
    inFace: (x, y, z, r, h) => r <= most && Math.hypot(x - eye.x, z - eye.z) < r * spread + near && y < eye.y + near && y + h > eye.y - near,
    sees,
    seesBody: ({ x, y, z }, tall) => sees(x, y + tall / 2, z, tall + viewMargin),
  };
}
