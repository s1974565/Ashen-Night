// Strike cards of the preparation screens, and the picker that sorts them by job.
import { ALLIES, JOBS, STRIKES, STRIKE_GROWTH, TURRETS } from '../../config/index.js';
import { TOP_LEVEL, strikeAt } from '../../core/arsenal.js';
import { laneHalf, salvoCount, salvoSpan } from '../../sim/salvo.js';
import { T } from '../../text/index.js';
import { codeEl, h } from '../dom.js';
import { strikeIcon } from '../icons.js';
import { card, pickable, levelPips, pill, pips, remark } from './cards.js';

/** From which value on a meter shows one more pip. */
const STEPS = {
  damage: [1, 400, 1000, 3000, 8000], area: [0, 1e5, 2e5, 4e5, 8e5], stay: [0, 3, 12, 30, 55],
};
const WINDOW = 5; // s: what burns or shoots for longer counts with this much of its damage, next to what hits at once

const circle = (r) => Math.PI * r * r;

/** What one ally deals out a second, loading included. */
const firepower = ({ damage, rate, mag, reload: [least, most] }) => (damage * mag) / (mag / rate + (least + most) / 2);

/** How a strike of each kind does its work: {area (square units it covers), hit (what it does to one machine in there), stay (s), ap (where the strike has none of its own)}. */
const WORK = {
  salvo(def) {
    const { damage, blast = damage, splash, spread, length } = def;
    const area = spread ? circle(spread) : length * laneHalf(def) * 2;
    return { area, hit: (blast * salvoCount(def) * circle(splash)) / area, stay: salvoSpan(def) };
  },
  lasting: ({ dps, damage, radius, life }) => ({ area: circle(radius), hit: dps ? dps * Math.min(WINDOW, life) : damage, stay: life }),
  sentry({ guns }) {
    const all = guns.map((id) => TURRETS[id]);
    return { area: circle(all[0].range), hit: all.reduce((sum, { damage, rate }) => sum + damage * rate * WINDOW, 0), stay: all[0].ammo / all[0].rate };
  },
  rail: ({ damage, shots }) => ({ area: 1, hit: damage * shots, stay: 0 }),
  wing: ({ damage, rate, craft, range, life }) => ({ area: circle(range), hit: damage * rate * craft * WINDOW, stay: life }),
  squad({ force }) { // until they are broken; their best gun says what they get through
    const all = Object.entries(force).map(([type, n]) => ({ n, ...ALLIES[type] }));
    return { hit: all.reduce((sum, o) => sum + o.n * firepower(o) * WINDOW, 0), stay: Infinity, ap: Math.max(...all.map((o) => o.ap)) };
  },
};
const KINDS = { strafe: 'salvo', carpet: 'salvo', barrage: 'salvo', airstrike: 'salvo', sentry: 'sentry', rail: 'rail', squad: 'squad', wing: 'wing' };

/** What sets strikes apart, in pips, and how long one waits for the next; what one has nothing of is left out. */
function metersOf(def) {
  const words = T.screens.cards, { area, hit, stay, ap = def.ap } = WORK[KINDS[def.kind] ?? 'lasting'](def);
  return [
    hit && { label: words.damage, pips: pips(hit, STEPS.damage) },
    area && { label: words.area, pips: pips(area, STEPS.area) },
    ap && { label: words.ap, pips: levelPips(ap) },
    stay && { label: words.stay, pips: pips(stay, STEPS.stay) },
    { label: words.wait, text: T.screens.seconds(def.cooldown) },
  ].filter(Boolean);
}

const jobPill = ({ job }) => pill(JOBS[job].name, 'job');

/** Card of a strike at an upgrade level; how: {tags (after its name: its job, unless a heading has said it), plus what else card() takes}. */
export function strikeCard(id, { level = 0, tags = [jobPill(STRIKES[id])], ...how } = {}) {
  const def = strikeAt(id, level), { name, desc, color, code } = def;
  return card({ icon: strikeIcon(def), color, name, desc, tags,
    meters: metersOf(def), under: codeEl(code), ...how });
}

/** The way back into a mech is always along and has nothing to choose by. */
function recallCard() {
  const { name, desc, color, code } = STRIKES.mechdrop;
  return card({ icon: strikeIcon(STRIKES.mechdrop), color, name, desc, cls: 'given', under: codeEl(code) });
}

const levelPill = (level) => pill(`${level}/${TOP_LEVEL}`);

/** What upgrades add to the strikes taken along, a card each; endOf(id, level) gives how a card ends. */
export const growthCards = (loadout, levels, endOf) => loadout.map((id) => {
  const { name, color } = STRIKES[id], { trait, step } = STRIKE_GROWTH[id], level = levels[id] || 0;
  return card({ icon: strikeIcon(STRIKES[id]), color, name, tags: [levelPill(level)], desc: T.growth[trait](step, Math.min(level, TOP_LEVEL - 1)), ...endOf(id, level) });
});

/** The end of the card of a strike that tonight does not allow. */
const closedNote = (parts) => h('div', { class: 'closed' }, remark(T.screens.cards.closed), parts ? h('b', {}, T.screens.cards.refunded(parts)) : null);

/** Cards by job that toggle ids in `selected`, then onChange(next); `levels` are those of the upgrades. slots: how many can be taken; allowed(id): whether it can be taken along at all; refunds: {id: parts} that came back for one that cannot. */
export function strikePicker(click, ids, selected, levels, onChange, { slots, allowed, refunds }) {
  const toggle = (id) => () => {
    click();
    if (selected.includes(id)) onChange(selected.filter((x) => x !== id));
    else if (selected.length < slots) onChange([...selected, id]);
  };
  const pick = (id) => {
    if (!allowed(id)) return strikeCard(id, { level: levels[id] || 0, tags: [], cls: 'locked', end: closedNote(refunds[id]) });
    const on = selected.includes(id);
    const level = levels[id] || 0, tags = [STRIKES[id].story && pill(T.screens.cards.story), level > 0 && levelPill(level)];
    return strikeCard(id, { level, cls: on ? 'sel' : '', tags, ...pickable(id, on, toggle(id)) });
  };
  const groups = Object.entries(JOBS).map(([job, { name }]) => ({ name, ids: ids.filter((id) => STRIKES[id].job === job) }))
    .filter((group) => group.ids.length);
  return [...groups.flatMap(({ name, ids: own }) => [h('div', { class: 'job-head' }, name), ...own.map(pick)]), recallCard()];
}
