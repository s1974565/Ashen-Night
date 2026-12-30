// The people on the field whom one can lose (world.people, sim/people.js): instanced figures that work, carry, wait, run and fall. Near ones have limbs and faces, those farther off are a few boxes.
// Whoever is dead lies where they fell, and nothing more of it shows. What somebody had in hand lies where they dropped it.
import { PEOPLE, WORKS_LOOK } from '../../config/index.js';
import { clamp, dist2 } from '../../core/math.js';
import { crowdOf, figure, plainFigure, showCrowd } from './figure.js';

const NEAR = 460, NEAR_MOST = 200, FALL = 0.55, STRIDE = 3.1, DROPPED = 120;
const HANDS_UP = 5, SPRINT = 6, HEAD_HELD = 7, CROUCH = 8;

/** How far somebody who has tripped lies on the ground, 0..1: down at once, up again more slowly. */
const lying = (p) => clamp(p.trip / 0.55, 0, 1);

/** Their per-frame update (world), or null where a night has none. */
export function buildPeople({ ctx, parent }, world) {
  if (!world.people) return null;
  const { THREE } = ctx, helmet = world.works ? WORKS_LOOK.helmet : 0, color = new THREE.Color();
  const near = crowdOf(ctx, parent, figure(THREE, helmet), NEAR_MOST), far = crowdOf(ctx, parent, plainFigure(THREE, false, helmet), PEOPLE.most);
  const dropped = crowdOf(ctx, parent, plainFigure(THREE, true), DROPPED), hold = new WeakMap(); // what lies where it fell from somebody's hands; who has what in hand
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), tilt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(0, 0, 1), at = new THREE.Vector3(), size = new THREE.Vector3();

  /** Tools and loads fall where somebody takes fright. */
  function drop(p, i) {
    const calm = p.state === 'work' || p.state === 'haul' || p.state === 'back', held = hold.get(p);
    if (calm) hold.set(p, p.pose === 1 || p.pose > 2 ? p.pose : 0);
    if (calm || !held) return;
    hold.set(p, 0);
    if (dropped.n >= DROPPED) return;
    const k = dropped.n++, s = held === 1 ? 1 : 0.55, x = p.x + Math.cos(p.face + 1) * 5, y = p.y + Math.sin(p.face + 1) * 5;
    dropped.mesh.setMatrixAt(k, m.compose(at.set(x, ctx.heightAt(x, y), y), q.setFromAxisAngle(up, i * 2.4), size.setScalar(s)));
    dropped.mesh.setColorAt(k, color.set(held === 1 ? 0x8a6a42 : 0xb8402c));
    showCrowd(dropped);
  }

  /** What its hands and its back do. */
  function poseOf(p, i) {
    if (p.dead) return 0;
    if (p.state === 'startled') return p.up ? 0 : HEAD_HELD;
    if (p.state === 'run') return p.trip ? HANDS_UP : p.cover?.there ? CROUCH : i % 5 < 2 ? HANDS_UP : SPRINT;
    return p.state === 'work' && !p.v ? p.pose : p.pose === 1 ? 1 : 0;
  }

  function put(into, p, i, t) {
    if (into.n >= into.most) return;
    const k = into.n++, down = p.dead ? clamp((t - p.fell) / FALL, 0, 1) ** 2 : 0, idle = !p.v && !p.dead && p.state !== 'startled' && p.state !== 'run', flat = p.dead ? 0 : lying(p);
    q.setFromAxisAngle(up, -(p.dead ? p.fellA : p.face + (idle && !p.pose ? Math.sin(t * 0.5 + i) * 0.3 : 0)));
    if (down) q.multiply(tilt.setFromAxisAngle(side, -down * 1.5));
    if (flat) q.multiply(tilt.setFromAxisAngle(side, -flat * 1.35));
    into.mesh.setMatrixAt(k, m.compose(at.set(p.x, ctx.heightAt(p.x, p.y) + (down + flat) * 1.8 + (p.up || 0), p.y), q, size.setScalar(p.tall)));
    into.mesh.setColorAt(k, color.set(p.coat));
    const busy = p.state === 'work' && p.pose > 1, pose = poseOf(p, i), still = p.state === 'startled' || p.trip || p.cover?.there;
    into.gait.setXYZ(k, p.dead ? i : still ? t * (p.trip ? 9 : 5) + i * 1.7 : busy ? t * (p.pose === 3 ? 6.5 + (i % 5) * 0.4 : 1.6) + i * 1.7 : p.step / STRIDE, p.dead ? 0.35 : clamp(p.v / 24, 0, 1.75) * 0.62, pose);
  }

  return ({ people, player, time }) => {
    near.n = far.n = 0;
    people.list.forEach((p, i) => { drop(p, i); if (p.state !== 'gone' && p.state !== 'aboard') put(near.n < near.most && dist2(p.x, p.y, player.x, player.y) < NEAR * NEAR ? near : far, p, i, time); });
    showCrowd(near);
    showCrowd(far);
  };
}
