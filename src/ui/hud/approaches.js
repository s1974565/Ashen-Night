// The sides the swarm comes from: the assault under way, and for a few seconds each pack that has set off. Compass strip, radar rim
// and tactical map draw the same list.
import { HUD_COLORS } from '../../config/index.js';
import { APPROACH_UI } from '../../config/ui.js';
import { angleDiff, angleTo, dist, lerp } from '../../core/math.js';
import { assaultSpots } from './util.js';

const { assault: BIG, pack: SMALL } = APPROACH_UI;

/** {list: [{a (sim angle seen from the player), spread (half-angle), alpha, color, width (px), fan (0: none), near (distance or 0)}], update(), pack(a)}. */
export function createApproaches(world) {
  const list = [], packs = [];
  const marks = []; // of an assault, one per place it comes from: the same objects frame after frame

  /** An assault pulses until it breaks loose. Each of world.heads has a side of its own, as wide as the crowd there looks. */
  function showAssault(s) {
    const p = world.player, { line, headSpread } = s.form;
    const alpha = s.phase === 'pour' ? BIG.alpha[1] : lerp(...BIG.alpha, 0.5 + 0.5 * Math.cos(s.t * BIG.pulse * 2 * Math.PI));
    for (const [i, [x, y]] of assaultSpots(world).entries()) {
      const mark = marks[i] ??= { color: HUD_COLORS.danger, width: BIG.width, fan: BIG.fan }, near = dist(p.x, p.y, x, y);
      const spread = s.sites || world.heads ? Math.min(line.spread, Math.atan2(headSpread, near)) : line.spread;
      list.push(Object.assign(mark, { a: s.sites || world.heads ? angleTo(p.x, p.y, x, y) : s.a, spread, alpha, near }));
    }
  }

  return {
    list,
    update() {
      const now = world.time;
      list.length = 0;
      while (packs.length && packs[0].until <= now) packs.shift();
      for (const p of packs) {
        p.alpha = SMALL.alpha * Math.min(1, (p.until - now) / SMALL.fade);
        list.push(p);
      }
      if (world.assault) showAssault(world.assault);
    },
    /** A pack set off from side `a`; one from the side of a recent pack only renews its mark. */
    pack(a) {
      const known = packs.findIndex((p) => Math.abs(angleDiff(p.a, a)) < SMALL.spread);
      if (known >= 0) packs.splice(known, 1);
      packs.push({ a, spread: SMALL.spread, color: HUD_COLORS.warn, width: SMALL.width, fan: 0, alpha: 0, near: 0, until: world.time + SMALL.life });
    },
  };
}
