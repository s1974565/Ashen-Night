// Echo as it sits on the player's own machine (echoshape.js), looking along −Z like everything in first person.
import * as THREE from 'three';
import { ECHO } from '../../config/index.js';
import { ball, collect } from '../../models/kit.js';
import { BALLS, LIGHTS, LIMBS } from '../echoshape.js';
import { ARM, friendly } from './paint.js';

const SMOOTH = 1; // it is seen from close up on every quality

export function* buildEchoModel() {
  const model = yield* collect(friendly(ARM), SMOOTH, (k) => {
    for (const [at, scale, color, roll] of BALLS) k.body(ball(0.5, 1), { at, scale, rot: [roll, 0, 0], m: 'plate', color });
    for (const [from, to, thick, color] of LIMBS) k.strut('body', from, to, thick / 2, { taper: 1, m: 'joint', color });
    for (const [at, scale] of LIGHTS) k.glow(ball(0.5, 1), { at, scale, color: 0xffffff, gain: 1 });
  }).build();
  const place = new THREE.Matrix4().makeRotationY(Math.PI / 2).scale(new THREE.Vector3().setScalar(ECHO.span / 10));
  for (const layer of [model.body, model.glow]) layer.applyMatrix4(place);
  return model;
}
