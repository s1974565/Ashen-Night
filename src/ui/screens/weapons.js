// The choice of the main gun: one card for each, those not owned with what they cost.
import { WEAPONS } from '../../config/index.js';
import { weaponIcon } from '../icons.js';
import { card, pickable, pill, pips } from './cards.js';

/** From which value on a meter shows one more pip. */
const STEPS = { rate: [0, 2, 4, 6, 15], hit: [0, 50, 90, 150, 300], ap: [0, 3, 4, 5, 7], range: [0, 500, 700, 900, 1100] };

/** What one shot does to a machine it hits: all of its pellets, its burst and the fire it starts. */
const hitOf = ({ damage, pellets = 1, blast = 0, burn }) => damage * pellets + blast + (burn ? burn.dps * burn.time : 0);

const metersOf = (gun) => [
  { label: '연사', pips: pips(gun.rate, STEPS.rate) },
  { label: '한 발 피해', pips: pips(hitOf(gun), STEPS.hit) },
  { label: '관통', pips: pips(gun.ap, STEPS.ap), text: gun.ap },
  { label: '사거리', pips: pips(gun.range, STEPS.range) },
];

/** Cards of all main guns; `owned` ones can be picked (onPick(id)), the others end with buy(id): {cls, end}. */
export function weaponPicker(click, owned, current, onPick, buy) {
  const pick = (id) => () => {
    click();
    onPick(id);
  };
  return Object.values(WEAPONS).map((gun) => {
    const { id, name, role, color, desc } = gun, on = id === current;
    return card({ icon: weaponIcon(id), color, name, tags: [pill(role, 'role')], desc, meters: metersOf(gun),
      ...(owned.includes(id) ? { cls: on ? 'on' : '', ...pickable(id, on, pick(id)) } : buy(id)) });
  });
}
