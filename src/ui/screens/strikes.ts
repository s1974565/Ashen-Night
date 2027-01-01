// Strike cards of the preparation screens, and the picker that sorts them by job.
import { ALLIES, JOBS, STRIKES, STRIKE_GROWTH, TURRETS } from '../../config/index.ts';
import { TOP_LEVEL, strikeAt } from '../../core/campaign/arsenal.ts';
import { landsAt, laneHalf, salvoCount, salvoSpan } from '../../sim/salvo.ts';
import type { SalvoDef } from '../../sim/types.ts';
import { T } from '../../text/index.ts';
import { codeEl, h } from '../dom.ts';
import { strikeIcon } from '../icons.ts';
import { card, pickable, levelPips, pill, pips, remark, sustainedRate } from './cards.ts';
import type { CardOptions } from './cards.ts';

type Strike = typeof STRIKES[string];
const WINDOW = 5;
const PER_PIP = { damage: 3500, radius: 150, stay: 12 };

/** Count each impact and one layer of burning, independent of spread. */
function salvoWork(def: SalvoDef) {
  const radius = def.kind === 'strafe' || def.kind === 'airstrike'
    ? Math.sqrt(def.length * laneHalf(def) * 2 / Math.PI)
    : def.kind === 'fire' ? def.radius : def.spread;
  const count = salvoCount(def), span = salvoSpan(def);
  let rounds = count;
  if (span >= WINDOW) {
    rounds = 0;
    while (rounds < count && landsAt(def, rounds) < WINDOW) rounds++;
  }
  const burn = def.kind === 'fire' ? def.dps * Math.min(WINDOW, def.life) : 0;
  return { radius, damage: (def.blast ?? def.damage) * rounds + burn, stay: def.kind === 'fire' ? def.life : span };
}

function workOf(def: Strike): { damage: number; radius: number; stay: number; ap?: number } {
  switch (def.kind) {
    case 'strafe':
    case 'airstrike':
    case 'barrage':
    case 'carpet':
    case 'fire':
      return salvoWork(def);
    case 'sentry': {
      const guns = def.guns.map(id => TURRETS[id]);
      const damage = guns.reduce((sum, gun) => sum + gun.damage * Math.min(gun.ammo, gun.rate * WINDOW), 0);
      return { radius: Math.max(...guns.map(gun => gun.range)), damage, stay: Math.max(...guns.map(gun => gun.ammo / gun.rate)) };
    }
    case 'rail': // All rounds aim at one point. The shell's splash is secondary.
      return { radius: 1, damage: def.damage * Math.min(def.shots, Math.ceil(WINDOW / def.gap)), stay: (def.shots - 1) * def.gap };
    case 'wing':
      return { radius: def.range, damage: def.damage * def.rate * def.craft * Math.min(WINDOW, def.life), stay: def.life };
    case 'squad': {
      const units = Object.entries(def.force).map(([type, count]) => ({ count, ...ALLIES[type] }));
      const damage = units.reduce((sum, unit) => {
        const [min, max] = unit.reload;
        return sum + unit.count * unit.damage * sustainedRate(unit.rate, unit.mag, (min + max) / 2) * WINDOW;
      }, 0);
      return { radius: Math.max(...units.map(unit => unit.range)), damage, stay: Infinity, ap: Math.max(...units.map(unit => unit.ap)) };
    }
    case 'lance':
      return { radius: def.radius, damage: def.dps * Math.min(WINDOW, def.life), stay: def.life };
    case 'emp':
      return { radius: def.radius, damage: def.damage, stay: def.life };
    case 'resupply':
      return { radius: def.radius, damage: 0, stay: def.life };
    case 'armada':
    case 'mechdrop':
      return { radius: 0, damage: 0, stay: 0 };
  }
}

function metersOf(def: Strike) {
  const words = T.screens.cards, { radius, damage, stay, ap = def.ap ?? 0 } = workOf(def);
  return [
    { label: words.damage, pips: pips(damage, PER_PIP.damage) },
    { label: words.area, pips: pips(radius, PER_PIP.radius) },
    { label: words.ap, pips: levelPips(ap) },
    { label: words.stay, pips: pips(stay, PER_PIP.stay) },
    { label: words.wait, text: T.screens.seconds(def.cooldown) },
  ];
}

