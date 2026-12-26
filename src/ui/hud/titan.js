// The giant's approach under the compass: an arrow to where it walks, turning with the view, and the seconds until it is on the field.
import { ENEMIES, GIANT } from '../../config/index.js';
import { giantDueIn } from '../../sim/director.js';
import { T } from '../../text/index.js';
import { h, createDiff } from '../dom.js';
import { RAD2DEG, relAngle } from './util.js';

/** Its name, or what stands for one the night it is first seen. */
export const giantName = (world) => (world.missionId === GIANT.first ? T.hud.titanUnknown : ENEMIES[GIANT.enemy].name);

export function createTitanStrip(world) {
  const set = createDiff();
  const arrow = h('i', { class: 'way' }), left = h('b', { class: 'left' });
  const el = h('div', { class: 'hud-titan hidden' },
    h('span', { class: 'bars' }), arrow, h('b', {}, T.hud.titan(giantName(world))), left, h('span', { class: 'bars' }));

  return {
    el,
    update(yaw) {
      const due = giantDueIn(world);
      set('on', due !== null, (v) => el.classList.toggle('hidden', !v));
      if (due === null) return;
      const p = world.player, { x, y } = world.giant.enemy, a = relAngle(yaw, p.x, p.y, x, y);
      set('way', Math.round(a * RAD2DEG), (deg) => { arrow.style.transform = `rotate(${deg}deg)`; });
      set('left', Math.ceil(due), (v) => { left.textContent = T.hud.seconds(v); });
    },
  };
}
