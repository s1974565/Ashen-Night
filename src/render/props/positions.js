// The old positions of the canyon (world.positions): the box with the switch, a mast with a floodlight at every gun and a few over the yard. Dark while they sleep and under ash; each light comes on as what stands
// there wakes. The lamp at a gun says what is left of its rounds: green, amber once they run low, out when it has none.
import { ALLIES, POSITIONS } from '../../config/index.js';
import { ashHeap } from './drifts.js';
import { buildModel } from './model.js';
import { HALF_PI } from './parts.js';

const MAST = 34, OUT = 13, WHITE = 0xfff0cc, TOP = { light: 25, turret: 36 }, LAMPS = { full: 0x59ff9a, low: 0xffa21c };

/** The box, its front toward +Z: a steel cabinet on a block, a door half open on its switches, cables into the ground. Ash lies on it. */
export function powerbox(b, L, T, H) {
  b.box('concrete', 0, -6, 0, L * 2 + 8, 8, T * 2 + 8, { tint: 0xb4b0a6 });
  b.box('metal', 0, 2, 0, L * 2, H - 4, T * 2, { tint: 0x6d7a6a });
  b.box('metalDark', 0, H - 2, 0, L * 2 + 3, 1.6, T * 2 + 3);
  b.box('hazard', 0, 3, T + 0.3, L * 2 - 1, 2.4, 0.4, { cast: false });
  b.box('charred', -L * 0.45, 6, T + 0.2, L * 0.9, H - 10, 0.4, { cast: false });
  for (let i = 0; i < 3; i++) b.box('metalLight', -L * 0.45, 7.5 + i * 2.6, T + 0.7, L * 0.6, 1.2, 0.8, { cast: false });
  b.box('metal', -L - 1.5, 5, T + 4, 0.8, H - 8, 8, { ry: 0.3, tint: 0x6d7a6a });
  b.cyl('metalDark', L * 0.5, 9, T + 0.8, 3, 1.2, { rx: HALF_PI });
  b.beam('hazard', L * 0.5, 10, T + 1.6, L * 0.5 + 2.6, 14, T + 3, 1.2, { cast: false });
  for (const s of [-1, 1]) b.beam('rubber', s * L * 0.6, 6, -T, s * (L + 12), 0, -T - 16, 1.6, { cast: false });
}

/** A mast beside gun g, its lamp turned outward with the gun. In the frame of the gun: +X the way it faces. */
function mast(b, up) {
  b.beam('metalDark', -OUT, 0, OUT, -OUT, up + MAST, OUT, 1.8);
  b.beam('metalLight', -OUT, up + MAST - 2, OUT, -OUT + 7, up + MAST + 1, OUT, 1.2, { cast: false });
  b.box('metalDark', -OUT + 8, up + MAST - 1, OUT, 4, 5, 9, { rz: -0.4 });
  b.box('metalDark', -OUT, up + 15, OUT, 3.4, 5, 3.4, { cast: false });
}

function flood(b, up) {
  b.box('headlight', -OUT + 10.4, up + MAST - 1.4, OUT, 0.8, 3.6, 7.6, { rz: -0.4, cast: false });
  b.halo(-OUT + 12, up + MAST + 1, OUT, 30, WHITE, 0.85);
  b.coneTo(-OUT + 11, up + MAST, OUT, 150, 0, OUT, 46);
}

function lamp(b, up, color) {
  b.add('lamp', b.U.ball6, -OUT, up + 21.5, OUT, 4, 4, 4, { cast: false, tint: color });
  b.halo(-OUT, up + 21.5, OUT, 20, color, 0.95);
}

/** Per-frame update (world, time, lights), or null on nights without. */
export function* buildPositions(env, haloed, world) {
  const { ctx, parent } = env, { THREE } = ctx, { positions } = world;
  if (!positions) return null;
  const put = function* (x, y, aim, fn, visible = false) {
    const root = new THREE.Group();
    root.add(haloed(yield* buildModel(env, 0, 0, fn)));
    root.position.set(x, ctx.heightAt(x, y), y);
    root.rotation.y = -aim;
    root.visible = visible;
    parent.add(root);
    return root;
  };
  const guns = [], boxes = [], covered = []; // covered: the ash on what has not moved for years
  for (const pos of positions) {
    for (const c of pos.crew) covered.push({ one: c, ash: yield* put(c.x, c.y, c.face, (b) => ashHeap(b, 0, ALLIES[c.type].height - 3, 0, 15, 6), true) });
    const { x, y } = pos.box;
    boxes.push({ pos, off: yield* put(x, y, 0, (b) => b.halo(5, 16, 7, 10, 0xff3a28, 0.7), true), on: yield* put(x, y, 0, (b) => { b.halo(5, 16, 7, 14, LAMPS.full, 0.9); }) });
    for (const g of pos.guns) {
      covered.push({ one: g, ash: yield* put(g.x, g.y, g.aim, (b) => { ashHeap(b, -4, g.up + TOP[g.kind], 0, 20, 7); ashHeap(b, 2, g.up, 8, 26, 6); }, true) });
      yield* put(g.x, g.y, g.aim, (b) => mast(b, g.up), true);
      const c = Math.cos(g.aim), s = Math.sin(g.aim), h = ctx.heightAt(g.x, g.y);
      guns.push({
        g, pos, light: { x: g.x + c * 40, y: h + g.up + 24, z: g.y + s * 40, color: WHITE, intensity: 1.6, distance: 1.6 },
        flood: yield* put(g.x, g.y, g.aim, (b) => flood(b, g.up)),
        full: yield* put(g.x, g.y, g.aim, (b) => lamp(b, g.up, LAMPS.full)), low: yield* put(g.x, g.y, g.aim, (b) => lamp(b, g.up, LAMPS.low)),
      });
    }
  }
  return (w, time, lights) => {
    for (const { one, ash } of covered) ash.visible = !one.awake;
    for (const { pos, off, on } of boxes) {
      on.visible = pos.state !== 'asleep';
      off.visible = !on.visible && time % 2.4 < 0.25; // the last of its battery
    }
    for (const { g, flood: beam, full, low, light } of guns) {
      const s = g.gun, lit = !!s && !s.dead && !s.empty, short = lit && s.ammo < s.maxAmmo * POSITIONS.low;
      beam.visible = lit;
      full.visible = lit && !short;
      low.visible = short;
      if (lit) lights.push(light);
    }
  };
}
