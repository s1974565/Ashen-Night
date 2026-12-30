// Rows below the main goal, tracking the sites, walls, convoy or station that matter now.
import { CONVOY, TRAIN } from '../../config/index.ts';
import { convoyLeft, isFallingBack, roadShare, standOf, stillWaiting } from '../../sim/director.ts';
import { T } from '../../text/index.ts';
import { createDiff, h } from '../dom.ts';
import { createRow } from './goalpanel.ts';
import { troubleOf, underAttack } from './goals.ts';
import { healthLeft, metres, stageOf } from './util.ts';
import { createWalls } from './walls.ts';
import type { Structure, Train, Truck } from '../../sim/director.ts';
import type { World } from '../../sim/types.ts';

/** A gate or building that has to stand. */
function heldRow(site: Structure) {
  const { el, set, show } = createRow('gate', site.name);
  function update() {
    const state = site.care && underAttack(site) ? T.hud.panel.underAttack : '';
    const left = healthLeft(site);
    show(state ? `${state} · ${left}%` : `${left}%`, left);
    set('trouble', troubleOf(site), (value) => { el.dataset.trouble = String(value); });
  }
  return { el, update };
}

function truckState(truck: Truck) {
  if (truck.state === 'arrived') return 'in';
  if (truck.state === 'lost') return 'out';
  return stageOf(truck, CONVOY.care.warnAt);
}

/** A lamp per carrier, how far the first has to go, and a tick at each roadblock. */
function convoyRow(world: World, convoy: NonNullable<World['convoy']>) {
  const { trucks } = world, diff = createDiff();
  const lamps = trucks.map(() => h('i', { class: 'lamp carrier' }));
  const { el, bar, show } = createRow('gate convoy', T.hud.marks.trucks);
  const ticks = convoy.blocks.map(({ at }) => h('i', { class: 'tick', style: `left:${(roadShare(world, at) * 100).toFixed(1)}%` }));
  el.append(h('div', { class: 'column' }, ...lamps.toReversed())); // it drives to the right, as on the bar
  bar.append(...ticks);

  function update() {
    trucks.forEach((truck, index) => diff(index, truckState(truck), (value) => { lamps[index].dataset.state = String(value); }));
    const [first] = convoyLeft(world);
    const label = first ? T.hud.panel.togo(metres(convoy.road.end - first.s)) : T.hud.panel.done;
    show(label, Math.round(roadShare(world, convoy.lead) * 1000) / 10);
    convoy.blocks.forEach(({ state }, index) => diff(`block${index}`, state, () => ticks[index].classList.toggle('gone', state === 'open')));
  }
  return { el, update };
}

function trainState(train: Train) {
  if (train.state === 'wreck') return 'out';
  if (train.state === 'away') return 'away';
  return stageOf(train, TRAIN.warnAt);
}

/** People still waiting at the station, losses and a lamp for each railway line. */
function stationRow(world: World, exodus: NonNullable<World['exodus']>, residents: NonNullable<World['residents']>) {
  const { trains } = world, diff = createDiff();
  const lamps = trains.map(() => h('i', { class: 'lamp carrier' }));
  const dead = h('div', { class: 'dead hidden' });
  const { el, show } = createRow('gate exodus', T.hud.panel.waiting);
  el.append(h('div', { class: 'column' }, ...lamps), dead);

  function update() {
    trains.forEach((train, index) => diff(index, trainState(train), (value) => { lamps[index].dataset.state = String(value); }));
    const waiting = stillWaiting(world);
    show(T.hud.panel.people(waiting.toLocaleString()), Math.round((100 * waiting) / exodus.total));
    diff('dead', residents.dead, (lost) => {
      dead.textContent = T.hud.panel.dead(lost.toLocaleString());
      dead.classList.toggle('hidden', !lost);
    });
  }
  return { el, update };
}

function heldSites(world: World) {
  if (world.defence) return isFallingBack(world) ? null : standOf(world).sites;
  return world.structures.some((site) => site.hp > 0) ? world.structures : null;
}

/** Keep the same rows until another group takes their place. Dawn clears the whole panel. */
export function createProgressRows(world: World) {
  const set = createDiff(), el = h('div', { class: 'gates hidden' });
  let rows: { el: HTMLElement; update(): void }[] = [];

  function update() {
    const { dawn, convoy, breach, exodus, residents } = world;
    const held = dawn || convoy || breach ? null : heldSites(world);
    const sites = dawn ? null : convoy ? world.trucks : breach ? breach.lines : held;
    set('sites', sites, () => {
      if (!sites) rows = [];
      else if (convoy) rows = [convoyRow(world, convoy)];
      else if (breach) rows = [createWalls(world)];
      else if (held) rows = held.map(heldRow);
      if (sites && exodus && residents) rows.push(stationRow(world, exodus, residents));
      el.replaceChildren(...rows.map((row) => row.el));
      el.classList.toggle('hidden', !sites);
    });
    for (const row of rows) row.update();
  }
  return { el, update };
}
