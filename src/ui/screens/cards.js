// The cards that guns, strikes, abilities and upgrades are chosen and bought by.
import { h } from '../dom.js';

export const MOST = 5; // pips of every meter

/** Pips a value is worth: how many of the rising `steps` it has reached. */
export const pips = (value, steps) => steps.filter((step) => value >= step).length;

const gauge = (n) => h('span', { class: 'gauge' }, Array.from({ length: MOST }, (_, i) => h('i', { class: i < n ? 'on' : '' })));

/** Pips for a level of penetration or armour (config/armor.js): the very level, and all of them for whatever is above. */
export const levelPips = (level) => Math.min(MOST, level);

/** A label with a row of pips behind it, or with a `text` in their place. */
export const meter = ({ label, pips: n, text }) => h('span', { class: 'meter', role: 'img', 'aria-label': `${label} ${text ?? `${n}/${MOST}`}` },
  h('span', {}, label), text === undefined ? gauge(n) : h('b', {}, text));

export const pill = (text, cls = '') => h('span', { class: `pill ${cls}` }, text);

/** What a card's right end says when there is no button. */
export const remark = (text) => h('span', { class: 'muted' }, text);

/**
 * parts: {icon (markup), color, name, tags (after the name), desc, meters (what meter() takes), under (below the text),
 * end (its last part), cls, plus attributes}.
 */
export function card({ icon = null, color = null, name, tags = [], desc, meters = null, under = null, end = null, cls = '', ...attrs }) {
  return h('div', { class: `card ${cls}`, style: color && `--c:${color}`, ...attrs },
    icon && h('span', { class: 'ic', html: icon }),
    h('div', { class: 'grow' },
      h('div', { class: 'name' }, name, ...tags),
      h('div', { class: 'desc' }, desc),
      meters && h('div', { class: 'meters' }, meters.map(meter)),
      under),
    end);
}

/** Attributes of a card that is a toggle. The pick may draw the cards anew, so after a key the new one of this id takes the focus. */
export function pickable(id, picked, onPick) {
  function onkeydown(e) {
    if (e.code !== 'Space' && e.code !== 'Enter') return;
    e.preventDefault();
    onPick();
    document.querySelector(`.card[data-id=${id}]`)?.focus({ preventScroll: true });
  }
  return { 'data-id': id, role: 'button', tabindex: 0, 'aria-pressed': String(picked), onclick: onPick, onkeydown };
}
