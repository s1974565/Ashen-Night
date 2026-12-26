// Red arcs around the crosshair pointing at whoever hurt the player; they turn with the view.
import { HUD } from '../../config/index.js';
import { h } from '../dom.js';
import { RAD2DEG, relAngle } from './util.js';

export function createDamageArcs(layer) {
  const arcs = Array.from({ length: HUD.damageArcs }, () => {
    const el = h('div', { class: 'arc' });
    layer.append(el);
    return { el, x: 0, y: 0, t: -1e9, on: false };
  });
  let next = 0;
  return {
    add(x, y, now, friendly) {
      const a = arcs[next++ % arcs.length];
      a.x = x; a.y = y; a.t = now;
      a.el.classList.toggle('friendly', !!friendly);
    },
    update(world, yaw, now) {
      const p = world.player;
      for (const a of arcs) {
        const age = now - a.t;
        const on = age < HUD.damageArc;
        if (on !== a.on) { a.on = on; a.el.style.display = on ? 'block' : 'none'; }
        if (!on) continue;
        a.el.style.opacity = (1 - age / HUD.damageArc).toFixed(2);
        a.el.style.transform = `translate(-50%,-50%) rotate(${(relAngle(yaw, p.x, p.y, a.x, a.y) * RAD2DEG).toFixed(1)}deg)`;
      }
    },
  };
}
