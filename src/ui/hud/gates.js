// What stands or falls tonight, a row for each: what a building or a gate of the player's side has left; where the swarm holds the gates (world.breach), its walls.
import { DEFENCE } from '../../config/index.js';
import { WORLD_HUD } from '../../config/ui.js';
import { isFallingBack, standOf, wallOf } from '../../sim/director.js';
import { T } from '../../text/index.js';
import { h, createDiff } from '../dom.js';
import { convoyRow } from './convoy.js';
import { exodusRow } from './exodus.js';
import { createRow } from './goalpanel.js';
import { healthLeft, stageOf } from './util.js';
import { createWalls } from './walls.js';

export { standOf, wallOf };

/** Everybody is on the way to the next line. Dawn ends that too. */
export const retreating = (w) => isFallingBack(w) && !w.dawn;
/** A wall of the swarm's has just fallen: a moment to gather before it goes on. */
export const gathering = (w) => w.breach?.lull > 0 && !w.dawn;
/** How bad it is for a gate: 0 fine, 1 low, 2 about to fall (DEFENCE.warnAt). */
export const troubleOf = (s) => stageOf(s, DEFENCE.warnAt);
export const underAttack = (s) => s.hp < s.maxHp && s.calm < WORLD_HUD.gate.hit;

const stateOf = (s) => (s.care && underAttack(s) ? T.hud.panel.underAttack : '');

/** A gate or building that has to stand. */
function heldRow(site) {
  const { el, set, show } = createRow('gate', site.name);
  return { el, update() {
    const state = stateOf(site), left = healthLeft(site);
    show(state ? `${state} · ${left}%` : `${left}%`, left);
    set('trouble', troubleOf(site), (v) => { el.dataset.trouble = v; });
  } };
}

/** What is fought over now: the gates of the line that is held, or the building of the night, or the carriers, or the walls of the swarm; null: nothing. */
function sitesNow(w) {
  if (w.dawn) return null;
  if (w.convoy) return w.trucks;
  if (w.breach) return w.breach.lines;
  if (w.defence) return isFallingBack(w) ? null : standOf(w).sites;
  return w.structures.some((s) => s.hp > 0) ? w.structures : null;
}

/** A row for each of them. */
export function createGateList(world) {
  const set = createDiff(), el = h('div', { class: 'gates hidden' });
  let rows = [];
  return { el, update() {
    set('sites', sitesNow(world), (sites) => {
      rows = !sites ? [] : world.convoy ? [convoyRow(world)] : world.breach ? [createWalls(world)] : sites.map(heldRow);
      if (world.exodus && sites) rows.push(exodusRow(world));
      el.replaceChildren(...rows.map((r) => r.el));
      el.classList.toggle('hidden', !sites);
    });
    for (const r of rows) r.update();
  } };
}
