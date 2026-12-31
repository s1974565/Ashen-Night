import type { Formation } from '../../config/index.ts';
import type { World } from '../types.ts';
import type { Assault, Lay } from './types.ts';
// One-sided assaults: the swarm masses on one side of the player, is announced, then pours in from there all at once.
// world.front is that side (an angle seen from the player); the packs between assaults come from it too.
import { ASSAULT } from '../../config/index.ts';
import { NORTH, TAU, angleDiff, angleTo } from '../../core/math.ts';
import { addRemaining, planWave } from '../kinds.ts';
import { muster } from '../crowd.ts';
import { crowdSpot, roomToward, spawnPoint } from '../spawn.ts';

/** How deep the arena is along the whole of a `line` toward angle `a`. */
const roomAlong = (world: World, angle: number, { spread }: { spread: number }) => Math.min(roomToward(world, angle - spread), roomToward(world, angle), roomToward(world, angle + spread));

const middleHead = ({ heads }: World) => heads![heads!.length >> 1];

/** Turn world.front to a side with room for a `line` of machines, well away from the last one. */
export function turnFront(world: World, line: typeof ASSAULT.line = ASSAULT.line) {
  const middle = world.convoy?.mid;
  if (middle) return (world.front = angleTo(world.player.x, world.player.y, middle.x, middle.y));
  if (world.heads) return (world.front = NORTH);
  const FRONT = ASSAULT.front, rng = world.rng, old = world.front;
  const start = rng.next() * TAU;
  let best = start, bestRoom = -1;
  for (let index = 0; index < FRONT.sides; index++) {
    const angle = start + (index / FRONT.sides) * TAU;
    if (old !== null && Math.abs(angleDiff(old, angle)) < FRONT.turn) continue;
    const room = roomAlong(world, angle, line);
    if (room >= line.dist[1]) { best = angle; break; }
    if (room > bestRoom) { best = angle; bestRoom = room; }
  }
  world.front = angleDiff(0, best);
}

/** The marker and spawning use the same sites, including the moving flanks of a convoy. */
function placeLine(world: World, assault: Assault) {
  if (assault.lay && assault.phase === 'warn') assault.sites = assault.lay.sites(world, assault);
  const { sites } = assault;
  if (sites) {
    assault.x = sites.reduce((sum, [positionX]) => sum + positionX, 0) / sites.length;
    assault.y = sites.reduce((sum, [, positionY]) => sum + positionY, 0) / sites.length;
    return;
  }
  if (world.heads) return ([assault.x, assault.y] = middleHead(world));
  const player = world.player, [lo, hi] = assault.form.line.dist;
  const radius = Math.min((lo + hi) / 2, roomToward(world, assault.a));
  assault.x = player.x + Math.cos(assault.a) * radius;
  assault.y = player.y + Math.sin(assault.a) * radius;
}

/** Join pending warnings by adding the rolled rosters. A wave already pouring keeps its own muster. */
export function startAssault(world: World, budget: number, formation: Formation = 1, form: Assault['form'] = ASSAULT, lay: Lay | null = null) {
  const wave = planWave(world, budget, formation), running = world.assault;
  if (!wave.n) return;
  if (running?.phase === 'warn') {
    wave.n += addRemaining(world, wave.mix, running);
    if (form === ASSAULT) {
      Object.assign(running, wave);
      return;
    }
  }
  turnFront(world, form.line);
  const assault: Assault = world.assault = {
    ...wave, form, a: world.front!, x: 0, y: 0, phase: 'warn', t: form.warn, total: form.warn,
    crowd: null, lay, sites: world.convoy?.flanks ?? null,
  };
  placeLine(world, assault);
  emitAssault(world, assault);
}

export function emitAssault(world: World, assault: Assault, phase = assault.phase) {
  world.events.emit('assault', { phase, x: assault.x, y: assault.y, a: assault.a, n: assault.n, t: assault.total, pour: assault.form.pour, horde: assault.form !== ASSAULT });
}

export function updateAssault(world: World, deltaTime: number) {
  const assault = world.assault;
  if (!assault) return;
  assault.t = Math.max(0, assault.t - deltaTime);
  placeLine(world, assault);
  if (assault.t > 0) return;
  if (assault.phase === 'pour') {
    if (!world.musters.includes(assault.crowd!)) world.assault = null;
    return;
  }
  const { form } = assault;
  assault.phase = 'pour';
  assault.t = assault.total = form.pour;
  assault.crowd = muster(world, {
    n: assault.n, over: form.pour, mix: assault.mix, waits: form.waits, most: assault.lay?.most, batch: form.batch,
    place: () => {
      if (assault.lay) return assault.lay.place(world);
      if (assault.sites) return crowdSpot(world, ...world.rng.pick(assault.sites), form.headSpread);
      return spawnPoint(world, 'front', form, assault.a);
    },
    opts: { emerge: form.emerge, march: form.march, pay: form.pay },
  });
  emitAssault(world, assault);
}
