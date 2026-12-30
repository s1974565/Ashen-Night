// The line of the last night (FINALE.line): it is held until everybody has fallen, and nobody is told how it stands. The game goes by it, step by step, as it gives way farther and farther in: Echo sings (lullaby.js), some time later the radio
// says that there is nowhere to go (`lastStand`) and the whole horizon fills with giants, and as the last of it breaks the fleet is called (sim/fleet.js).
// world.finale: step (how many of the steps have come), held (s since the last of them, after the song), lost (s since the first, after the song; null before), filled (the horizon has).
import { ENEMIES, FINALE, GIANT, RINGS } from '../../config/index.js';
import { scaled } from '../../core/heads.js';
import { dist2 } from '../../core/math.js';
import { callFleet } from '../fleet.js';
import { bringBosses } from './bosses.js';
import { holdsOut, isOpen, plead } from './lullaby.js';

const { line: L } = FINALE, { middle: [U, V], rows: ROWS } = RINGS;

/** The share of the guns of a ring that stands, a great one for as many small ones as it counts. */
export function gunsLeft({ finale: { rings } }, ring = 0) {
  const { guns, great } = rings[ring], weigh = (alive) => guns.filter(alive).length + great.filter(alive).length * L.great;
  return weigh((s) => !s.dead) / weigh(() => true);
}

/** Have enough giants come through it? */
function isThrough({ arena: { w, h }, bigEnemies, swarm }, { ring, through }) {
  const inside = bigEnemies.filter((e) => !e.dead && ENEMIES[e.type].boss && dist2(e.x, e.y, U * w, V * h) < (ROWS[ring].r - through) ** 2);
  return inside.reduce((n, e) => n + (e.type === GIANT.enemy ? 2 : 1), 0) >= scaled(L.giants, swarm);
}

/** Does the line give way as far as this step says, t s after the last one? */
function gives(world, step, t) {
  if (world.lifeline && !world.reinforce && t >= step.spent) return true;
  return t >= step.latest || (t >= step.from && (gunsLeft(world, step.ring) < L.left || isThrough(world, step)));
}

/** The horizon fills with giants. */
const fillHorizon = (world) => { for (const { enemy, count } of L.host.giants) bringBosses(world, enemy, enemy === GIANT.enemy ? count : scaled(count, world.swarm), 'host'); };

function next(f) {
  f.step++;
  f.held = 0;
}

const STEPS = [
  function song(world, f) {
    if (isOpen(world)) return void (gives(world, L.steps.song, f.t) && plead(world));
    if (!world.lullaby && !gives(world, L.steps.song, f.t)) return;
    f.lost = 0;
    next(f);
  },
  function stand(world, f) {
    if (!gives(world, L.steps.stand, f.held)) return;
    world.events.emit('lastStand', {});
    next(f);
  },
  function fleet(world, f) {
    if (!f.filled && f.held >= L.host.at) {
      f.filled = true;
      fillHorizon(world);
    }
    if (!gives(world, L.steps.fleet, f.held)) return;
    next(f);
    callFleet(world);
  },
];

/** In the flood, until the fleet is called. */
export function updateLine(world, dt) {
  const { finale: f } = world;
  if (f.stage.id !== 'flood' || holdsOut(world)) return;
  if (f.lost !== null) f.lost += dt;
  f.held += dt;
  STEPS[f.step]?.(world, f);
}
