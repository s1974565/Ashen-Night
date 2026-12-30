import type { Sentry, World } from '../types.ts';
import type { Finale } from './types.ts';
// The line of the last night (FINALE.line): it is held until everybody has fallen, and nobody is told how it stands. The game goes by it, step by step, as it gives way farther and farther in: Echo sings (lullaby.ts), some time later the radio
// says that there is nowhere to go (`lastStand`) and the whole horizon fills with giants, and as the last of it breaks the fleet is called (sim/fleet.ts).
// world.finale: step (how many of the steps have come), held (s since the last of them, after the song), lost (s since the first, after the song; null before), filled (the horizon has).
import { ENEMIES, FINALE, GIANT, RINGS } from '../../config/index.ts';
import { scaled } from '../../core/battle/heads.ts';
import { dist2 } from '../../core/math.ts';
import { callFleet } from '../fleet.ts';
import { bringBosses } from './bosses.ts';
import { holdsOut, isOpen, plead } from './lullaby.ts';

const { line: LINE } = FINALE, { middle: [middleX, middleY], rows: ROWS } = RINGS;

/** The share of the guns of a ring that stands, a great one for as many small ones as it counts. */
export function gunsLeft(world: World, ring = 0) {
  const { rings } = world.finale!;
  const { guns, great } = rings[ring], weigh = (alive: (gun: Sentry) => boolean) => guns.filter(alive).length + great.filter(alive).length * LINE.great;
  return weigh((sentry) => !sentry.dead) / weigh(() => true);
}

/** Have enough giants come through it? */
function isThrough({ arena: { w: width, h: height }, bigEnemies, swarm }: World, { ring, through }: typeof LINE.steps.song) {
  const inside = bigEnemies.filter((enemy) => !enemy.dead && ENEMIES[enemy.type].boss && dist2(enemy.x, enemy.y, middleX * width, middleY * height) < (ROWS[ring].r - through) ** 2);
  return inside.reduce((count, enemy) => count + (enemy.type === GIANT.enemy ? 2 : 1), 0) >= scaled(LINE.giants, swarm);
}

/** Does the line give way as far as this step says, t s after the last one? */
function gives(world: World, step: typeof LINE.steps.song, time: number) {
  if (world.lifeline && !world.reinforce && time >= step.spent) return true;
  return time >= step.latest || (time >= step.from && (gunsLeft(world, step.ring) < LINE.left || isThrough(world, step)));
}

/** The horizon fills with giants. */
const fillHorizon = (world: World) => { for (const { enemy, count } of LINE.host.giants) bringBosses(world, enemy, enemy === GIANT.enemy ? count : scaled(count, world.swarm), 'host'); };

function next(finale: Finale) {
  finale.step++;
  finale.held = 0;
}

const STEPS = [
  function song(world: World, finale: Finale) {
    if (isOpen(world)) return void (gives(world, LINE.steps.song, finale.t) && plead(world));
    if (!world.lullaby && !gives(world, LINE.steps.song, finale.t)) return;
    finale.lost = 0;
    next(finale);
  },
  function stand(world: World, finale: Finale) {
    if (!gives(world, LINE.steps.stand, finale.held)) return;
    world.events.emit('lastStand', {});
    next(finale);
  },
  function fleet(world: World, finale: Finale) {
    if (!finale.filled && finale.held >= LINE.host.at) {
      finale.filled = true;
      fillHorizon(world);
    }
    if (!gives(world, LINE.steps.fleet, finale.held)) return;
    next(finale);
    callFleet(world);
  },
];

/** In the flood, until the fleet is called. */
export function updateLine(world: World, deltaTime: number) {
  const { finale: finale } = world;
  if (finale!.stage.id !== 'flood' || holdsOut(world)) return;
  if (finale!.lost !== null) finale!.lost += deltaTime;
  finale!.held += deltaTime;
  STEPS[finale!.step]?.(world, finale!);
}
