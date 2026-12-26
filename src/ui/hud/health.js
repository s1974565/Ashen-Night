// How hurt the player is, told where it cannot be missed: red closes in from the edges of the view stage by stage, and in the last stage
// a word stands over the strikes with what to do now. The middle stays clear to aim. Also the short flash of a single hit.
// The edges are painted once (page.html .hud-edge); only their opacity changes.
import { HEALTH_ALERT, HUD } from '../../config/index.js';
import { availableStrikes, strikeCooldown } from '../../sim/calls.js';
import { healthStage } from '../../core/health.js';
import { T } from '../../text/index.js';
import { h, createDiff } from '../dom.js';

const CRITICAL = HEALTH_ALERT.stages.length;
const canCall = (w, id) => availableStrikes(w).includes(id) && !strikeCooldown(w, id);

/** What helps most right now: a key of T.hud.health.advice. */
function wayOut(w) {
  const p = w.player;
  if (p.atStation) return 'served';
  if (p.mode === 'pilot' && w.mechPending) return 'board';
  if (p.mode === 'pilot' && p.recall >= 1) return 'recall';
  if (w.pickups.some((k) => k.kind === 'resupply')) return 'station';
  return canCall(w, 'resupply') ? 'call' : 'hide';
}

/** update(world) returns the stage (0: fine), hit(now) flashes the edge, `els` lie over the cockpit and `call` over the strikes. */
export function createHealth() {
  const set = createDiff();
  const edges = HEALTH_ALERT.stages.map(({ beat }, i) => h('div', { class: `hud-edge s${i + 1}`, style: beat ? `--beat:${beat}s` : null }));
  const flash = h('div', { class: 'hud-hurt' });
  const word = h('b'), advice = h('span'), call = h('div', { class: 'hud-critical' }, word, advice);
  let stage = 0, flashUntil = 0;
  return {
    els: [...edges, flash], call,
    hit(now) { flashUntil = now + HUD.hurtFlash; },
    update(w) {
      stage = healthStage(w, stage);
      set('stage', stage, (v) => edges.forEach((el, i) => el.classList.toggle('on', i === v - 1)));
      set('flash', w.time < flashUntil, (v) => flash.classList.toggle('on', v));
      set('critical', stage === CRITICAL, (v) => call.classList.toggle('on', v));
      if (stage === CRITICAL) {
        set('word', T.hud.health[w.player.mode][stage - 1], (v) => { word.textContent = v; });
        set('advice', T.hud.health.advice[wayOut(w)], (v) => { advice.textContent = v; });
      }
      return stage;
    },
  };
}
