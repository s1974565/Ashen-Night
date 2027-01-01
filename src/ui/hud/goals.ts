// What the player is after, as data: the main goal of this moment and the side goals beside it. What they are is here, by mission.objective; the words are T.hud.goals.
// A goal is {text, n, of (n of so many), share (0..1), clock (s left for it), look ('alarm' | 'dawn')}; whatever does not apply is left out.
import { DEFENCE, ENEMIES, RAMPART, STRIKES } from '../../config/index.ts';
import { OBJECTIVE_UI, WORLD_HUD } from '../../config/presentation/ui.ts';
import { dist } from '../../core/math.ts';
import { bosses, burning, dawnAt, isFallingBack, isSearching, lastBoss, nestsLeft, standOf, strikeWanted, wallOf } from '../../sim/director.ts';
import { fallOver } from '../../sim/roof.ts';
import { T } from '../../text/index.ts';
import { activeExtract } from './extraction.ts';
import { stageOf } from './util.ts';
import type { Structure } from '../../sim/director.ts';
import type { World } from '../../sim/types.ts';

export interface Goal { text: string; clock?: number; share?: number | null; n?: number; of?: number; look?: string }
export interface SideGoal extends Goal { id: string | number; state: string }
interface Objective {
  now?(world: World): Goal | null | undefined | false;
  goal(world: World, night: Goal): Goal | false;
}

/** Everybody is on the way to the next line. Dawn ends that too. */
export const retreating = (world: World) => isFallingBack(world) && !world.dawn;
/** A wall of the swarm's has just fallen: a moment to gather before it goes on. */
export const gathering = (world: World) => (world.breach?.lull ?? 0) > 0 && !world.dawn;
/** How bad it is for a gate: 0 fine, 1 low, 2 about to fall (DEFENCE.warnAt). */
export const troubleOf = (site: Structure) => stageOf(site, DEFENCE.warnAt);
export const underAttack = (site: Structure) => site.hp < site.maxHp && site.calm < WORLD_HUD.gate.hit;

/** Seconds until dawn, once it has a time. */
function untilDawn(world: World) {
  const left = dawnAt(world) - world.time;
  return Number.isFinite(left) ? Math.max(0, left) : undefined;
}

const holdOut = (world: World) => ({ text: T.hud.goals.holdOut, clock: untilDawn(world) });

/** The horde: get ready while its first wave is on the way, then stand it. */
function lastStand(world: World) {
  const { horde, assault } = world, { goals } = T.hud, name = world.endless ? goals.greatAssault : goals.lastAssault;
  if (!horde) return null;
  if (assault?.phase === 'warn' && !(horde.wave > 1)) return { text: goals.prepare(name), clock: assault.t, look: 'alarm' };
  return { text: goals.survive(name), n: horde.wave, of: horde.of, clock: untilDawn(world), look: 'alarm' };
}

/** On the first night, which gives up one place after another: have they been told to fall back to a place they are not at yet? */
export const isFarFromRally = ({ rampart, dawn, rally, player }: World) => !!rampart && !dawn && !!rally && dist(player.x, player.y, ...rally) > OBJECTIVE_UI.rallied;

/** The roof is coming down on the player. */
function outFromUnder(world: World) {
  const over = fallOver(world, world.player.x, world.player.y);
  return over && { text: T.hud.goals.roofFalls, clock: over.left, look: 'alarm' };
}

/** While the first night is still quiet: up to the wall, a strike to try, and else to look out. */
function preludeGoal(world: World) {
  if (!world.prelude || world.prelude.stage === 'over') return null;
  const { stage } = world.prelude, { goals } = T.hud;
  return { text: stage === 'way' ? goals.toWall : strikeWanted(world) ? goals.tryStrike(STRIKES[RAMPART.prelude.drill.strike].name) : goals.lookOut };
}

