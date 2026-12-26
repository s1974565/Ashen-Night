// The cards that guns, strikes, abilities and upgrades are chosen and bought by.
import { T } from '../../text/index.js';
import { h } from '../dom.js';

const MOST = 5; // pips of a meter

/** Pips a value is worth: how many of the five rising `steps` it has reached; undefined stays undefined. */
export const pips = (value, steps) => (value === undefined ? undefined : steps.filter((step) => value >= step).length);

/** A small bar of pips; {label, pips, text (behind them, or a line of its own without; a dash without either), wait: more is worse}. */
function meter({ label, pips: n, text = null, wait = false }) {
  const bar = n !== undefined, said = bar ? `${label} ${n}/${MOST}` : text === null ? T.screens.cards.none(label) : `${label} ${text}`;
  return h('span', { class: `meter ${wait ? 'wait' : ''} ${bar || text === null ? '' : 'wide'}`, role: 'img', 'aria-label': said },
    h('span', {}, label), bar && h('i', { style: `--fill:${n / MOST}` }), (!bar || text !== null) && h('b', {}, text ?? '–'));
}

export const pill = (text, cls = '') => h('span', { class: `pill ${cls}` }, text);

/** What a card's right end says when there is no button. */
export const remark = (text) => h('span', { class: 'muted' }, text);

/**
 * parts: {icon (markup), color, name, tags (after the name), desc, weak, meters (what meter() takes), under (below the text),
 * end (its last part), cls, plus attributes}.
 */
export function card({ icon = null, color = null, name, tags = [], desc, weak = null, meters = null, under = null, end = null, cls = '', ...attrs }) {
  return h('div', { class: `card ${cls}`, style: color && `--c:${color}`, ...attrs },
    icon && h('span', { class: 'ic', html: icon }),
    h('div', { class: 'grow' },
      h('div', { class: 'name' }, name, ...tags),
      h('div', { class: 'desc' }, desc),
      weak && h('div', { class: 'desc weak' }, h('b', {}, T.screens.cards.weak), weak),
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
