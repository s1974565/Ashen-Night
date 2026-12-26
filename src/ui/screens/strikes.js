// Strike cards of the preparation screens, and the picker that sorts them by job.
import { JOBS, LOADOUT_SLOTS, STRIKES, STRIKE_GROWTH } from '../../config/index.js';
import { TOP_LEVEL, strikeAt } from '../../core/arsenal.js';
import { laneHalf, salvoCount, salvoSpan } from '../../sim/salvo.js';
import { T } from '../../text/index.js';
import { codeEl, h } from '../dom.js';
import { strikeIcon } from '../icons.js';
import { card, pickable, pill, pips } from './cards.js';

/** From which value on a meter shows one more pip. */
const STEPS = {
  damage: [1, 200, 600, 1000, 2500], area: [0, 1e5, 2e5, 4e5, 8e5], ap: [0, 3, 4, 5, 7], stay: [0, 3, 12, 30, 55], wait: [0, 25, 50, 75, 100],
};
const WINDOW = 5; // s: what burns or shoots for longer counts with this much of its damage, next to what hits at once

const circle = (r) => Math.PI * r * r;

/** How a strike of each kind does its work: {area (square units it covers), hit (what it does to one machine in there), stay (s)}. */
const WORK = {
  salvo(def) {
    const { damage, splash, spread, length } = def;
    const area = spread ? circle(spread) : length * laneHalf(def) * 2;
    return { area, hit: (damage * salvoCount(def) * circle(splash)) / area, stay: salvoSpan(def) };
  },
  lasting: ({ dps, damage, radius, life }) => ({ area: circle(radius), hit: dps ? dps * Math.min(WINDOW, life) : damage, stay: life }),
  sentry: ({ damage, rate, ammo, range }) => ({ area: circle(range), hit: damage * rate * WINDOW, stay: ammo / rate }),
  rail: ({ damage, shots, radius }) => ({ area: circle(radius), hit: damage * shots, stay: 0 }),
  wing: ({ damage, rate, craft, range, life }) => ({ area: circle(range), hit: damage * rate * craft * WINDOW, stay: life }),
  squad: () => ({ stay: Infinity }), // until they are broken
};
const KINDS = { strafe: 'salvo', carpet: 'salvo', barrage: 'salvo', airstrike: 'salvo', sentry: 'sentry', rail: 'rail', squad: 'squad', wing: 'wing' };

/** What sets strikes apart, in pips. */
function metersOf(def) {
  const words = T.screens.cards, { area, hit, stay } = WORK[KINDS[def.kind] ?? 'lasting'](def);
  return [
    { label: words.damage, pips: pips(hit, STEPS.damage) },
    { label: words.area, pips: pips(area, STEPS.area) },
    { label: words.ap, pips: pips(def.ap, STEPS.ap), text: def.ap },
    { label: words.stay, pips: pips(stay, STEPS.stay) },
    { label: words.wait, pips: pips(def.cooldown, STEPS.wait), text: T.screens.seconds(def.cooldown), wait: true },
  ];
}

const jobPill = ({ job }) => h('span', { class: 'pill job', style: `--c:${JOBS[job].color}` }, JOBS[job].name);

/** Card of a strike at an upgrade level; how: {tags (after its name: its job, unless a heading has said it), plus what else card() takes}. */
export function strikeCard(id, { level = 0, tags = [jobPill(STRIKES[id])], ...how } = {}) {
  const def = strikeAt(id, level), { name, desc, weak, color, code } = def;
  return card({ icon: strikeIcon(def), color, name, desc, weak, tags,
    meters: metersOf(def), under: codeEl(code), ...how });
}

/** The way back into a mech is always along and has nothing to choose by. */
function recallCard() {
  const { name, desc, color, code } = STRIKES.mechdrop;
  return card({ icon: strikeIcon(STRIKES.mechdrop), color, name, desc, cls: 'given', end: codeEl(code) });
}

const levelPill = (level) => pill(`${level}/${TOP_LEVEL}`);

/** What upgrades add to the strikes taken along, a card each; endOf(id, level) gives how a card ends. */
export const growthCards = (loadout, levels, endOf) => loadout.map((id) => {
  const { name, color } = STRIKES[id], { trait, step } = STRIKE_GROWTH[id], level = levels[id] || 0;
  return card({ icon: strikeIcon(STRIKES[id]), color, name, tags: [levelPill(level)], desc: T.growth[trait](step), ...endOf(id, level) });
});

/** Cards by job that toggle ids in `selected` (up to LOADOUT_SLOTS), then onChange(next); `levels` are those of the upgrades. */
export function strikePicker(click, ids, selected, levels, onChange) {
  const toggle = (id) => () => {
    click();
    if (selected.includes(id)) onChange(selected.filter((x) => x !== id));
    else if (selected.length < LOADOUT_SLOTS) onChange([...selected, id]);
  };
  const pick = (id) => {
    const on = selected.includes(id);
    const level = levels[id] || 0, tags = [STRIKES[id].story && pill(T.screens.cards.story), level > 0 && levelPill(level)];
    return strikeCard(id, { level, cls: on ? 'sel' : '', tags, ...pickable(id, on, toggle(id)) });
  };
  const groups = Object.entries(JOBS).map(([job, look]) => ({ ...look, ids: ids.filter((id) => STRIKES[id].job === job) }))
    .filter((group) => group.ids.length);
  return [...groups.flatMap(({ name, color, ids: own }) => [h('div', { class: 'job-head', style: `--c:${color}` }, name), ...own.map(pick)]), recallCard()];
}
