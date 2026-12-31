import { HEALTH_ALERT, HUD } from '../../config/index.ts';
import { healthStage } from '../../core/battle/health.ts';
import { h, createDiff } from '../dom.ts';
import type { World } from '../../sim/types.ts';

export type HealthState = { stage: number; immunity: number };

export function createHealth() {
  const set = createDiff();
  const edges = HEALTH_ALERT.stages.map(({ beat }, index) => h('div', { class: `hud-edge s${index + 1}`, style: beat ? `--beat:${beat}s` : null }));
  const flash = h('div', { class: 'hud-hurt' });
  const protection = h('div', { class: 'hud-edge protected' });
  const state: HealthState = { stage: 0, immunity: 0 };
  let flashUntil = 0;
  return {
    els: [...edges, protection, flash],
    hit(now: number) { flashUntil = now + HUD.hurtFlash; },
    update(world: World) {
      const { player, time } = world;
      state.immunity = world.status === 'running' && player.mode !== 'dropping' ? player.medkitTime : 0;
      state.stage = state.immunity ? 0 : healthStage(world, state.stage);
      set('stage', state.stage, (value) => edges.forEach((el, index) => el.classList.toggle('on', index === value - 1)));
      set('immune', state.immunity > 0, (value) => protection.classList.toggle('on', value));
      set('flash', !state.immunity && time < flashUntil, (value) => flash.classList.toggle('on', value));
      return state;
    },
  };
}