/** goal(world): what the night asks for (none: to hold out until dawn), until it is done. now(world): what goes before everything else, or null. */
const GOALS: Record<string, Objective> = {
  rampart: {
    now: preludeGoal,
    goal: (world, night) => (world.rampart?.broken ? { ...night, text: T.hud.goals.protect(world.structures[0].name) } : night),
  },
  defend: {
    goal({ structures: all, exodus, works, ward }, night) {
      const [site] = all;
      if (site.hp <= 0) return false;
      if (works) { // while the wall stands, how far they have come behind it; after that, what is left of the plant
        const left = all.filter((building) => building.hp > 0).length;
        return ward?.broken || left < all.length ? { ...night, text: T.hud.goals.plant(left, all.length), n: left, of: all.length, look: 'alarm' }
          : { ...night, text: T.hud.goals.works(Math.floor(works.share * 100)), share: works.share };
      }
      const of = exodus ? exodus.gone - exodus.tonight + exodus.total : 0;
      return exodus ? {
        ...night, text: T.hud.goals.evacuated(exodus.gone.toLocaleString(), of.toLocaleString()),
        share: exodus.gone / of
      } : { ...night, text: T.hud.goals.protect(site.name) };
    },
  },
  nests: {
    goal(world) {
      if (world.signal?.state === 'clearing') return { text: T.hud.goals.dawn, n: world.signal.left };
      if (world.signal && isSearching(world)) return { text: T.hud.goals.signal, share: world.signal.progress };
      const { nests } = world.mission;
      return nests !== undefined && { text: T.hud.goals.nests, n: nests - nestsLeft(world), of: nests };
    },
  },
  lines: {
    now(world) {
      if (!world.defence || !world.rally || !isFallingBack(world)) return null;
      const { name } = standOf(world), { t: remaining, total } = world.defence;
      const there = dist(world.player.x, world.player.y, ...world.rally) < DEFENCE.rallied;
      return { text: there ? T.hud.goals.takeLine(name) : T.hud.goals.fallBack(name), clock: Math.max(0, total - remaining), look: 'alarm' };
    },
    goal: (world, night) => ({ ...night, text: T.hud.goals.hold(standOf(world).name) }),
  },
  breach: {
    now: (world) => outFromUnder(world) ?? (world.breach && gathering(world) ? { text: T.hud.goals.regroup, clock: world.breach.lull } : null),
    goal(world) {
      if (!world.breach) return false;
      const { base } = world.breach, { core, furnaces } = base, wall = wallOf(world);
      if (wall) return { text: T.hud.goals.breakWall(wall.name) }; // how far one has come: the rows under it (walls.ts)
      if (base.state === 'done') return { text: T.hud.goals.clearFlanks };
      const open = furnaces.some((furnace) => !furnace.dead && !furnace.sheltered); // they stand outside its shield
      if (base.shield && !open) return { text: T.hud.goals.baseShield, share: base.shield.hp / base.shield.maxHp };
      if (core.screened) return { text: T.hud.goals.baseFurnaces, n: furnaces.length - burning(base), of: furnaces.length };
      return { text: T.hud.goals.baseCore, share: core.hp / core.maxHp };
    },
  },
  convoy: { // how each carrier holds and how far they have to go: the row under it (progress.ts)
    goal({ convoy }) {
      if (!convoy) return false;
      const { phase, blocks, index } = convoy;
      if (phase !== 'halt') return { text: T.hud.goals.trucks };
      const { name, heaps } = blocks[index];
      return { text: T.hud.goals.clearRoad(name), n: heaps.filter((enemy) => enemy.dead).length, of: heaps.length, look: 'alarm' };
    },
  },
  finale: {
    goal(world) {
      if (!world.finale) return false;
      const labels: Record<string, string> = T.hud.goals.finale;
      const { id } = world.finale.stage, count = bosses(world).length, text = labels[id];
      return id === 'flood' ? { text, look: 'alarm' } : { text, n: count || undefined };
    },
  },
  endless: {
    now(world) {
      const extraction = activeExtract(world);
      return extraction && { text: extraction.state === 'boarding' && extraction.holding ? T.hud.goals.holdLanding : T.hud.goals.toLanding }; // its strip has the numbers
    },
    goal({ endless }) {
      if (!endless) return false;
      const { phase, wave, t: remaining } = endless;
      return { text: phase === 'push' ? T.hud.goals.wave(wave) : T.hud.goals.waveSoon(wave + 1), clock: Math.max(0, remaining) };
    },
  },
};

/** What to do right now. */
export function mainGoal(world: World) {
  if (world.lift) return { text: world.lift.waits ? T.hud.goals.liftWaits : world.lift.state === 'coming' ? T.hud.goals.liftComing : T.hud.goals.toLift, look: 'dawn' };
  if (world.dawn && world.after) return { text: T.hud.goals.liftSoon, look: 'dawn' };
  if (world.dawn) {
    const boss = lastBoss(world);
    return { text: boss ? T.hud.goals.dawnBoss(ENEMIES[boss.type].name) : T.hud.goals.dawn, n: world.dawn.left, look: 'dawn' };
  }
  const { now, goal } = GOALS[world.mission.objective], night = holdOut(world);
  return now?.(world) || lastStand(world) || (world.metAt === null && goal?.(world, night)) || night;
}

function tally<Item>(id: string, text: string, items: readonly Item[], done: (item: Item) => boolean): SideGoal {
  let count = 0;
  for (const item of items) if (done(item)) count++;
  return { id, text, n: count, of: items.length, state: count < items.length ? 'active' : 'done' };
}

export function sideGoals(world: World): SideGoal[] {
  const jobs: SideGoal[] = [];
  for (const { id, name, state, progress, t, reward } of world.sides) {
    if (reward.kind === 'position') continue;
    jobs.push({ id, text: name, state, share: progress, clock: t > 0 ? t : undefined });
  }
  const { positions, bases, map: { caches } } = world;
  // A post lost after reactivation still counts. Completed switches leave world.sides.
  if (positions?.length) jobs.push(tally('positions', T.hud.goals.positions, positions, post => post.state !== 'asleep'));
  if (world.dawn) return jobs;
  if (!world.breach && bases.length) jobs.push(tally('bases', T.hud.goals.bases, bases, base => base.state === 'done'));
  if (caches?.length) jobs.push(tally('caches', T.hud.goals.caches, caches, cache => cache.taken));
  return jobs;
}
