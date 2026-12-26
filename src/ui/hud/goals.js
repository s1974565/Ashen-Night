// What the player is after, as data: the main goal of this moment and the side goals beside it. What they are is here, by mission.objective; the words are T.hud.goals.
// A goal is {text, n, of (n of so many), share (0..1), clock (s left for it), look ('alarm' | 'dawn')}; whatever does not apply is left out.
import { DEFENCE, ENEMIES } from '../../config/index.js';
import { dist } from '../../core/math.js';
import { bosses, burning, dawnAt, isLull, lastBoss, nestsLeft, standOf, wallOf } from '../../sim/director.js';
import { T } from '../../text/index.js';
import { gathering } from './gates.js';
import { activeExtract } from './extraction.js';

/** Seconds until dawn, once it has a time. */
function untilDawn(w) {
  const left = dawnAt(w) - w.time;
  return Number.isFinite(left) ? Math.max(0, left) : undefined;
}

const holdOut = (w) => ({ text: T.hud.goals.holdOut, clock: untilDawn(w) });

/** The horde: get ready while its first wave is on the way, then stand it. */
function lastStand(w) {
  const { horde, assault } = w, { goals } = T.hud, name = w.endless ? goals.greatAssault : goals.lastAssault;
  if (!horde) return null;
  if (assault?.phase === 'warn' && !(horde.wave > 1)) return { text: goals.prepare(name), clock: assault.t, look: 'alarm' };
  return { text: goals.survive(name), n: horde.wave, of: horde.of, clock: untilDawn(w), look: 'alarm' };
}

/** goal(world): what the night asks for (none: to hold out until dawn), until it is done. now(world): what goes before everything else, or null. */
const GOALS = {
  survive: {},
  defend: { goal({ structures: [site] }, night) { return site.hp > 0 && { ...night, text: T.hud.goals.protect(site.name) }; } },
  nests: { goal: (w) => ({ text: T.hud.goals.nests, n: w.mission.nests - nestsLeft(w), of: w.mission.nests }) },
  lines: {
    now(w) {
      if (!isLull(w)) return null;
      const { name } = standOf(w), { t, total } = w.defence, there = dist(w.player.x, w.player.y, ...w.rally) < DEFENCE.rallied;
      return { text: there ? T.hud.goals.takeLine(name) : T.hud.goals.fallBack(name), clock: Math.max(0, total - t), look: 'alarm' };
    },
    goal: (w, night) => ({ ...night, text: T.hud.goals.hold(standOf(w).name) }),
  },
  breach: {
    now: (w) => (gathering(w) ? { text: T.hud.goals.regroup, clock: w.breach.lull } : null),
    goal(w) {
      const { index, lines, base } = w.breach, { core, furnaces } = base, wall = wallOf(w);
      if (wall) return { text: T.hud.goals.breakWall(wall.name), n: index, of: lines.length };
      if (base.shield) return { text: T.hud.goals.baseShield, share: base.shield.hp / base.shield.maxHp };
      if (core.screened) return { text: T.hud.goals.baseFurnaces, n: furnaces.length - burning(base), of: furnaces.length };
      return { text: T.hud.goals.baseCore, share: core.hp / core.maxHp };
    },
  },
  convoy: { goal: (w) => ({ text: T.hud.goals.trucks, n: w.trucks.filter((t) => t.state === 'arrived').length, of: w.convoy.total }) },
  boss: {
    goal(w) {
      const n = bosses(w).length; // how each of them holds is on the boss bar
      return n ? { text: T.hud.goals.boss, n } : { text: T.hud.goals.bossSoon };
    },
  },
  endless: {
    now(w) {
      const x = activeExtract(w);
      return x && { text: x.state === 'boarding' && x.holding ? T.hud.goals.holdLanding : T.hud.goals.toLanding }; // its strip has the numbers
    },
    goal: ({ endless: { phase, wave, t } }) => ({ text: phase === 'push' ? T.hud.goals.wave(wave) : T.hud.goals.waveSoon(wave + 1), clock: Math.max(0, t) }),
  },
};

/** What to do right now. */
export function mainGoal(w) {
  if (w.dawn) return { text: lastBoss(w) ? T.hud.goals.dawnBoss(ENEMIES[lastBoss(w).type].name) : T.hud.goals.dawn, n: w.dawn.left, look: 'dawn' };
  const { now, goal } = GOALS[w.mission.objective], night = holdOut(w);
  return now?.(w) || lastStand(w) || (w.metAt === null && goal?.(w, night)) || night;
}

const tally = (id, text, n, of) => ({ id, text, n, of, state: n < of ? 'active' : 'done' });

/**
 * What pays beside it: {id, state 'active' | 'done' | 'failed', contested?} besides a goal's own fields. The jobs of the night, the
 * swarm's bases (in a breakthrough those before the wall that stands), hidden supplies.
 */
export function sideGoals(w) {
  const jobs = w.sides.map(
    ({ id, name, state, progress, t, contested }) => ({ id, text: name, state, share: progress, clock: t > 0 ? t : undefined, contested })
  );
  if (w.dawn) return jobs;
  const bases = w.breach ? wallOf(w)?.bases ?? [] : w.bases, caches = w.map.caches ?? [];
  return [...jobs, tally(`bases${w.breach?.index ?? ''}`, T.hud.goals.bases, bases.filter((b) => b.state === 'done').length, bases.length),
    tally('caches', T.hud.goals.caches, caches.filter((c) => c.taken).length, caches.length)];
}
