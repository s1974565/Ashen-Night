// What the mech can learn, on the campaign's preparation screen.
import { ABILITIES, MISSIONS } from '../../config/index.js';
import { hasAbility } from '../../core/campaign.js';
import { h } from '../dom.js';
import { abilityIcon } from '../icons.js';
import { card, pill, remark } from './cards.js';

const COLOR = '#8cc6dc';

/** Cards of all abilities on the eve of `night`; what can be bought ends with buy(id): {cls, end}. */
export function abilityCards(campaign, night, buy) {
  const has = (id) => hasAbility(campaign, id, night);
  /** Which part of the card tells how one comes by it. */
  function state(id) {
    const { night: from, needs } = ABILITIES[id];
    if (has(id)) return { tags: from === night ? [pill('새로 열림', 'new')] : [], end: remark('장착됨') };
    if (from) return { cls: 'locked', end: remark(`${MISSIONS[from].title.split(' · ')[0]}에 열려요`) };
    if (needs && !has(needs)) return { cls: 'locked', end: remark(`${ABILITIES[needs].name} 필요`) };
    return buy(id);
  }
  return Object.entries(ABILITIES).map(([id, { name, desc, key }]) => {
    const { tags = [], ...rest } = state(id);
    return card({ icon: abilityIcon(id), color: COLOR, name, tags: [h('kbd', {}, key), ...tags], desc, ...rest });
  });
}
