// The heaps on the convoy's road (sim/director/convoy.js) as they smoulder: a dull glow behind the wrecks, so that their outline is seen from as far as the road is,
// a thin smoke and embers off them. Their end is the blast of combat.js.
import { ENEMIES, FX } from '../../config/index.js';
import { TAU, lerp, smoothstep } from '../../core/math.js';
import { emits, memo, pick, rand, rgb } from './util.js';

const R = FX.roadblock, { radius, height } = ENEMIES.heap;

export function createRoadblockEffects(fx) {
  const { smokePuff, spark, streaks, em, ground, camPos } = fx, color = memo((css) => rgb(css));

  function smoulder({ id, x, y }, dt) {
    const y0 = ground(x, y), away = Math.hypot(x - camPos.x, y - camPos.z), up = y0 + height * R.up, breath = 1 + R.breath * Math.sin(fx.now * R.rate + id * 2.1);
    streaks.glow(x, up, y, radius * R.size, color(R.color), lerp(R.gain[0], R.gain[1], smoothstep(R.afar[0], R.afar[1], away)) * breath * fx.through(x, up, y, R.floor));
    if (away > R.range) return;
    const [wx, wz] = fx.wind(), at = () => { const a = Math.random() * TAU, d = radius * rand(0.2, 0.8); return [x + Math.cos(a) * d, y + Math.sin(a) * d]; };
    for (let i = emits(R.embers * em * dt); i > 0; i--) {
      const [px, pz] = at();
      spark(px, y0 + height * rand(0.3, 0.7), pz, wx + rand(-10, 10), pick(R.rise), wz + rand(-10, 10), color(R.ember), 1.6, rand(1.6, 3.4), 1, 0.4, -14, 0.5, 0.04, y0);
    }
    for (let i = emits(R.smoke * em * dt); i > 0; i--) {
      const [px, pz] = at();
      smokePuff(px, y0 + height * 0.6, pz, wx * 0.7, rand(18, 34), wz * 0.7, color(R.soot), 20, rand(70, 120), rand(5, 8), 16, 0.4, 0, y0, 0.25, null, 0.45);
    }
  }
  return {
    handlers: {},
    draw(w, dt) {
      for (const { heaps } of w.convoy?.blocks ?? []) for (const e of heaps) if (!e.dead) smoulder(e, dt);
    },
  };
}
