// What the mech can learn, on the campaign's preparation screen.
import { ABILITIES } from '../../config/index.js';
import { T } from '../../text/index.js';
import { h } from '../dom.js';
import { abilityIcon } from '../icons.js';
import { card, remark } from './cards.js';

const COLOR = '#8cc6dc';

/** Cards of all abilities; what can be bought ends with buy(id): {cls, end}. */
export const abilityCards = (campaign, buy) => Object.entries(ABILITIES).map(([id, { name, desc, key }]) => card({
  icon: abilityIcon(id), color: COLOR, name, tags: [h('kbd', {}, key)], desc, ...campaign.abilities.includes(id) ? { end: remark(T.screens.cards.equipped) } : buy(id),
}));
