// What bounces off: the rule of penetration and armour in one line, and the machines the first gun does not get through.
import { ARMOR, ENEMIES, FIRST_WEAPON, WEAPONS } from '../../config/index.js';
import { T } from '../../text/index.js';
import { h } from '../dom.js';
import { pill } from './cards.js';

const THICK = Object.values(ENEMIES).filter(({ armor }) => armor > WEAPONS[FIRST_WEAPON].ap).sort((a, b) => a.armor - b.armor);

/** The guide under the cards of guns and strikes, which tell their penetration. */
export const armorGuide = () => h('div', { class: 'note armor-guide' },
  h('div', {}, T.screens.cards.armorRule(Math.round(ARMOR.equal * 100))),
  h('div', { class: 'levels' }, h('span', {}, T.screens.cards.armor), THICK.map(({ name, armor }) => pill(`${name} ${armor}`))));
