// What shows on single machines of the swarm: flecks of light off shells that an EMP has softened, motes that rise off those that listen to a sound, and the light
// a gun gathers before it fires. One pass over the swarm a frame; what all of them emit together has a ceiling, shared evenly.
import { ENEMIES, FX, STRIKES, VISUALS } from '../../config/index.js';
import { TAU, lerp } from '../../core/math.js';
import { rgb, rand, pick, emits, NO_FLOOR } from './util.js';

const { range, bare: BA, rapt: RA, charge: CH } = FX.afflictions;

/** Effects on afflicted machines on the shared toolkit: returns {handlers, draw(world, dt)}. */
export function createAfflictions(fx) {
  const { spark, streaks, ground, camPos } = fx;
  const C = { bare: rgb(STRIKES.emp.color), rapt: rgb(VISUALS.enemyAnim.listen.color) };
  const gather = Object.fromEntries(Object.entries(CH).map(([type, look]) => {
    const { height, burst, aim } = ENEMIES[type];
    return [type, { ...look, c: rgb(look.color), up: height * burst.muzzle, aim }];
  }));
  let open = 0, rapt = 0; // how many stood open and listened in the last frame

  /** Chance of each of n machines to emit in this frame. */
  const share = ({ each, most }, n, dt) => Math.min(each, most / Math.max(1, n)) * fx.em * dt;

  function fleck(e, y, { radius, height }) {
    const a = Math.random() * TAU, ca = Math.cos(a), sa = Math.sin(a), v = pick(BA.speed);
    spark(e.x + ca * radius, y + height * rand(0.4, 1), e.y + sa * radius, ca * v, v, sa * v, C.bare, BA.gain, pick(BA.life),
      BA.width, BA.width * 0.3, 0, 1, 0.06, NO_FLOOR);
  }

  function mote(e, y, { radius, height }) {
    const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * radius * 1.1;
    spark(e.x + Math.cos(a) * d, y + height * rand(0.2, 1), e.y + Math.sin(a) * d, rand(-RA.drift, RA.drift), pick(RA.rise), rand(-RA.drift, RA.drift), C.rapt, RA.gain * e.rapt, pick(RA.life),
      RA.width, RA.width * 0.3, 0, 0.4, 0.05, NO_FLOOR);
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
      const flecks = share(BA, open, dt), motes = share(RA, rapt, dt);
      open = rapt = 0;
      for (const e of w.enemies) {
        const G = e.state === 'charge' ? gather[e.type] : undefined;
        if (!(e.bare > 0 || e.rapt > 0 || G) || e.dead || (e.x - camPos.x) ** 2 + (e.y - camPos.z) ** 2 > range * range) continue;
        const y = ground(e.x, e.y) + (e.z || 0), def = ENEMIES[e.type];
        if (e.bare > 0) {
          open++;
          if (Math.random() < flecks) fleck(e, y, def);
        }
        if (e.rapt > 0) {
          rapt++;
          if (Math.random() < motes * (def.boss ? 12 : 1)) mote(e, y, def);
        }
        if (G) gathering(e, y, G, 1 - Math.max(0, e.st) / G.aim, dt);
      }
    },
  };
}
