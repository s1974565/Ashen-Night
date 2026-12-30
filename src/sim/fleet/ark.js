// The gun of the ark (world.fleet.ark): one shot after a long while, kilometres beyond the horizon. Nobody near is ever hurt by it, but the front of its blast sweeps those away who are still far out on the plain.
// world.fleet.fronts: [{x, y, t: s since the blast}]. Event: arkShot {x, y, r, delay, first (the first of the night)}; its blast is an `explosion` of source 'ark'.
import { ARMADA, ENEMIES } from '../../config/index.js';
import { dist2 } from '../../core/math.js';
import { damageEnemy, explode, sweepTide } from '../combat.js';

const { ark: ARK } = ARMADA, FIELD = 12000, LATEST = (ARK.far[1] + FIELD) / ARK.front; // FIELD: units, wider than all there is of it

/** Its next mark: the gun is laid on it in time (core/ark.js laidBy). */
export function markNext({ rng, arena: { w } }, { ark, line }) {
  const a = ARK.bearings[ark.shots % ARK.bearings.length] + rng.range(-1, 1) * ARK.stray, far = rng.range(...ARK.far);
  Object.assign(ark, { was: ark.mark, mark: { x: w / 2 + Math.sin(a) * far, y: line - Math.cos(a) * far } });
}

export function fireArk(world, fleet, dt) {
  const { ark, rounds } = fleet;
  ark.t -= dt;
  if (ark.t > 0) return;
  ark.t += ARK.every;
  const { x, y } = ark.mark, first = !ark.shots++;
  markNext(world, fleet);
  rounds.push({ x, y, t: ARK.delay, kind: 'ark' });
  world.events.emit('arkShot', { x, y, r: ARK.r, delay: ARK.delay, first });
}

export function landArk(world, x, y) {
  explode(world, x, y, ARK.r, ARK.damage, { source: 'ark' });
  world.fleet.fronts.push({ x, y, t: 0 });
}

/** The fronts run over the plain. */
export function runFronts(world, { fronts, line }, dt) {
  for (const f of fronts) {
    f.t += dt;
    const r2 = (f.t * ARK.front) ** 2, hit = (x, y) => line - y > ARK.spares && dist2(x, y, f.x, f.y) < r2;
    if (f.t * ARK.front < ARK.far[0] - FIELD) continue; // nobody is out there
    sweepTide(world, hit);
    for (const e of world.bigEnemies) if (!e.dead && ENEMIES[e.type].boss && hit(e.x, e.y) && !(f.met ??= new Set()).has(e)) { f.met.add(e); damageEnemy(world, e, ENEMIES[e.type].hp * ARK.giants); }
  }
  if (fronts[0]?.t > LATEST) fronts.shift();
}
