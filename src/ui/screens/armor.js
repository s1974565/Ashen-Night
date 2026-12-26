// What bounces off: the rule of penetration and armour in one line, and the machines the first gun does not get through.
import { ARMOR, ENEMIES, FIRST_WEAPON, WEAPONS } from '../../config/index.js';
import { h } from '../dom.js';
import { pill } from './cards.js';

const THICK = Object.values(ENEMIES).filter(({ armor }) => armor > WEAPONS[FIRST_WEAPON].ap).sort((a, b) => a.armor - b.armor);

/** The guide under the cards of guns and strikes, which tell their penetration. */
export const armorGuide = () => h('div', { class: 'note armor-guide' },
  h('div', {}, `관통이 장갑과 같으면 피해 ${Math.round(ARMOR.equal * 100)}%, 낮으면 튕겨요`),
  h('div', { class: 'levels' }, h('span', {}, '적 장갑'), THICK.map(({ name, armor }) => pill(`${name} ${armor}`))));
