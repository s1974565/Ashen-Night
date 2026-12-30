// The rows on the preparation of a night from the menu that say how the nights before it went, and let the player pick another result (story/results.ts).
import { T } from '../text/index.ts';
import { h } from './dom.ts';
import { lockIcon } from './icons.ts';
import type { Kit } from './screens/kit.ts';
import type { StoryResults } from '../story/results.ts';

type ResultRow = StoryResults['rows'][number];

/** createResultRows(kit, results, onChange) -> its node. onChange(): after a pick. The player's own record is marked with a dot, and one button goes back to it;
 * what they have never chosen in the story is locked. */
export function createResultRows({ button }: Pick<Kit, 'button'>, results: StoryResults, onChange: () => void) {
  const words = T.orders.results, labels = words.rows as Record<string, readonly [string, Record<string, string>]>, el = h('div', { class: 'outcomes' });

  /** Draw it anew after a change; the focus stays where it was, or goes to what is on in that row. */
  function change(act: () => void, row: string | null = null) {
    act();
    render();
    if (row) el.querySelector<HTMLElement>(`[data-row="${row}"] .on`)?.focus({ preventScroll: true });
    onChange();
  }

  function optionOf(id: string, { name, own, on, locked }: ResultRow['options'][number]) {
    const buttonEl = button(
      [locked && h('span', { class: 'lock', html: lockIcon }), labels[id][1][name] ?? words.count(name), own && h('i', { title: words.record })],
      () => change(() => results.pick(id, name), id), { 'aria-pressed': String(on), disabled: locked }
    );
    buttonEl.classList.toggle('on', on);
    return buttonEl;
  }

  function rowOf({ id, options, gain }: ResultRow) {
    return h('li', { 'data-row': id },
      h('span', { class: 'about' }, labels[id][0]),
      h('div', { class: 'seg' }, options.map((option) => optionOf(id, option))),
      h('span', { class: `gain ${gain ? '' : 'none'}` }, gain || (id === 'place' ? '' : words.nothing))); // where one goes is told by the goals below
  }

  function render() {
    const { rows } = results;
    el.replaceChildren(
      h('h3', {}, words.head, !results.recorded ? null : results.changed
        ? button([h('i'), words.restore], () => change(() => results.restore()), { quiet: true }) : h('span', { class: 'mark' }, h('i'), words.record)),
      h('ul', {}, rows.map(rowOf)),
      ...(rows.some(({ options }) => options.some((option) => option.locked)) ? [h('div', { class: 'muted' }, words.locked)] : []));
  }

  render();
  return el;
}
