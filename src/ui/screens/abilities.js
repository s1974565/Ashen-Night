// What the mech can learn, on the campaign's preparation screen.
import { ABILITIES, MISSIONS } from '../../config/index.js';
import { hasAbility } from '../../core/campaign.js';
import { T } from '../../text/index.js';
import { h } from '../dom.js';
import { abilityIcon } from '../icons.js';
import { card, pill, remark } from './cards.js';

const COLOR = '#8cc6dc';

/** Cards of all abilities on the eve of `night`; what can be bought ends with buy(id): {cls, end}. */
export function abilityCards(campaign, night, buy) {
  const words = T.screens.cards, has = (id) => hasAbility(campaign, id, night);
  /** Which part of the card tells how one comes by it. */
  function state(id) {
    const { night: from, needs } = ABILITIES[id];
    if (has(id)) return { tags: from === night ? [pill(words.unlocked, 'new')] : [], end: remark(words.equipped) };
    if (from) return { cls: 'locked', end: remark(words.opensAt(MISSIONS[from].title.split(' · ')[0])) };
    if (needs && !has(needs)) return { cls: 'locked', end: remark(words.needs(ABILITIES[needs].name)) };
    return buy(id);
  }
  return Object.entries(ABILITIES).map(([id, { name, desc, key }]) => {
    const { tags = [], ...rest } = state(id);
    return card({ icon: abilityIcon(id), color: COLOR, name, tags: [h('kbd', {}, key), ...tags], desc, ...rest });
  });
}
