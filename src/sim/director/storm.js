// Storm weather: telegraphed lightning that goes for tall things and the player's surroundings.
import { FAIRNESS, STORM } from '../../config/index.js';
import { TAU, clamp } from '../../core/math.js';
import { addHazard } from '../hazards.js';
import { obstaclesNear } from '../terrain.js';

/** Lightning goes for the tallest thing near where it was going to land. */
function tallestNear(world, x, y) {
  let best = null;
  obstaclesNear(world.map, x, y, STORM.tallSnap, (o) => {
    if (o.height >= STORM.tallMin && (!best || o.height > best.height)) best = o;
  });
  return best;
}

function lightningPoint(world) {
  const p = world.player, rng = world.rng, { w, h } = world.arena;
  let x, y;
  if (rng.chance(STORM.nearPlayer)) {
    const a = rng.next() * TAU, r = rng.range(...STORM.ring);
    x = clamp(p.x + Math.cos(a) * r, 0, w);
    y = clamp(p.y + Math.sin(a) * r, 0, h);
  } else {
    x = rng.range(0, w);
    y = rng.range(0, h);
  }
  const o = tallestNear(world, x, y);
  return o ? [o.x, o.y] : [x, y];
}

/** Every few seconds a bolt is telegraphed (crackle, red circle), then lands on that spot. */
export function updateStorm(world, dt) {
  const wx = world.map.weather;
  if (wx?.kind !== 'storm') return;
  const intensity = Math.max(0.3, wx.intensity ?? 1);
  world.stormT -= dt;
  if (world.stormT > 0) return;
  world.stormT = world.rng.range(...STORM.every) / intensity;
  const [x, y] = lightningPoint(world);
  const hz = addHazard(world, { kind: 'circle', x, y, r: STORM.radius, t: Math.max(FAIRNESS.minTelegraph, STORM.warn),
    damage: 0, visualOnly: true, source: 'lightning', big: true });
  world.events.emit('lightning', { x, y, phase: 'warn', t: hz.total, r: STORM.radius });
  world.pendingBlasts.push({ kind: 'lightning', t: hz.total, x, y, radius: STORM.radius, damage: STORM.damage, ap: STORM.ap, knock: STORM.knock });
}
