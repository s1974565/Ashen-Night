// The choice of the main gun: one card for each, those not owned with what they cost.
import { WEAPONS } from '../../config/index.ts';
import { T } from '../../text/index.ts';
import { weaponIcon } from '../icons.ts';
import { card, pickable, levelPips, pips, sustainedRate } from './cards.ts';
import type { Weapon } from '../../sim/types.ts';
import type { CardOptions } from './cards.ts';

const PER_PIP = { hit: 200, dps: 500, range: 1500 };

function metersOf(gun: Weapon) {
  const words = T.screens.cards;
  const hit = gun.damage * (gun.pellets ?? 1) + (gun.blast ?? 0);
  const dps = hit * sustainedRate(gun.rate, gun.mag, gun.reload);
  return [
    { label: words.hit, pips: pips(hit, PER_PIP.hit) },
    { label: words.dps, pips: pips(dps, PER_PIP.dps) },
    { label: words.ap, pips: levelPips(gun.ap) },
    { label: words.range, pips: pips(gun.range, PER_PIP.range) },
  ];
}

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
