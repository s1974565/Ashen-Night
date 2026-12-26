// Threat meter under the radar: how many machines are alive and how dangerous the ones near the player are.
import { ENEMIES, HUD } from '../../config/index.js';
import { T } from '../../text/index.js';
import { h, createDiff } from '../dom.js';
import { enemyRadius, isBuried } from './util.js';

const { range, refRadius, levels } = HUD.threat;
const WEIGHT = Object.fromEntries(Object.keys(ENEMIES).map((type) => [type, (enemyRadius({ type }) / refRadius) ** 1.5])); // big bodies count for more

/** node: the radar's element, whose data-lv colours the meter. */
export function createThreatMeter(node) {
  const set = createDiff();
  const count = h('b'), label = h('span', { class: 'lv' }), segs = levels.map(() => h('i'));
  const el = h('div', { class: 'threat' }, h('span', {}, `${T.hud.threat.enemies} `, count), h('div', { class: 'segs' }, segs), label);

  function update(w) {
    const p = w.player, r2 = range * range;
    let alive = 0, score = 0;
    for (const e of w.enemies) {
      if (e.dead || isBuried(e)) continue;
      alive++;
      if ((e.x - p.x) ** 2 + (e.y - p.y) ** 2 <= r2) score += WEIGHT[e.type];
    }
    let level = 0;
    while (level + 1 < levels.length && score >= levels[level + 1]) level++;
    set('count', alive, (v) => { count.textContent = v; });
    set('level', level, (v) => {
      label.textContent = T.hud.threat.levels[v];
      node.dataset.lv = v;
      segs.forEach((s, i) => s.classList.toggle('on', i <= v));
    });
  }
  return { el, update };
}
