// Perk pick cards for free-play breathers: three slim cards low in the view (keys 1/2/3, or a click while the pointer
// is free), a countdown to the automatic pick of the first card, and a short linger on the chosen one.
// Reads world.picks {options [{id, name, desc, level (after the pick)}], t} and world.perks {id: level} (gameplay).
import { CONTROLS, PICKS_UI } from '../../config/index.js';
import { T } from '../../text/index.js';
import { h, createDiff, keyLabel } from '../dom.js';

const KEYS = CONTROLS.pick.map((keys) => keyLabel(keys[0]));
const clip = (s, n) => (s && s.length > n ? s.slice(0, n - 1) + '…' : s || '');

/** Creates the card row; `el` goes into the HUD. */
export function createPicks() {
  const set = createDiff();
  const cards = h('div', { class: 'cards' });
  const foot = h('div', { class: 'foot' });
  const el = h('div', { class: 'hud-picks hidden' }, h('div', { class: 'head' }, T.hud.picks.title), cards, foot);
  let key = '', options = [], closeAt = 0, chosen = null;

  function build(list, perks) {
    options = list;
    chosen = null;
    cards.textContent = '';
    list.forEach((o, i) => {
      const lv = (o.level ?? (perks?.[o.id] || 0) + 1) - 1; // level held now
      cards.append(h('div', { class: 'card', 'data-pick': i, 'data-id': o.id },
        h('kbd', {}, KEYS[i] ?? i + 1),
        h('div', { class: 'tx' }, h('div', { class: 'nm' }, o.name, lv ? h('span', { class: 'lv' }, ` ${lv} → ${lv + 1}`) : null),
          h('div', { class: 'ds' }, clip(o.desc, PICKS_UI.maxDesc)))));
    });
    el.classList.remove('done');
  }

  /** The sim took a pick (by the player or automatically): light that card and close shortly after. Returns its name. */
  function picked(ev, now) {
    chosen = ev.id;
    closeAt = now + PICKS_UI.pickedLife;
    for (const c of cards.children) c.classList.toggle('chosen', c.dataset.id === ev.id);
    el.classList.add('done');
    return ev.name || options.find((o) => o.id === ev.id)?.name;
  }

  function update(w, now) {
    const pk = w.picks?.options?.length ? w.picks : null;
    if (pk) {
      const k = pk.options.map((o) => o.id).join(',');
      if (k !== key) { key = k; build(pk.options, w.perks); }
    } else key = ''; // the next offer rebuilds even with the same options
    const open = !!pk && !chosen;
    if (open) {
      set('foot', Math.ceil(pk.t ?? 0), (v) => { foot.textContent = v > 0 ? T.hud.picks.auto(v) : ''; });
    }
    set('show', open || now < closeAt, (v) => el.classList.toggle('hidden', !v));
  }

  return { el, update, picked };
}
