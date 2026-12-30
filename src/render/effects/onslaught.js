// A one-sided assault or horde seen from afar: dust and dirt boil up along its whole line while it gathers, thicker as it pours out.
// Where the mission fixes the places the swarm comes from (world.heads) it is a cloud over each of them instead.
import { FX, HORDE } from '../../config/index.js';
import { TAU, lerp } from '../../core/math.js';
import { rand, pick, emits } from './util.js';

const A = FX.assault, ONCE = { rate: 1, size: 1 };

/** The dust line on the shared toolkit: returns {handlers, draw(world, dt)}. */
export function createOnslaught(fx) {
  const at = [0, 0];

  /** Somewhere along the line around the player. */
  function onLine(s, p) {
    const { dist: [near, far], spread } = s.form.line;
    const a = s.a + rand(-1, 1) * spread, r = rand(near, far);
    at[0] = p.x + Math.cos(a) * r;
    at[1] = p.y + Math.sin(a) * r;
  }

  /** Somewhere in the crowd at one of the places the swarm comes from. */
  function atHead(heads, spread) {
    const [x, y] = heads[Math.floor(Math.random() * heads.length)], a = Math.random() * TAU, r = Math.sqrt(Math.random()) * spread;
    at[0] = x + Math.cos(a) * r;
    at[1] = y + Math.sin(a) * r;
  }

  function puffUp(x, z, scale) {
    const y = fx.ground(x, z), size = pick(A.size) * scale;
    fx.smokePuff(x, y + size * 0.4, z, rand(-1, 1) * A.drift, pick(A.up), rand(-1, 1) * A.drift, fx.surfaceDust(fx.surface(x, z)),
      size * A.grow[0], size * A.grow[1], pick(A.life), A.rise, A.drag, 0, y, 0, null, A.opacity, A.stretch);
  }

  return {
    handlers: {},
    draw(w, dt) {
      const s = w.assault;
      if (!s) return;
      const { w: width, h: height } = w.arena, full = A.rate[1], spots = s.sites ?? w.heads, far = spots ? A.atHeads : ONCE, big = s.form === HORDE ? A.horde : ONCE;
      const rate = s.phase === 'warn' ? lerp(A.rate[0], full, 1 - s.t / s.total) : full;
      for (let i = emits(rate * far.rate * big.rate * fx.em * dt); i > 0; i--) {
        if (spots) atHead(spots, s.form.headSpread);
        else onLine(s, w.player);
        const [x, z] = at;
        if (x >= 0 && z >= 0 && x <= width && z <= height) puffUp(x, z, Math.max(far.size, big.size));
      }
    },
  };
}
