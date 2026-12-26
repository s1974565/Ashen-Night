// What the setups of the free modes share: rows of options, the difficulty, and the main gun and strikes to take along.
import { DIFFICULTY, FIRST_LOADOUT, FIRST_WEAPON, LOADOUT_SLOTS, STRIKE_LEVELS, WEAPONS } from '../../config/index.js';
import { TOP_LEVEL } from '../../core/arsenal.js';
import { LOADOUT_STRIKES } from '../../core/campaign.js';
import { h } from '../dom.js';
import { armorGuide } from './armor.js';
import { panel } from './kit.js';
import { growthCards, strikePicker } from './strikes.js';
import { weaponPicker } from './weapons.js';

const FREE = STRIKE_LEVELS.free;
const spent = (levels) => Object.values(levels).reduce((sum, n) => sum + n, 0);
/** The levels of the strikes in `loadout` alone, or none at all where they are more than are free. */
function levelsOf(levels, loadout) {
  const kept = Object.fromEntries(loadout.filter((id) => levels[id] > 0).map((id) => [id, Math.min(levels[id], TOP_LEVEL)]));
  return spent(kept) > FREE ? {} : kept;
}

export const optionRow = (label, control) => h('div', { class: 'opt-row' }, h('div', { class: 'k' }, label), control);

/** Difficulty, main gun, loadout and strike upgrades of the last setup, with whatever this version does not know replaced. */
export function knownSetup({ difficulty, weapon, loadout = [], strikeLevels = {} }, usual) {
  const known = loadout.filter((id) => LOADOUT_STRIKES.includes(id)), picked = (known.length ? known : FIRST_LOADOUT).slice(0, LOADOUT_SLOTS);
  return { difficulty: DIFFICULTY[difficulty] ? difficulty : usual, weapon: WEAPONS[weapon] ? weapon : FIRST_WEAPON,
    loadout: picked, strikeLevels: levelsOf(strikeLevels, picked) };
}

/** Buttons that set setup.difficulty. */
export const difficultyRow = ({ segmented }, setup) => optionRow('난이도',
  segmented(Object.entries(DIFFICULTY).map(([id, d]) => [id, d.label]), setup.difficulty, (id) => { setup.difficulty = id; }));

/** Show the last step of a setup: any main gun and any strikes at all, up to the slots, and STRIKE_LEVELS.free upgrades among them,
 * kept in setup.weapon, setup.loadout and setup.strikeLevels. how: {eyebrow, tags (node or null), onBack, onGo}. */
export function showLoadoutStep({ click, show, button }, setup, { eyebrow, tags = null, onBack, onGo }) {
  const guns = h('div', { class: 'card-grid' }), list = h('div', { class: 'card-grid' }), growth = h('div', { class: 'card-grid' });
  const count = h('span'), left = h('span');
  const go = button('출격', onGo, { primary: true });
  const arm = (weapon) => {
    setup.weapon = weapon;
    guns.replaceChildren(...weaponPicker(click, Object.keys(WEAPONS), weapon, arm));
  };
  /** One level more or less; a button that is gone for good or pressed again keeps the keyboard's place on its card. */
  function levelButtons(id, level) {
    const change = (by) => () => {
      setup.strikeLevels = levelsOf({ ...setup.strikeLevels, [id]: level + by }, setup.loadout);
      pick(setup.loadout);
      const again = growth.children[setup.loadout.indexOf(id)].querySelectorAll('.btn');
      (again[by > 0 ? 1 : 0].disabled ? again[by > 0 ? 0 : 1] : again[by > 0 ? 1 : 0]).focus({ preventScroll: true });
    };
    return { end: h('div', { class: 'steps' },
      button('−', change(-1), { disabled: !level, 'aria-label': '강화 빼기' }),
      button('+', change(1), { disabled: level === TOP_LEVEL || spent(setup.strikeLevels) === FREE, 'aria-label': '강화' })) };
  }
  const pick = (loadout) => {
    setup.loadout = loadout;
    setup.strikeLevels = levelsOf(setup.strikeLevels, loadout);
    list.replaceChildren(...strikePicker(click, LOADOUT_STRIKES, loadout, setup.strikeLevels, pick));
    growth.replaceChildren(...growthCards(loadout, setup.strikeLevels, levelButtons));
    left.textContent = `${spent(setup.strikeLevels)}/${FREE}`;
    count.textContent = `${loadout.length}/${LOADOUT_SLOTS}`;
    go.disabled = !loadout.length;
  };
  arm(setup.weapon);
  pick(setup.loadout);
  show(panel({ width: 980, share: 96 },
    h('div', { class: 'eyebrow' }, eyebrow),
    h('h2', {}, '무엇을 들고 갈까요?'),
    tags,
    h('div', { class: 'sec' }, '주무기'), guns,
    h('div', { class: 'sec' }, '폭격 선택 (', count, ')'), list,
    h('div', { class: 'sec' }, '폭격 강화 (', left, ')'), growth,
    armorGuide(),
    h('div', { class: 'row actions' }, button('뒤로', onBack), go)));
}
