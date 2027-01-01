// The cards that guns, strikes, abilities and upgrades are chosen and bought by.
import { h } from '../dom.ts';
import type { Content } from '../dom.ts';

type Meter = { label: string } & ({ pips: number; text?: never } | { text: string; pips?: never });
export type CardOptions = { level?: number; tags?: Content[]; cls?: string; end?: Content } & Partial<ReturnType<typeof pickable>>;
interface Card extends CardOptions {
  name: string; desc: string; icon?: string | null; color?: string | null; meters?: Meter[] | null; under?: Content;
}

export const MOST = 5; // pips of every meter

export const pips = (value: number, perPip: number) => Math.min(MOST, Math.ceil(value / perPip));

/** Reload starts on the last shot, while that shot's firing interval is still running. */
export const sustainedRate = (rate: number, mag?: number, reload = 0) =>
  mag ? mag / ((mag - 1) / rate + Math.max(1 / rate, reload)) : rate;

const gauge = (filled: number) => h('span', { class: 'gauge' }, Array.from({ length: MOST }, (_, index) => h('i', { class: index < filled ? 'on' : '' })));

/** Pips for a level of penetration or armour (config/combat/armor.ts): the very level, and all of them for whatever is above. */
export const levelPips = (level: number) => pips(level, 1);

export const meter = ({ label, pips: filled, text }: Meter) => h('span', {
  class: 'meter', role: 'img', 'aria-label': `${label} ${text ?? `${filled}/${MOST}`}`,
}, h('span', {}, label), text === undefined ? gauge(filled) : h('b', {}, text));

export const pill = (text: string, cls = '') => h('span', { class: `pill ${cls}` }, text);

/** What a card's right end says when there is no button. */
export const remark = (text: string) => h('span', { class: 'muted' }, text);

/**
 * parts: {icon (markup), color, name, tags (after the name), desc, meters (what meter() takes), under (below the text),
 * end (its last part), cls, plus attributes}.
 */
export function card({ icon = null, color = null, name, tags = [], desc, meters = null, under = null, end = null, cls = '', ...attrs }: Card) {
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
export function pickable(id: string, picked: boolean, onPick: () => void) {
  function onkeydown(event: KeyboardEvent) {
    if (event.code !== 'Space' && event.code !== 'Enter') return;
    event.preventDefault();
    onPick();
    document.querySelector<HTMLElement>(`.card[data-id=${id}]`)?.focus({ preventScroll: true });
  }
  return { 'data-id': id, role: 'button', tabindex: 0, 'aria-pressed': String(picked), onclick: onPick, onkeydown };
}
