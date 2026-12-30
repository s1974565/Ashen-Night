// Red arcs around the crosshair pointing at whoever hurt the player; they turn with the view.
import { HUD } from '../../config/index.ts';
import { h } from '../dom.ts';
import { RAD2DEG, relAngle } from './util.ts';
import type { World } from '../../sim/types.ts';

export function createDamageArcs(layer: HTMLElement) {
  const arcs = Array.from({ length: HUD.damageArcs }, () => {
    const el = h('div', { class: 'arc' });
    layer.append(el);
    return { el, x: 0, y: 0, t: -1e9, on: false };
  });
  let next = 0;
  return {
    add(pointX: number, pointY: number, now: number, friendly: boolean) {
      const arc = arcs[next++ % arcs.length];
      arc.x = pointX; arc.y = pointY; arc.t = now;
      arc.el.classList.toggle('friendly', !!friendly);
    },
    update(world: World, yaw: number, now: number) {
      const player = world.player;
      for (const arc of arcs) {
        const age = now - arc.t;
        const on = age < HUD.damageArc;
        if (on !== arc.on) { arc.on = on; arc.el.style.display = on ? 'block' : 'none'; }
        if (!on) continue;
        arc.el.style.opacity = (1 - age / HUD.damageArc).toFixed(2);
        arc.el.style.transform = `translate(-50%,-50%) rotate(${(relAngle(yaw, player.x, player.y, arc.x, arc.y) * RAD2DEG).toFixed(1)}deg)`;
      }
    },
  };
}
