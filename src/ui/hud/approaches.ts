// The sides the swarm comes from: the assault under way, and for a few seconds each pack that has set off. Compass strip, radar rim
// and tactical map draw the same list.
import { HUD_COLORS } from '../../config/index.ts';
import { APPROACH_UI } from '../../config/presentation/ui.ts';
import { angleDiff, angleTo, dist, lerp } from '../../core/math.ts';
import { assaultSpots } from './util.ts';
import type { World } from '../../sim/types.ts';

export interface Approach { a: number; spread: number; color: string; width: number; fan: number; alpha: number; near: number }

const { assault: BIG, pack: SMALL } = APPROACH_UI;

/** {list: [{a (sim angle seen from the player), spread (half-angle), alpha, color, width (px), fan (0: none), near (distance or 0)}], update(), pack(a)}. */
export function createApproaches(world: World) {
  const list: Approach[] = [], packs: (Approach & { until: number })[] = [];
  const marks: Pick<Approach, 'color' | 'width' | 'fan'>[] = []; // of an assault, one per place it comes from: the same objects frame after frame

  /** An assault pulses until it breaks loose. Each of world.heads has a side of its own, as wide as the crowd there looks. */
  function showAssault(assault: NonNullable<World['assault']>) {
    const player = world.player, { line, headSpread } = assault.form;
    const alpha = assault.phase === 'pour' ? BIG.alpha[1] : lerp(BIG.alpha[0], BIG.alpha[1], 0.5 + 0.5 * Math.cos(assault.t * BIG.pulse * 2 * Math.PI));
    for (const [index, [pointX, pointY]] of assaultSpots(assault, world.heads).entries()) {
      const mark = marks[index] ??= { color: HUD_COLORS.danger, width: BIG.width, fan: BIG.fan }, near = dist(player.x, player.y, pointX, pointY);
      const spread = assault.sites || world.heads ? Math.min(line.spread, Math.atan2(headSpread, near)) : line.spread;
      list.push(Object.assign(mark, { a: assault.sites || world.heads ? angleTo(player.x, player.y, pointX, pointY) : assault.a, spread, alpha, near }));
    }
  }

  return {
    list,
    update() {
      const now = world.time;
      list.length = 0;
      while (packs.length && packs[0].until <= now) packs.shift();
      for (const pack of packs) {
        pack.alpha = SMALL.alpha * Math.min(1, (pack.until - now) / SMALL.fade);
        list.push(pack);
      }
      if (world.assault) showAssault(world.assault);
    },
    /** A pack set off from side `a`; one from the side of a recent pack only renews its mark. */
    pack(angle: number) {
      const known = packs.findIndex((pack) => Math.abs(angleDiff(pack.a, angle)) < SMALL.spread);
      if (known >= 0) packs.splice(known, 1);
      packs.push({ a: angle, spread: SMALL.spread, color: HUD_COLORS.warn, width: SMALL.width, fan: 0, alpha: 0, near: 0, until: world.time + SMALL.life });
    },
  };
}
