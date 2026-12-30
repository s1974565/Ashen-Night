// The heaps on the convoy's road (sim/director/convoy.ts) as they smoulder: a dull glow behind the wrecks, so that their outline is seen from as far as the road is,
// a thin smoke and embers off them. Their end is the blast of combat.ts.
import type { World } from '../../sim/types.ts';
import type { Point } from '../../core/math.ts';
import type { Toolkit } from './toolkit.ts';
import { ENEMIES, FX } from '../../config/index.ts';
import { TAU, lerp, smoothstep } from '../../core/math.ts';
import { emits, memo, pick, rand, rgb } from './util.ts';

const roadblockLook = FX.roadblock, { radius, height } = ENEMIES.heap;

export function createRoadblockEffects(fx: Toolkit) {
  const { smokePuff, spark, streaks, em, ground, camPos } = fx, color = memo((css: string) => rgb(css));

  function smoulder({ id, x: posX, y: posY }: Point & { id: number }, dt: number) {
    const y0 = ground(posX, posY), away = Math.hypot(posX - camPos.x, posY - camPos.z), up = y0 + height * roadblockLook.up, breath = 1 + roadblockLook.breath * Math.sin(fx.now * roadblockLook.rate + id * 2.1);
    streaks.glow(
      posX, up, posY, radius * roadblockLook.size, color(roadblockLook.color),
      lerp(roadblockLook.gain[0], roadblockLook.gain[1], smoothstep(roadblockLook.afar[0], roadblockLook.afar[1], away)) * breath * fx.through(posX, up, posY, roadblockLook.floor)
    );
    if (away > roadblockLook.range) return;
    const [wx, wz] = fx.wind(), at = () => { const angle = Math.random() * TAU, distance = radius * rand(0.2, 0.8); return [posX + Math.cos(angle) * distance, posY + Math.sin(angle) * distance]; };
    for (let index = emits(roadblockLook.embers * em * dt); index > 0; index--) {
      const [px, pz] = at();
      spark(
        px, y0 + height * rand(0.3, 0.7), pz, wx + rand(-10, 10), pick(roadblockLook.rise), wz + rand(-10, 10),
        color(roadblockLook.ember), 1.6, rand(1.6, 3.4), 1, 0.4, -14, 0.5, 0.04, y0
      );
    }
    for (let index = emits(roadblockLook.smoke * em * dt); index > 0; index--) {
      const [px, pz] = at();
      smokePuff(px, y0 + height * 0.6, pz, wx * 0.7, rand(18, 34), wz * 0.7, color(roadblockLook.soot), 20, rand(70, 120), rand(5, 8), 16, 0.4, 0, y0, 0.25, null, 0.45);
    }
  }
  return {
    handlers: {},
    draw(world: World, dt: number) {
      for (const { heaps } of world.convoy?.blocks ?? []) for (const heap of heaps) if (!heap.dead) smoulder(heap, dt);
    },
  };
}
