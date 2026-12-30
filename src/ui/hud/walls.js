// The swarm's walls on the panel (world.breach): a line for each from the outside in, always all of them, with how many of its gates and of the nests in the field before it are left, and the large base
// behind them. One gate is the way through; its other gates and the nests are the player's choice, and so says the line under them.
import { BASES, BREACH } from '../../config/index.js';
import { breachDone } from '../../sim/director.js';
import { T } from '../../text/index.js';
import { createDiff, h } from '../dom.js';

const standing = (gates) => gates.filter((g) => !g.dead).length;
const alive = (bases) => bases.filter((b) => b.state !== 'done').length;

/** How it stands with place `i` of them, the large base being the last: 'past', 'now' or 'next'. */
const stateOf = ({ breach: { index } }, i) => (i < index ? 'past' : i === index ? 'now' : 'next');

/** What the lines say: [{name, state, gates: [left, of], nests: [left, of]}], and the large base with neither. */
export function wallLines(world) {
  const { lines } = world.breach;
  return [
    ...lines.map(({ gates, bases }, i) => ({ name: BREACH.lines[i].short, state: stateOf(world, i), gates: [standing(gates), gates.length], nests: [alive(bases), bases.length] })),
    { name: BASES.sizes.large.label, state: breachDone(world) ? 'past' : stateOf(world, lines.length) },
  ];
}

/** They as a table: {el, update()}. */
export function createWalls(world) {
  const set = createDiff(), { gates, nests, rule } = T.hud.walls, columns = ['gates', 'nests'];
  const rows = wallLines(world).map((line) => {
    const cells = columns.map((key) => h('span', { class: 'n' }, line[key] ? '' : null));
    return { cells, el: h('div', { class: 'wall' }, h('b', { class: 'ic' }), h('span', { class: 'nm' }, line.name), ...cells) };
  });
  const hint = h('div', { class: 'rule' }, rule);
  const el = h('div', { class: 'walls' }, h('div', { class: 'wall head' }, h('span'), h('span'), h('span', {}, gates), h('span', {}, nests)), ...rows.map((r) => r.el), hint);
  return { el, update() {
    wallLines(world).forEach((line, i) => {
      const { el: row, cells } = rows[i];
      set(`state${i}`, line.state, (v) => { row.dataset.state = v; });
      columns.forEach((key, k) => {
        if (!line[key]) return;
        const [left, of] = line[key];
        set(`${key}${i}`, left, () => {
          cells[k].textContent = `${left}/${of}`;
          cells[k].classList.toggle('none', !left);
        });
      });
    });
    set('rule', world.breach.index < world.breach.lines.length, (v) => hint.classList.toggle('hidden', !v));
  } };
}
