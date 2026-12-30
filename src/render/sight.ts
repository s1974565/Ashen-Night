// What the camera can see, for instanced things that are culled by hand.
import type { Position } from './types.ts';
import type * as Three from 'three';
import { Frustum, Matrix4, Sphere } from 'three';
import { VISUALS } from '../config/index.ts';

export type Sight = ReturnType<typeof createSight>;

const { viewMargin, face: { spread, near, most } } = VISUALS;

/** {aim(camera) after it moved, sees(x, y, z, r): is any of that ball in view, seesBody(pose, tall): any of a body, or of its shadow, that stands `tall` over the place of its pose, inFace(x, y, z, r, h): is the eye in or right at a body r wide and h high} in three.js space. */
export function createSight() {
  const eye = { x: 0, y: 0, z: 0 }, frustum = new Frustum(), matrix = new Matrix4(), ball = new Sphere();
  function sees(posX: number, posY: number, posZ: number, radius: number) {
    ball.center.set(posX, posY, posZ);
    ball.radius = radius;
    return frustum.intersectsSphere(ball);
  }
  return {
    aim(camera: Three.Camera) {
      ({ x: eye.x, y: eye.y, z: eye.z } = camera.position);
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    },
    inFace: (
      posX: number, posY: number, posZ: number, radius: number, height: number
    ) => radius <= most && posY < eye.y + near && posY + height > eye.y - near && Math.hypot(posX - eye.x, posZ - eye.z) < radius * spread + near,
    sees,
    seesBody: ({ x: posX, y: posY, z: posZ }: Position, tall: number) => sees(posX, posY + tall / 2, posZ, tall + viewMargin),
  };
}
