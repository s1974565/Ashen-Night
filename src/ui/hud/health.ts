// How hurt the player is, told where it cannot be missed and covers nothing: red closes in from the edges of the view stage by stage. The
// middle stays clear to aim, and the radio to read; the word for it stands small beside the bar (status.ts). Also the short flash of a single hit.
// The edges are painted once (page.html .hud-edge); only their opacity changes.
import { HEALTH_ALERT, HUD } from '../../config/index.ts';
import { healthStage } from '../../core/battle/health.ts';
import { h, createDiff } from '../dom.ts';
import type { World } from '../../sim/types.ts';

/** update(world) returns the stage (0: fine), hit(now) flashes the edge, `els` lie over the cockpit. */
export function createHealth() {
  const set = createDiff();
  const edges = HEALTH_ALERT.stages.map(({ beat }, index) => h('div', { class: `hud-edge s${index + 1}`, style: beat ? `--beat:${beat}s` : null }));
  const flash = h('div', { class: 'hud-hurt' });
  let stage = 0, flashUntil = 0;
  return {
    els: [...edges, flash],
    hit(now: number) { flashUntil = now + HUD.hurtFlash; },
    update(world: World) {
      stage = healthStage(world, stage);
      set('stage', stage, (value) => edges.forEach((el, index) => el.classList.toggle('on', index === value - 1)));
      set('flash', world.time < flashUntil, (value) => flash.classList.toggle('on', value));
      return stage;
    },
  };
}
