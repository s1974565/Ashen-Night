// The choice of the main gun: one card for each, those not owned with what they cost.
import { WEAPONS } from '../../config/index.ts';
import { T } from '../../text/index.ts';
import { weaponIcon } from '../icons.ts';
import { MOST, card, pickable, levelPips } from './cards.ts';
import type { Weapon } from '../../sim/types.ts';
import type { CardOptions } from './cards.ts';

/** What one shot does to a machine it hits: all of its pellets and its burst. */
const hitOf = ({ damage, pellets = 1, blast = 0 }: Weapon) => damage * pellets + blast;
/** What a gun does in a second of steady fire, its reloads with it. */
const perSecond = (gun: Weapon) => hitOf(gun) * (gun.mag && gun.reload !== undefined ? gun.mag / (gun.mag / gun.rate + gun.reload) : gun.rate);

const SPAN = 4; // guns that differ by less than so many times do not get the whole row between them

/** Pips that set the guns apart: the least of them has one, and each further one stands for the same factor. */
function apart(valueOf: (weapon: Weapon) => number) {
  const values = Object.values(WEAPONS).map(valueOf), least = Math.min(...values), span = Math.max(SPAN, Math.max(...values) / least);
  return (gun: Weapon) => 1 + Math.round((MOST - 1) * (Math.log(valueOf(gun) / least) / Math.log(span)));
}
const SCALES = { hit: apart(hitOf), dps: apart(perSecond), range: apart(({ range }) => range) };

const metersOf = (gun: Weapon, words = T.screens.cards) => [
  { label: words.hit, pips: SCALES.hit(gun) }, { label: words.dps, pips: SCALES.dps(gun) },
  { label: words.ap, pips: levelPips(gun.ap) }, { label: words.range, pips: SCALES.range(gun) },
];

/** Cards of all main guns; `owned` ones can be picked (onPick(id)), the others end with buy(id): {cls, end}. */
export function weaponPicker(click: () => void, owned: string[], current: string, onPick: (id: string) => void, buy: (id: string) => CardOptions) {
  const pick = (id: string) => () => {
    click();
    onPick(id);
  };
  return Object.values(WEAPONS).map((gun) => {
    const { id, name, color, desc } = gun, on = id === current;
    return card({ icon: weaponIcon(id), color, name, desc, meters: metersOf(gun),
      ...(owned.includes(id) ? { cls: on ? 'on' : '', ...pickable(id, on, pick(id)) } : buy(id)) });
  });
}
