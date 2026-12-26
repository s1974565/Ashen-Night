// What the camera can see, for instanced things that are culled by hand.
import { Frustum, Matrix4, Sphere } from 'three';

/** {aim(camera) after it moved, sees(x, y, z, r): is any of that ball in view} in three.js space. */
export function createSight() {
  const frustum = new Frustum(), matrix = new Matrix4(), ball = new Sphere();
  return {
    aim(camera) {
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    },
    sees(x, y, z, r) {
      ball.center.set(x, y, z);
      ball.radius = r;
      return frustum.intersectsSphere(ball);
    },
  };
}
