// How hurt the player is, told where it cannot be missed and covers nothing: red closes in from the edges of the view stage by stage. The
// middle stays clear to aim, and the radio to read; the word for it stands small beside the bar (status.js). Also the short flash of a single hit.
// The edges are painted once (page.html .hud-edge); only their opacity changes.
import { HEALTH_ALERT, HUD } from '../../config/index.js';
import { healthStage } from '../../core/health.js';
import { h, createDiff } from '../dom.js';

/** update(world) returns the stage (0: fine), hit(now) flashes the edge, `els` lie over the cockpit. */
export function createHealth() {
  const set = createDiff();
  const edges = HEALTH_ALERT.stages.map(({ beat }, i) => h('div', { class: `hud-edge s${i + 1}`, style: beat ? `--beat:${beat}s` : null }));
  const flash = h('div', { class: 'hud-hurt' });
  let stage = 0, flashUntil = 0;
  return {
    els: [...edges, flash],
    hit(now) { flashUntil = now + HUD.hurtFlash; },
    update(w) {
      stage = healthStage(w, stage);
      set('stage', stage, (v) => edges.forEach((el, i) => el.classList.toggle('on', i === v - 1)));
      set('flash', w.time < flashUntil, (v) => flash.classList.toggle('on', v));
      return stage;
    },
  };
}