const jobPill = ({ job }: Strike) => pill(JOBS[job].name, 'job');

/** Card of a strike at an upgrade level; how: {tags (after its name: its job, unless a heading has said it), plus what else card() takes}. */
export function strikeCard(id: string, { level = 0, tags = [jobPill(STRIKES[id])], ...how }: CardOptions = {}) {
  const def = strikeAt(id, level), { name, desc, color, code } = def;
  return card({ icon: strikeIcon(def), color, name, desc, tags,
    meters: metersOf(def), under: codeEl(code), ...how });
}

/** The way back into a mech is always along and has nothing to choose by. */
function recallCard() {
  const { name, desc, color, code } = STRIKES.mechdrop;
  return card({ icon: strikeIcon(STRIKES.mechdrop), color, name, desc, cls: 'given', under: codeEl(code) });
}

function growthText(trait: string, step: string | readonly string[] | undefined, level: number) {
  const { growth } = T;
  if (trait === 'bombers') return growth.bombers(undefined, level);
  if (typeof step === 'string') {
    switch (trait) {
      case 'strafe':
        return level === TOP_LEVEL - 1 ? growth.wait(step) : growth.pass;
      case 'life':
      case 'pour':
      case 'power':
      case 'radius':
        return growth[trait](step);
    }
  } else if (step) {
    if (trait === 'turrets' && step.every((gun) => gun === 'gun' || gun === 'rocket')) return growth.turrets(step, level);
    if (trait === 'cluster' || trait === 'stay' || trait === 'squad' || trait === 'craft') return growth[trait](step);
  }
  throw new Error('Invalid strike upgrade ' + trait);
}

const levelPill = (level: number) => pill(`${level}/${TOP_LEVEL}`);

/** What upgrades add to the strikes taken along, a card each; endOf(id, level) gives how a card ends. */
export const growthCards = (loadout: string[], levels: Record<string, number>, endOf: (id: string, level: number) => CardOptions) => loadout.map((id) => {
  const { name, color } = STRIKES[id], { trait, step } = STRIKE_GROWTH[id], level = levels[id] || 0;
  return card({ icon: strikeIcon(STRIKES[id]), color, name, tags: [levelPill(level)], desc: growthText(trait, step, Math.min(level, TOP_LEVEL - 1)), ...endOf(id, level) });
});

/** The end of the card of a strike that tonight does not allow. */
const closedNote = (parts: number) => h('div', { class: 'closed' }, remark(T.screens.cards.closed), parts ? h('b', {}, T.screens.cards.refunded(parts)) : null);

/** Cards by job that toggle ids in `selected`, then onChange(next); `levels` are those of the upgrades. slots: how many can be taken; allowed(id): whether it can be taken along at all; refunds: {id: parts} that came back for one that cannot. */
export function strikePicker(
  click: () => void, ids: string[], selected: string[], levels: Record<string, number>,
  onChange: (ids: string[]) => void,
  { slots, allowed, refunds }: { slots: number; allowed(id: string): boolean; refunds: Record<string, number> }
) {
  const toggle = (id: string) => () => {
    click();
    if (selected.includes(id)) onChange(selected.filter((selectedId) => selectedId !== id));
    else if (selected.length < slots) onChange([...selected, id]);
  };
  const pick = (id: string) => {
    if (!allowed(id)) return strikeCard(id, { level: levels[id] || 0, tags: [], cls: 'locked', end: closedNote(refunds[id]) });
    const on = selected.includes(id);
    const level = levels[id] || 0, tags = [STRIKES[id].story && pill(T.screens.cards.story), level > 0 && levelPill(level)];
    return strikeCard(id, { level, cls: on ? 'sel' : '', tags, ...pickable(id, on, toggle(id)) });
  };
  const groups = Object.entries(JOBS).map(([job, { name }]) => ({ name, ids: ids.filter((id) => STRIKES[id].job === job) }))
    .filter((group) => group.ids.length);
  return [...groups.flatMap(({ name, ids: own }) => [h('div', { class: 'job-head' }, name), ...own.map(pick)]), recallCard()];
}
