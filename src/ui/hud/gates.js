// What stands or falls tonight, a row for each: what a building or a gate of the player's side has left, and where the swarm holds the
// gates (world.breach) which of their furnaces still burn.
import { DEFENCE } from '../../config/index.js';
import { WORLD_HUD } from '../../config/ui.js';
import { isLull, standOf, wallOf } from '../../sim/director.js';
import { T } from '../../text/index.js';
import { h, createDiff } from '../dom.js';
import { createRow } from './goalpanel.js';
import { healthLeft } from './util.js';

export { standOf, wallOf };

/** Everybody is on the way to the next line. Dawn ends that too. */
export const retreating = (w) => isLull(w) && !w.dawn;
/** A wall of the swarm's has just fallen: a moment to gather before it goes on. */
export const gathering = (w) => w.breach?.lull > 0 && !w.dawn;
/** How bad it is for a gate: 0 fine, 1 low, 2 about to fall (DEFENCE.warnAt). */
export const troubleOf = (s) => DEFENCE.warnAt.filter((share) => s.hp / s.maxHp <= share).length;
export const underAttack = (s) => s.hp < s.maxHp && s.calm < WORLD_HUD.gate.hit;
const mending = (s) => s.hp < s.maxHp && s.calm > s.care.repair.after;

const stateOf = (s) => (!s.care ? '' : underAttack(s) ? T.hud.panel.underAttack : mending(s) ? T.hud.panel.repairing : '');

/** A gate or building that has to stand. */
function heldRow(site) {
  const { el, set, show } = createRow('gate', site.name);
  return { el, update() {
    const state = stateOf(site), left = healthLeft(site);
    show(state ? `${state} · ${left}%` : `${left}%`, left);
    set('trouble', troubleOf(site), (v) => { el.dataset.trouble = v; });
  } };
}

/** A gate of the swarm's, with a lamp for each furnace that feeds its screen. */
function hostileRow(gate) {
  const lamps = gate.furnaces.map(() => h('i', { class: 'lamp' })), { el, set, show } = createRow('gate hostile', gate.name, lamps);
  return { el, update() {
    show(T.hud.panel.furnaces(healthLeft(gate)), healthLeft(gate));
    gate.furnaces.forEach((f, i) => set(i, !!f.dead, (out) => lamps[i].classList.toggle('out', out)));
  } };
}

/** What is fought over now: the gates of the line or wall that stands, or the building of the night; null: nothing. */
function sitesNow(w) {
  if (w.dawn) return null;
  if (w.breach) return wallOf(w)?.gates ?? null;
  if (w.defence) return isLull(w) ? null : standOf(w).sites;
  return w.structures.some((s) => s.hp > 0) ? w.structures : null;
}

/** A row for each of them. */
export function createGateList(world) {
  const set = createDiff(), el = h('div', { class: 'gates hidden' });
  let rows = [];
  return { el, update() {
    set('sites', sitesNow(world), (sites) => {
      rows = (sites ?? []).map((s) => (s.hostile ? hostileRow : heldRow)(s));
      el.replaceChildren(...rows.map((r) => r.el));
      el.classList.toggle('hidden', !sites);
    });
    for (const r of rows) r.update();
  } };
}
