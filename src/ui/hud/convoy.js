// The convoy on the panel: a lamp for every carrier, how far the first of them has to go, and the road as a bar on which the blocks still stand.
import { CONVOY } from '../../config/index.js';
import { convoyLeft, roadShare } from '../../sim/director.js';
import { T } from '../../text/index.js';
import { h, createDiff } from '../dom.js';
import { createRow } from './goalpanel.js';
import { metres, stageOf } from './util.js';

/** How a carrier is: 'in' (through), 'out' (lost), else how bad it is, 0 fine to 2 about to fall. */
const stateOf = (t) => (t.state === 'arrived' ? 'in' : t.state === 'lost' ? 'out' : stageOf(t, CONVOY.care.warnAt));

/** A row of the panel's main goal: {el, update()}. */
export function convoyRow(world) {
  const { trucks, convoy } = world, diff = createDiff();
  const lamps = trucks.map(() => h('i', { class: 'lamp carrier' })), { el, bar, show } = createRow('gate convoy', T.hud.marks.trucks);
  const ticks = convoy.blocks.map(({ at }) => h('i', { class: 'tick', style: `left:${(roadShare(world, at) * 100).toFixed(1)}%` }));
  el.append(h('div', { class: 'column' }, ...lamps.toReversed())); // it drives to the right, as on the bar
  bar.append(...ticks);
  return { el, update() {
    trucks.forEach((t, i) => diff(i, stateOf(t), (v) => { lamps[i].dataset.state = v; }));
    const left = convoyLeft(world), togo = left.length ? convoy.road.end - left[0].s : 0;
    show(left.length ? T.hud.panel.togo(metres(togo)) : T.hud.panel.done, Math.round(roadShare(world, convoy.lead) * 1000) / 10);
    convoy.blocks.forEach(({ state }, i) => diff(`block${i}`, state, () => ticks[i].classList.toggle('gone', state === 'open')));
  } };
}
