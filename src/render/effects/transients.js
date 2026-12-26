// Short-lived visuals drawn into the per-frame batches until they expire: shockwaves, shell trails, rails, domes, gun
// runs, ground glows.
import { FX } from '../../config/index.js';
import { MARK } from './marks.js';
import { DOME } from './domes.js';

const T = FX.transient;
const LIFT = FX.telegraph.lift;
const WHITE = [1, 1, 1];

/** Draws of one transient o at age share k; left = 1 − k. The meaning of r, dx and dz is each kind's own. */
const createDraws = ({ streaks, tracers, marks, domes }) => ({
  /** Ring growing to r; dx scales its brightness. */
  shock(o, k, left) {
    const S = T.shock, r = o.r * (S.from + (1 - S.from) * Math.sqrt(k));
    marks.add(MARK.RING, o.x, o.y + LIFT, o.z, 0, r, r, 1, o.c, FX.explosion.shock.gain * (o.dx || 1) * left * left, S.edge);
  },
  shockDome(o, k, left) {
    const S = T.shockDome, r = o.r * (S.from + (1 - S.from) * Math.sqrt(k));
    domes.add(o.x, o.y, o.z, r, r * S.height, o.c, FX.explosion.shock.domeGain * left * left, DOME.SHOCK);
  },
  /** Trail of a shell that came down r high, leaning by (dx, dz). */
  shell(o, k, left) {
    const S = FX.strike.shellStreak;
    streaks.add(o.x + o.dx * o.r, o.y + o.r, o.z + o.dz * o.r, o.x, o.y, o.z, S.width * (1 - k * 0.5), o.c, S.intensity * left, 0);
  },
  /** The rail shot's beam from (dx, r, dz). */
  rail(o, k, left) {
    const R = FX.strike.rail, S = T.rail;
    tracers.add(o.dx, o.r, o.dz, o.x, o.y, o.z, R.width * (S.widen + k), o.c, R.intensity * left * left, S.tail);
    tracers.add(o.dx, o.r, o.dz, o.x, o.y, o.z, R.core * left, WHITE, R.intensity * S.coreGain * left, S.coreTail);
  },
  /** Tracer from (dx, r, dz). */
  line(o, k, left) {
    const S = T.line;
    streaks.add(o.dx, o.r, o.dz, o.x, o.y, o.z, S.width, o.c, S.gain * left, S.tail);
  },
  dome(o, k, left) {
    const S = T.dome, grow = S.from + (1 - S.from) * k;
    domes.add(o.x, o.y, o.z, o.r * grow, o.r * S.height * grow, o.c, S.gain * left, DOME.CRACKLE, o.x);
  },
  /** Ground glow of brightness dx. */
  glow(o, k, left) {
    marks.add(MARK.GLOW, o.x, o.y + LIFT, o.z, 0, o.r, o.r, 0, o.c, o.dx * left * left, 0, 0);
  },
});

export function createTransients(batches) {
  const draws = createDraws(batches);
  const pool = Array.from({ length: T.max }, () => ({ on: false, kind: '', x: 0, y: 0, z: 0, r: 0, t: 0, life: 1, c: null, dx: 0, dz: 0 }));
  let head = 0;
  return {
    /** Start a transient at sim (x, z) with ground height y. */
    start(kind, x, z, y, r, life, c, dx = 0, dz = 0) {
      if (!Number.isFinite(x + y + z + r + life + dx + dz) || life <= 0) return;
      const o = pool[head];
      head = (head + 1) % pool.length;
      Object.assign(o, { on: true, kind, x, y, z, r, t: 0, life, c, dx, dz });
    },
    draw(dt) {
      for (const o of pool) {
        if (!o.on) continue;
        o.t += dt;
        const k = o.t / o.life;
        if (k >= 1) o.on = false;
        else draws[o.kind](o, k, 1 - k);
      }
    },
  };
}
