// The swarm's walls on the panel (world.breach): a line for each from the outside in, always all of them, with how many of its gates and of the nests in the field before it are left, and the large base
// behind them. One gate is the way through; its other gates and the nests are the player's choice, and so says the line under them.
import { BASES, BREACH } from '../../config/index.ts';
import { breachDone } from '../../sim/director.ts';
import { T } from '../../text/index.ts';
import { createDiff, h } from '../dom.ts';
import type { World } from '../../sim/types.ts';

const standing = (gates: { dead?: boolean }[]) => gates.filter((gate) => !gate.dead).length;
const alive = (bases: { state: string }[]) => bases.filter((baseEntry) => baseEntry.state !== 'done').length;

/** How it stands with place `i` of them, the large base being the last: 'past', 'now' or 'next'. */
const stateOf = (current: number, index: number) => (index < current ? 'past' : index === current ? 'now' : 'next');

/** What the lines say: [{name, state, gates: [left, of], nests: [left, of]}], and the large base with neither. */
export function wallLines(world: World): {name: string; state: string; gates?: number[]; nests?: number[]}[] {
  if (!world.breach) return [];
  const { lines, index: current } = world.breach;
  return [
    ...lines.map(({ gates, bases }, index) => ({
      name: BREACH.lines[index].short, state: stateOf(current, index), gates: [standing(gates), gates.length],
      nests: [alive(bases), bases.length]
    })),
    { name: BASES.sizes.large.label, state: breachDone(world) ? 'past' : stateOf(current, lines.length) },
  ];
}

/** They as a table: {el, update()}. */
export function createWalls(world: World) {
  const set = createDiff(), { gates, nests, rule } = T.hud.walls, columns = ['gates', 'nests'] as const;
  const rows = wallLines(world).map((line) => {
    const cells = columns.map((key) => h('span', { class: 'n' }, line[key] ? '' : null));
    return { cells, el: h('div', { class: 'wall' }, h('b', { class: 'ic' }), h('span', { class: 'nm' }, line.name), ...cells) };
  });
  const hint = h('div', { class: 'rule' }, rule);
  const el = h('div', { class: 'walls' }, h('div', { class: 'wall head' }, h('span'), h('span'), h('span', {}, gates), h('span', {}, nests)), ...rows.map((row) => row.el), hint);
  return { el, update() {
    wallLines(world).forEach((line, index) => {
      const { el: row, cells } = rows[index];
      set(`state${index}`, line.state, (value) => { row.dataset.state = value; });
      columns.forEach((key, column) => {
        if (!line[key]) return;
        const [left, of] = line[key];
        set(`${key}${index}`, left, () => {
          cells[column].textContent = `${left}/${of}`;
          cells[column].classList.toggle('none', !left);
        });
      });
    });
    const { breach } = world;
    set('rule', !!breach && breach.index < breach.lines.length, (value) => hint.classList.toggle('hidden', !value));
  } };
}
