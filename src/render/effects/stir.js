// What engines whirl up off the ground, the same for every landing and every carrier: how loose the ground under them is and in what colour it rises, and the veil it draws
// before an eye that is near (drawn by sky/veil.js from ctx.env.stir). Numbers: FX.stir.
import { FX } from '../../config/index.js';
import { clamp, lerp, smoothstep } from '../../core/math.js';
import { memo, rgb } from './util.js';

const S = FX.stir;

/** fx.stir = { loose(x, z) 0..1, dust(x, z) a dust style, raise(x, z, height, thrust, share) per frame while engines burn over a place, burst(x, z, share) as something lands, update(dt) once per frame }. */
export function createStir(fx) {
  const { env, camPos } = fx, out = env.stir;
  let wanted = 0, held = 0, holding = 0;
  const settled = () => env.look?.B?.settled, ashDust = memo((color) => ({ ...fx.blastDust('ash'), c: rgb(color) }));
  const stir = {
    loose: (x, z) => (settled() ? S.settled : (S.loose[fx.surface(x, z)] ?? 0)) * lerp(1, S.wet, env.wet ?? 0),
    dust: (x, z) => (settled() ? ashDust(settled().color) : fx.blastDust(fx.surface(x, z))),
    raise(x, z, height, thrust, share = 1) { ask(x, z, thrust * smoothstep(S.from, S.full, height) * share); },
    burst(x, z, share = 1) {
      const k = ask(x, z, share);
      if (k > held || holding <= 0) held = k;
      holding = S.hold;
    },
    update(dt) {
      holding -= dt;
      const goal = Math.max(wanted, holding > 0 ? held : 0);
      out.share = goal > out.share ? Math.min(goal, out.share + dt / S.rise) : Math.max(goal, out.share * Math.exp(-dt / S.fade));
      if (out.share < 0.004) out.share = 0;
      wanted = 0;
    },
  };
  /** A veil so thick for the eye from a source at (x, z); the thickest there is counts, and gives its colour. */
  function ask(x, z, k) {
    const seen = clamp(k, 0, 1) * stir.loose(x, z) * (1 - smoothstep(...S.reach, Math.hypot(x - camPos.x, z - camPos.z)));
    if (seen > wanted) {
      wanted = seen;
      if (seen >= out.share * 0.9) out.color = stir.dust(x, z).c;
    }
    return seen;
  }
  out.share = 0;
  return stir;
}
