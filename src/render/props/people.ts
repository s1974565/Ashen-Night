import * as swatch from '../../theme/materials.ts';
import type { World, Person } from '../../sim/types.ts';
import type { ModelEnv } from './model.ts';
import type { Crowd } from './figure.ts';
// The people on the field whom one can lose (world.people, sim/people.ts): instanced figures that work, carry, wait, run and fall. Near ones have limbs and faces, those farther off are a few boxes.
// Whoever is dead lies where they fell, and nothing more of it shows. What somebody had in hand lies where they dropped it.
import { PEOPLE, WORKS_LOOK } from '../../config/index.ts';
import { clamp, dist2 } from '../../core/math.ts';
import { crowdOf, figure, plainFigure, showCrowd } from './figure.ts';

const NEAR = 460, NEAR_MOST = 200, FALL = 0.55, STRIDE = 3.1, DROPPED = 120;
const HANDS_UP = 5, SPRINT = 6, HEAD_HELD = 7, CROUCH = 8;

/** How far somebody who has tripped lies on the ground, 0..1: down at once, up again more slowly. */
const lying = (person: Person) => clamp(person.trip / 0.55, 0, 1);

/** Their per-frame update (world), or null where a night has none. */
export function buildPeople({ ctx, parent }: ModelEnv, world: World) {
  if (!world.people) return null;
  const { THREE } = ctx, helmet = world.works ? WORKS_LOOK.helmet : 0, color = new THREE.Color();
  const near = crowdOf(ctx, parent, figure(THREE, helmet), NEAR_MOST), far = crowdOf(ctx, parent, plainFigure(THREE, false, helmet), PEOPLE.most);
  const dropped = crowdOf(ctx, parent, plainFigure(THREE, true), DROPPED), hold = new WeakMap<Person, number>(); // what lies where it fell from somebody's hands; who has what in hand
  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion(), tilt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(0, 0, 1), at = new THREE.Vector3(), size = new THREE.Vector3();

  /** Tools and loads fall where somebody takes fright. */
  function drop(person: Person, index: number) {
    const calm = person.state === 'work' || person.state === 'haul' || person.state === 'back', held = hold.get(person);
    if (calm) hold.set(person, person.pose === 1 || person.pose > 2 ? person.pose : 0);
    if (calm || !held) return;
    hold.set(person, 0);
    if (dropped.n >= DROPPED) return;
    const offset = dropped.n++, localSide = held === 1 ? 1 : 0.55, posX = person.x + Math.cos(person.face + 1) * 5, posY = person.y + Math.sin(person.face + 1) * 5;
    dropped.mesh.setMatrixAt(offset, matrix.compose(at.set(posX, ctx.heightAt(posX, posY), posY), rotation.setFromAxisAngle(up, index * 2.4), size.setScalar(localSide)));
    dropped.mesh.setColorAt(offset, color.set(held === 1 ? swatch.umber547 : swatch.flame539));
    showCrowd(dropped);
  }

  /** What its hands and its back do. */
  function poseOf(person: Person, index: number) {
    if (person.dead) return 0;
    if (person.state === 'startled') return person.up ? 0 : HEAD_HELD;
    if (person.state === 'run') return person.trip ? HANDS_UP : person.cover?.there ? CROUCH : index % 5 < 2 ? HANDS_UP : SPRINT;
    return person.state === 'work' && !person.v ? person.pose : person.pose === 1 ? 1 : 0;
  }

  function put(into: Crowd, person: Person, index: number, time: number) {
    if (into.n >= into.most) return;
    const offset = into.n++, down = person.dead ? clamp((time - person.fell) / FALL, 0, 1) ** 2 : 0, idle = !person.v && !person.dead && person.state !== 'startled' && person.state !== 'run', flat = person.dead ? 0 : lying(person);
    rotation.setFromAxisAngle(up, -(person.dead ? person.fellA : person.face + (idle && !person.pose ? Math.sin(time * 0.5 + index) * 0.3 : 0)));
    if (down) rotation.multiply(tilt.setFromAxisAngle(side, -down * 1.5));
    if (flat) rotation.multiply(tilt.setFromAxisAngle(side, -flat * 1.35));
    into.mesh.setMatrixAt(
      offset,
      matrix.compose(at.set(person.x, ctx.heightAt(person.x, person.y) + (down + flat) * 1.8 + (person.up || 0), person.y), rotation, size.setScalar(person.tall))
    );
    into.mesh.setColorAt(offset, color.set(person.coat));
    const busy = person.state === 'work' && person.pose > 1, pose = poseOf(person, index), still = person.state === 'startled' || person.trip || person.cover?.there;
    into.gait.setXYZ(
      offset,
      person.dead ? index : still ? time * (person.trip ? 9 : 5) + index * 1.7 : busy ? time * (person.pose === 3 ? 6.5 + (index % 5) * 0.4 : 1.6) + index * 1.7 : person.step / STRIDE,
      person.dead ? 0.35 : clamp(person.v / 24, 0, 1.75) * 0.62, pose
    );
  }

  return ({ people, player, time }: World) => {
    near.n = far.n = 0;
    people?.list.forEach((person, index) => {
      drop(person, index);
      if (person.state === 'gone' || person.state === 'aboard') return;
      const close = near.n < near.most && dist2(person.x, person.y, player.x, player.y) < NEAR * NEAR;
      put(close ? near : far, person, index, time);
    });
    showCrowd(near);
    showCrowd(far);
  };
}
