// Threat meter under the radar: how many machines are alive and how dangerous the ones near the player are.
import { ENEMIES, HUD } from '../../config/index.ts';
import { T } from '../../text/index.ts';
import { h, createDiff } from '../dom.ts';
import { enemyRadius, isBuried } from './util.ts';
import type { World } from '../../sim/types.ts';

const { range, refRadius, levels } = HUD.threat;
const WEIGHT = Object.fromEntries(Object.keys(ENEMIES).map((type) => [type, (enemyRadius({ type }) / refRadius) ** 1.5])); // big bodies count for more

/** node: the radar's element, whose data-lv colours the meter. */
export function createThreatMeter(node: HTMLElement) {
  const set = createDiff();
  const count = h('b'), label = h('span', { class: 'lv' }), segs = levels.map(() => h('i'));
  const el = h('div', { class: 'threat' }, h('span', {}, `${T.hud.threat.enemies} `, count), h('div', { class: 'segs' }, segs), label);

  function update(world: World) {
    const player = world.player, r2 = range * range;
    let alive = 0, score = 0;
    for (const enemy of world.enemies) {
      if (enemy.dead || isBuried(enemy)) continue;
      alive++;
      if ((enemy.x - player.x) ** 2 + (enemy.y - player.y) ** 2 <= r2) score += WEIGHT[enemy.type];
    }
    let level = 0;
    while (level + 1 < levels.length && score >= levels[level + 1]) level++;
    set('count', alive, (value) => { count.textContent = String(value); });
    set('level', level, (value) => {
      label.textContent = T.hud.threat.levels[value];
      node.dataset.lv = String(value);
      segs.forEach((segment, index) => segment.classList.toggle('on', index <= value));
    });
  }
  return { el, update };
}
