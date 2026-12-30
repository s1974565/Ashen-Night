// The wreck of a colossus as it falls to ash (ENEMIES[type].lies; its body: units/corpses.js): ash that runs off it from the top down and drifts away with the wind, embers that fly up out of it, and dust along the ground.
import { FX } from '../../config/index.js';
import { TAU } from '../../core/math.js';
import { count, emits, pick, rand, rgb } from './util.js';

const C = FX.crumble;

export function createCrumble(fx) {
  const { smokePuff, spark, dustRing, em, ground } = fx, color = { ash: rgb(C.ash.color), ember: rgb(C.embers.color) }, falling = []; // {x, y, r, height, time, t}

  function pour(o, dt) {
    const u = o.t / o.time, k = Math.sin(Math.PI * Math.min(1, u + 0.12)), top = o.height * C.lies * (1 - u), [wx, wz] = fx.wind(), y0 = ground(o.x, o.y);
    const at = () => { const a = Math.random() * TAU, d = o.r * Math.sqrt(Math.random()) * 0.9; return [o.x + Math.cos(a) * d, o.y + Math.sin(a) * d]; };
    const { ash: A, embers: E } = C;
    for (let i = emits(A.rate * k * em * dt); i > 0; i--) {
      const [x, z] = at(), size = pick(A.size);
      smokePuff(x, y0 + top * rand(0.2, 1), z, wx * A.wind + rand(-8, 8), pick(A.up), wz * A.wind + rand(-8, 8), color.ash, size * 0.35, size, pick(A.life), A.rise, 0.5, 0, y0, 0, null, A.alpha);
    }
    for (let i = emits(E.rate * k * em * dt); i > 0; i--) {
      const [x, z] = at();
      spark(x, y0 + top * rand(0, 1), z, wx + rand(-24, 24), pick(E.up), wz + rand(-24, 24), color.ember, E.gain, pick(E.life), 1.8, 0.5, -24, 0.4, 0.04, y0);
    }
  }

  return {
    handlers: {
      crumble({ x, y, r, height, time }) {
        falling.push({ x, y, r, height, time, t: 0 });
        dustRing(x, y, ground(x, y), r * C.ring, count(C.puffs * em, 6), fx.blastDust(fx.surface(x, y)));
      },
    },
    draw(w, dt) {
      if (dt <= 0) return;
      for (let i = falling.length - 1; i >= 0; i--) {
        const o = falling[i];
        o.t += dt;
        if (o.t >= o.time) falling.splice(i, 1);
        else pour(o, dt);
      }
    },
  };
}
