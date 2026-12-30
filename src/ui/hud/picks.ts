// Perk pick cards for free-play breathers: three slim cards low in the view (keys 1/2/3, or a click while the pointer
// is free), a countdown to the automatic pick of the first card, and a short linger on the chosen one.
// Reads world.picks {options [{id, name, desc, level (after the pick)}], t} and world.perks {id: level} (gameplay).
import { CONTROLS, PICKS_UI } from '../../config/index.ts';
import { T } from '../../text/index.ts';
import { h, createDiff, keyLabel } from '../dom.ts';
import type { World } from '../../sim/types.ts';

type Selection = { id: string; level?: number; name: string; desc: string };

const KEYS = CONTROLS.pick.map((keys) => keyLabel(keys[0]));
const clip = (text: string, limit: number) => (text && text.length > limit ? text.slice(0, limit - 1) + '…' : text || '');

/** Creates the card row; `el` goes into the HUD. */
export function createPicks() {
  const set = createDiff();
  const cards = h('div', { class: 'cards' });
  const foot = h('div', { class: 'foot' });
  const el = h('div', { class: 'hud-picks hidden' }, h('div', { class: 'head' }, T.hud.picks.title), cards, foot);
  let key = '', options: Selection[] = [], closeAt = 0, chosen: string | null = null;

  function build(list: Selection[], perks: World['perks']) {
    options = list;
    chosen = null;
    cards.textContent = '';
    list.forEach((option, index) => {
      const lv = (option.level ?? (perks?.[option.id] || 0) + 1) - 1; // level held now
      cards.append(h('div', { class: 'card', 'data-pick': index, 'data-id': option.id },
        h('kbd', {}, KEYS[index] ?? index + 1),
        h('div', { class: 'tx' }, h('div', { class: 'nm' }, option.name, lv ? h('span', { class: 'lv' }, ` ${lv} → ${lv + 1}`) : null),
          h('div', { class: 'ds' }, clip(option.desc, PICKS_UI.maxDesc)))));
    });
    el.classList.remove('done');
  }

  /** The sim took a pick (by the player or automatically): light that card and close shortly after. Returns its name. */
  function picked(ev: { id: string; name?: string }, now: number) {
    chosen = ev.id;
    closeAt = now + PICKS_UI.pickedLife;
    for (const card of cards.children) card.classList.toggle('chosen', (card as HTMLElement).dataset.id === ev.id);
    el.classList.add('done');
    return ev.name || options.find((option) => option.id === ev.id)?.name;
  }

  function update(world: World, now: number) {
    const pk = world.picks?.options?.length ? world.picks : null;
    if (pk) {
      const signature = pk.options.map((option) => option.id).join(',');
      if (signature !== key) { key = signature; build(pk.options, world.perks); }
    } else key = ''; // the next offer rebuilds even with the same options
    const open = !!pk && !chosen;
    if (open) {
      set('foot', Math.ceil(pk.t ?? 0), (value) => { foot.textContent = value > 0 ? T.hud.picks.auto(value) : ''; });
    }
    set('show', open || now < closeAt, (value) => el.classList.toggle('hidden', !value));
  }

  return { el, update, picked };
}
