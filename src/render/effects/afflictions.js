// What shows on single machines of the swarm: flames on those that burn, flecks of light off shells that the lullaby opened, and the light
// a gun gathers before it fires. One pass over the swarm a frame; what all of them emit together has a ceiling, shared evenly.
import { ENEMIES, FX, STRIKES } from '../../config/index.js';
import { TAU, lerp } from '../../core/math.js';
import { rgb, rand, pick, emits, NO_FLOOR } from './util.js';

const { range, burning: BU, bare: BA, charge: CH } = FX.afflictions;

/** Effects on afflicted machines on the shared toolkit: returns {handlers, draw(world, dt)}. */
export function createAfflictions(fx) {
  const { fireball, spark, streaks, ground, camPos } = fx;
  const C = { fire: rgb(BU.color, BU.gain), glow: rgb(BU.glowColor), bare: rgb(STRIKES.resonance.color) };
  const gather = Object.fromEntries(Object.entries(CH).map(([type, look]) => {
    const { height, burst, aim } = ENEMIES[type];
    return [type, { ...look, c: rgb(look.color), up: height * burst.muzzle, aim }];
  }));
  let aflame = 0, open = 0; // how many burned and stood open in the last frame

  /** Chance of each of n machines to emit in this frame. */
  const share = ({ each, most }, n, dt) => Math.min(each, most / Math.max(1, n)) * fx.em * dt;

  function flame(e, y, { radius, height }) {
    const s = Math.max(BU.least, radius), a = Math.random() * TAU, d = Math.random() * radius * 0.7;
    const x = e.x + Math.cos(a) * d, z = e.y + Math.sin(a) * d, h = y + height * pick(BU.up);
    fireball(x, h, z, e.vx * BU.carry, BU.rise, e.vy * BU.carry, C.fire, rand(0.8, 1.2),
      s * BU.size[0], s * BU.size[1] * rand(0.7, 1.2), pick(BU.life), BU.rise, 1, 0, NO_FLOOR, 0.8);
    if (Math.random() < BU.sparks) spark(x, h, z, rand(-20, 20), rand(50, 110), rand(-20, 20),
      C.fire, 1.4, rand(0.4, 0.9), 0.7, 0.3, -20, 1, 0.04, NO_FLOOR);
  }

  function fleck(e, y, { radius, height }) {
    const a = Math.random() * TAU, ca = Math.cos(a), sa = Math.sin(a), v = pick(BA.speed);
    spark(e.x + ca * radius, y + height * rand(0.4, 1), e.y + sa * radius, ca * v, v, sa * v, C.bare, BA.gain, pick(BA.life),
      BA.width, BA.width * 0.3, 0, 1, 0.06, NO_FLOOR);
  }

  /** Light gathering at a gun's mouth, k 0 → 1 until it fires. */
  function gathering(e, y, G, k, dt) {
    streaks.glow(e.x, y + G.up, e.y, lerp(G.size[0], G.size[1], k), G.c, lerp(G.gain[0], G.gain[1], k * k));
    for (let i = emits(G.motes * fx.em * dt); i > 0; i--) {
      const a = Math.random() * TAU, u = rand(-0.6, 0.9), h = Math.sqrt(1 - u * u), dx = Math.cos(a) * h * G.from,
        dy = u * G.from, dz = Math.sin(a) * h * G.from;
      spark(e.x + dx, y + G.up + dy, e.y + dz, -dx / G.life, -dy / G.life, -dz / G.life, G.c, 1.6, G.life, G.width, G.width * 0.4, 0, 0, 0.05, NO_FLOOR);
    }
  }

  return {
    handlers: {},
    draw(w, dt) {
      const flames = share(BU, aflame, dt), flecks = share(BA, open, dt);
      aflame = open = 0;
      for (const e of w.enemies) {
        const G = e.state === 'charge' ? gather[e.type] : undefined;
        if (!(e.burn > 0 || e.bare > 0 || G) || e.dead || (e.x - camPos.x) ** 2 + (e.y - camPos.z) ** 2 > range * range) continue;
        const y = ground(e.x, e.y) + (e.z || 0), def = ENEMIES[e.type];
        if (e.burn > 0) {
          if (aflame++ < BU.glows) streaks.glow(e.x, y + def.height * 0.6, e.y, Math.max(BU.least, def.radius) * BU.glow, C.glow, BU.glowGain);
          if (Math.random() < flames) flame(e, y, def);
        }
        if (e.bare > 0) {
          open++;
          if (Math.random() < flecks) fleck(e, y, def);
        }
        if (G) gathering(e, y, G, 1 - Math.max(0, e.st) / G.aim, dt);
      }
    },
  };
}
