// What engines whirl up off the ground, the same for every landing and every carrier: how loose the ground under them is and in what colour it rises, and the veil it draws
// before an eye that is near (drawn by sky/veil.ts from ctx.env.stir). Numbers: FX.stir.
import type { RenderEnv } from '../types.ts';
import type { Dust } from './toolkit.ts';
import type * as Three from 'three';
import { FX } from '../../config/index.ts';
import { clamp, lerp, smoothstep } from '../../core/math.ts';
import { memo, rgb } from './util.ts';

interface StirSource {
  env: RenderEnv;
  camPos: import('three').Vector3;
  surface(posX: number, posZ: number): string;
  blastDust(surface: string): Dust;
}

const stirLook = FX.stir;

/** fx.stir = { loose(x, z) 0..1, dust(x, z) a dust style, raise(x, z, height, thrust, share) per frame while engines burn over a place, burst(x, z, share) as something lands, update(dt) once per frame }. */
export function createStir(fx: StirSource) {
  const { env, camPos } = fx, out = env.stir;
  let wanted = 0, held = 0, holding = 0;
  const settled = () => env.look?.B?.settled, ashDust = memo((color: Three.ColorRepresentation) => ({ ...fx.blastDust('ash'), c: rgb(color) }));
  const stir = {
    loose: (posX: number, posZ: number) => (settled() ? stirLook.settled : (stirLook.loose[fx.surface(posX, posZ) as keyof typeof stirLook.loose] ?? 0)) * lerp(1, stirLook.wet, env.wet ?? 0),
    dust(posX: number, posZ: number) {
      const drift = settled();
      return drift ? ashDust(drift.color) : fx.blastDust(fx.surface(posX, posZ));
    },
    raise(posX: number, posZ: number, height: number, thrust: number, share = 1) { ask(posX, posZ, thrust * smoothstep(stirLook.from, stirLook.full, height) * share); },
    burst(posX: number, posZ: number, share = 1) {
      const gain = ask(posX, posZ, share);
      if (gain > held || holding <= 0) held = gain;
      holding = stirLook.hold;
    },
    update(dt: number) {
      holding -= dt;
      const goal = Math.max(wanted, holding > 0 ? held : 0);
      out.share = goal > out.share ? Math.min(goal, out.share + dt / stirLook.rise) : Math.max(goal, out.share * Math.exp(-dt / stirLook.fade));
      if (out.share < 0.004) out.share = 0;
      wanted = 0;
    },
  };
  /** A veil so thick for the eye from a source at (x, z); the thickest there is counts, and gives its colour. */
  function ask(posX: number, posZ: number, gain: number) {
    const seen = clamp(gain, 0, 1) * stir.loose(posX, posZ) * (1 - smoothstep(stirLook.reach[0], stirLook.reach[1], Math.hypot(posX - camPos.x, posZ - camPos.z)));
    if (seen > wanted) {
      wanted = seen;
      if (seen >= out.share * 0.9) out.color = stir.dust(posX, posZ).c;
    }
    return seen;
  }
  out.share = 0;
  return stir;
}
