// Who came along from the house in the canyon (world.signal, core/battle/echo.ts): Echo climbs over the edge of the view and sits on the machine's shoulder, a small light beside the sight, until the carrier takes the player up.
import type { World } from '../../sim/types.ts';
import type { UnitMaterials } from './materials.ts';
import * as THREE from 'three';
import { ECHO, VISUALS } from '../../config/index.ts';
import { climbOf } from '../../core/battle/echo.ts';
import { lerp, smoothstep } from '../../core/math.ts';
import { buildEchoModel } from '../models.ts';
import { speech } from '../props/echo.ts';

const { at: AT, from: FROM, over: [SIDE, UP], turn: TURN, glow: GLOW, breath: BREATH, glance: GLANCE } = VISUALS.viewModel.passenger;

/** Step generator: {group (of what hangs on the camera), sync(world, dt), dispose}. */
export function* buildPassenger(mats: UnitMaterials['view']) {
  const model = yield* buildEchoModel(), light = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }), tint = new THREE.Color(ECHO.tint);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(model.body!, mats.body), new THREE.Mesh(model.glow!, light));
  group.visible = false;
  let elapsed = 0;
  return {
    group,
    sync({ signal, player, time }: World, dt: number) {
      const way = signal && player.mode === 'mech' ? climbOf(signal, time) : 0;
      group.visible = way > 0;
      if (!group.visible) return;
      elapsed += dt;
      const gain = smoothstep(0, 1, way), side = smoothstep(SIDE, 1, way), steps = way < 1 ? Math.sin(time * ECHO.gait.rate * Math.PI * 2) * ECHO.gait.roll : 0;
      group.position.set(lerp(FROM[0], AT[0], side), lerp(FROM[1], AT[1], smoothstep(0, UP, way)) + Math.sin(elapsed * BREATH.rate) * BREATH.by * gain, lerp(FROM[2], AT[2], side));
      group.rotation.set(0, TURN + Math.sin(elapsed * GLANCE.rate) * Math.sin(elapsed * GLANCE.rate * 0.37) * GLANCE.by * gain, steps);
      light.color.copy(tint).multiplyScalar(GLOW * speech(signal!,  elapsed, time));
    },
    dispose() {
      model.body!.dispose();
      model.glow!.dispose();
      light.dispose();
    },
  };
}
