// The giant's approach under the compass: an arrow to where it comes from, turning with the view, and the seconds until it walks in.
import { ENEMIES } from '../../config/index.js';
import { h, createDiff } from '../dom.js';
import { RAD2DEG, liveBoss, relAngle } from './util.js';

export function createTitanStrip(world) {
  const set = createDiff();
  const arrow = h('i', { class: 'way' }), left = h('b', { class: 'left' });
  const el = h('div', { class: 'hud-titan hidden' },
    h('span', { class: 'bars' }), arrow, h('b', {}, `${ENEMIES.massif.name} 접근`), left, h('span', { class: 'bars' }));
  let coming = null; // {x, y, at (world time of its arrival)}

  return {
    el,
    /** titanWarn {x, y, t} */
    warn(ev) { coming = { x: ev.x, y: ev.y, at: world.time + ev.t }; },
    cancel() { coming = null; },
    update(yaw) {
      if (coming && (world.time >= coming.at || liveBoss(world)?.type === 'massif')) coming = null;
      set('on', !!coming, (v) => el.classList.toggle('hidden', !v));
      if (!coming) return;
      const p = world.player, a = relAngle(yaw, p.x, p.y, coming.x, coming.y);
      set('way', Math.round(a * RAD2DEG), (deg) => { arrow.style.transform = `rotate(${deg}deg)`; });
      set('left', Math.ceil(coming.at - world.time), (v) => { left.textContent = `${v}초`; });
    },
  };
}
