// What the player is after, as data: the main goal of this moment and the side goals beside it. What they are is here, by mission.objective; the words are T.hud.goals.
// A goal is {text, n, of (n of so many), share (0..1), clock (s left for it), look ('alarm' | 'dawn')}; whatever does not apply is left out.
import { DEFENCE, ENEMIES, RAMPART, STRIKES } from '../../config/index.js';
import { OBJECTIVE_UI } from '../../config/ui.js';
import { dist } from '../../core/math.js';
import { bosses, burning, dawnAt, isFallingBack, isSearching, lastBoss, nestsLeft, standOf, strikeWanted, wallOf } from '../../sim/director.js';
import { fallOver } from '../../sim/roof.js';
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

/** On the first night, which gives up one place after another: have they been told to fall back to a place they are not at yet? */
export const isFarFromRally = ({ rampart, dawn, rally, player }) => !!rampart && !dawn && !!rally && dist(player.x, player.y, ...rally) > OBJECTIVE_UI.rallied;

/** The roof is coming down on the player. */
function outFromUnder(w) {
  const over = fallOver(w, w.player.x, w.player.y);
  return over && { text: T.hud.goals.roofFalls, clock: over.left, look: 'alarm' };
}

/** While the first night is still quiet: up to the wall, a strike to try, and else to look out. */
function preludeGoal(w) {
  const { stage } = w.prelude, { goals } = T.hud;
  if (stage === 'over') return null;
  return { text: stage === 'way' ? goals.toWall : strikeWanted(w) ? goals.tryStrike(STRIKES[RAMPART.prelude.drill.strike].name) : goals.lookOut };
}

/** goal(world): what the night asks for (none: to hold out until dawn), until it is done. now(world): what goes before everything else, or null. */
const GOALS = {
  rampart: {
    now: (w) => preludeGoal(w) ?? (w.rampart.said.has('innerFalls') && isFarFromRally(w) ? { text: T.hud.goals.southward, look: 'alarm' } : null),
    goal: (w, night) => (w.rampart.broken ? { ...night, text: T.hud.goals.protect(w.structures[0].name) } : night),
  },
  defend: {
    goal({ structures: all, exodus, works, ward }, night) {
      const [site] = all;
      if (site.hp <= 0) return false;
      if (works) { // while the wall stands, how far they have come behind it; after that, what is left of the plant
        const left = all.filter((s) => s.hp > 0).length;
        return ward.broken || left < all.length ? { ...night, text: T.hud.goals.plant(left, all.length), n: left, of: all.length, look: 'alarm' }
          : { ...night, text: T.hud.goals.works(Math.floor(works.share * 100)), share: works.share };
      }
      const of = exodus && exodus.gone - exodus.tonight + exodus.total;
      return exodus ? { ...night, text: T.hud.goals.evacuated(exodus.gone.toLocaleString(), of.toLocaleString()), share: exodus.gone / of } : { ...night, text: T.hud.goals.protect(site.name) };
    },
  },
  nests: {
    goal: (w) => (isSearching(w) ? { text: T.hud.goals.signal, share: w.signal.progress } : { text: T.hud.goals.nests, n: w.mission.nests - nestsLeft(w), of: w.mission.nests }),
  },
  lines: {
    now(w) {
      if (!isFallingBack(w)) return null;
      const { name } = standOf(w), { t, total } = w.defence, there = dist(w.player.x, w.player.y, ...w.rally) < DEFENCE.rallied;
      return { text: there ? T.hud.goals.takeLine(name) : T.hud.goals.fallBack(name), clock: Math.max(0, total - t), look: 'alarm' };
    },
    goal: (w, night) => ({ ...night, text: T.hud.goals.hold(standOf(w).name) }),
  },
  breach: {
    now: (w) => outFromUnder(w) ?? (gathering(w) ? { text: T.hud.goals.regroup, clock: w.breach.lull } : null),
    goal(w) {
      const { base } = w.breach, { core, furnaces } = base, wall = wallOf(w);
      if (wall) return { text: T.hud.goals.breakWall(wall.name) }; // how far one has come: the rows under it (walls.js)
      const open = furnaces.some((f) => !f.dead && !f.sheltered); // they stand outside its shield
      if (base.shield && !open) return { text: T.hud.goals.baseShield, share: base.shield.hp / base.shield.maxHp };
      if (core.screened) return { text: T.hud.goals.baseFurnaces, n: furnaces.length - burning(base), of: furnaces.length };
      return { text: T.hud.goals.baseCore, share: core.hp / core.maxHp };
    },
  },
  convoy: { // how each carrier holds and how far they have to go: the row under it (convoy.js)
    goal({ convoy: { phase, blocks, index } }) {
      if (phase !== 'halt') return { text: T.hud.goals.trucks };
      const { name, heaps } = blocks[index];
      return { text: T.hud.goals.clearRoad(name), n: heaps.filter((e) => e.dead).length, of: heaps.length, look: 'alarm' };
    },
  },
  finale: {
    goal(w) {
      const { id } = w.finale.stage, n = bosses(w).length, text = T.hud.goals.finale[id]; // how each giant holds is on the boss bar
      return id === 'flood' ? { text, look: 'alarm' } : { text, n: n || undefined };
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
  if (w.lift) return { text: w.lift.waits ? T.hud.goals.liftWaits : w.lift.state === 'coming' ? T.hud.goals.liftComing : T.hud.goals.toLift, look: 'dawn' };
  if (w.dawn && w.after) return { text: T.hud.goals.liftSoon, look: 'dawn' };
  if (w.dawn) return { text: lastBoss(w) ? T.hud.goals.dawnBoss(ENEMIES[lastBoss(w).type].name) : T.hud.goals.dawn, n: w.dawn.left, look: 'dawn' };
  const { now, goal } = GOALS[w.mission.objective], night = holdOut(w);
  return now?.(w) || lastStand(w) || (w.metAt === null && goal?.(w, night)) || night;
}

const tally = (id, text, n, of) => ({ id, text, n, of, state: n < of ? 'active' : 'done' });

/**
 * What pays beside it: {id, state 'active' | 'done' | 'failed'} besides a goal's own fields. The jobs of the night, the
 * swarm's bases (in a breakthrough the rows of its walls count them, walls.js), hidden supplies.
 */
export function sideGoals(w) {
  const jobs = w.sides.map(
    ({ id, name, state, progress, t }) => ({ id, text: name, state, share: progress, clock: t > 0 ? t : undefined })
  );
  if (w.dawn) return jobs;
  const bases = w.breach ? [] : w.bases, caches = w.map.caches ?? [];
  return [...jobs, tally('bases', T.hud.goals.bases, bases.filter((b) => b.state === 'done').length, bases.length),
    tally('caches', T.hud.goals.caches, caches.filter((c) => c.taken).length, caches.length)];
}
