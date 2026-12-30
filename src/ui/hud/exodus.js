// Those who still wait at the station on the panel: how many, how many have died, and a lamp for each line: a train there and how it is, none, or shut by a wreck.
import { TRAIN } from '../../config/index.js';
import { stillWaiting } from '../../sim/director.js';
import { T } from '../../text/index.js';
import { h, createDiff } from '../dom.js';
import { createRow } from './goalpanel.js';
import { stageOf } from './util.js';

const stateOf = (t) => (t.state === 'wreck' ? 'out' : t.state === 'away' ? 'away' : stageOf(t, TRAIN.warnAt));

/** A row of the panel's main goal: {el, update()}. */
export function exodusRow(world) {
  const { trains, exodus, residents } = world, diff = createDiff();
  const lamps = trains.map(() => h('i', { class: 'lamp carrier' })), dead = h('div', { class: 'dead hidden' }), { el, show } = createRow('gate exodus', T.hud.panel.waiting);
  el.append(h('div', { class: 'column' }, ...lamps), dead);
  return { el, update() {
    trains.forEach((t, i) => diff(i, stateOf(t), (v) => { lamps[i].dataset.state = v; }));
    show(T.hud.panel.people(stillWaiting(world).toLocaleString()), Math.round((100 * stillWaiting(world)) / exodus.total));
    diff('dead', residents.dead, (n) => {
      dead.textContent = T.hud.panel.dead(n.toLocaleString());
      dead.classList.toggle('hidden', !n);
    });
  } };
}
