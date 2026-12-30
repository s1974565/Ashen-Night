// Who came along from the house in the canyon (world.signal, core/echo.js): Echo climbs over the edge of the view and sits on the machine's shoulder, a small light beside the sight, until the carrier takes the player up.
import * as THREE from 'three';
import { ECHO, VISUALS } from '../../config/index.js';
import { climbOf } from '../../core/echo.js';
import { lerp, smoothstep } from '../../core/math.js';
import { buildEchoModel } from '../models.js';
import { speech } from '../props/echo.js';

const { at: AT, from: FROM, over: [SIDE, UP], turn: TURN, glow: GLOW, breath: BREATH, glance: GLANCE } = VISUALS.viewModel.passenger;

/** Step generator: {group (of what hangs on the camera), sync(world, dt), dispose}. */
export function* buildPassenger(mats) {
  const model = yield* buildEchoModel(), light = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }), tint = new THREE.Color(ECHO.tint);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(model.body, mats.body), new THREE.Mesh(model.glow, light));
  group.visible = false;
  let t = 0;
  return {
    group,
    sync({ signal: s, player: p, time }, dt) {
      const way = s && p.mode === 'mech' ? climbOf(s, time) : 0;
      group.visible = way > 0;
      if (!group.visible) return;
      t += dt;
      const k = smoothstep(0, 1, way), side = smoothstep(SIDE, 1, way), steps = way < 1 ? Math.sin(time * ECHO.gait.rate * Math.PI * 2) * ECHO.gait.roll : 0;
      group.position.set(lerp(FROM[0], AT[0], side), lerp(FROM[1], AT[1], smoothstep(0, UP, way)) + Math.sin(t * BREATH.rate) * BREATH.by * k, lerp(FROM[2], AT[2], side));
      group.rotation.set(0, TURN + Math.sin(t * GLANCE.rate) * Math.sin(t * GLANCE.rate * 0.37) * GLANCE.by * k, steps);
      light.color.copy(tint).multiplyScalar(GLOW * speech(s, t, time));
    },
    dispose() {
      model.body.dispose();
      model.glow.dispose();
      light.dispose();
    },
  };
}
