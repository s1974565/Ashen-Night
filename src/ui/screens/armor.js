// The armour of those the player has met, in the same marks as the penetration on the cards above.
import { ENEMIES } from '../../config/index.js';
import { T } from '../../text/index.js';
import { h } from '../dom.js';
import { foeIcon } from '../icons.js';
import { metFoes } from '../met.js';
import { levelPips, meter } from './cards.js';
import { sectionHead } from './kit.js';

/** The section for the preparation of a night of the running story, or without one (metFoes); nothing before the first of them has been met. */
export function armorSection(night) {
  const met = metFoes(night).sort((a, b) => ENEMIES[a].armor - ENEMIES[b].armor);
  return met.length ? [sectionHead(T.screens.cards.armor),
    h('div', { class: 'foes' }, met.map((foe) => h('div', { class: 'foe' }, h('span', { class: 'ic', html: foeIcon(foe) }), meter({ label: ENEMIES[foe].name, pips: levelPips(ENEMIES[foe].armor) }))))] : [];
}
