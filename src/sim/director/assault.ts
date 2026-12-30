import type { Mix, World } from '../types.ts';
import type { Assault, Lay } from './types.ts';
// One-sided assaults: the swarm masses on one side of the player, is announced, then pours in from there all at once.
// world.front is that side (an angle seen from the player); the packs between assaults come from it too.
import { ASSAULT } from '../../config/index.ts';
import { NORTH, TAU, angleDiff, angleTo } from '../../core/math.ts';
import { crowding, muster } from '../crowd.ts';
import { roomToward, spawnPoint } from '../spawn.ts';

/** How deep the arena is along the whole of a `line` toward angle `a`. */
const roomAlong = (world: World, angle: number, { spread }: { spread: number }) => Math.min(roomToward(world, angle - spread), roomToward(world, angle), roomToward(world, angle + spread));

const middleHead = ({ heads }: World) => heads![heads!.length >> 1];
const towardHeads = (world: World) => angleTo(world.player.x, world.player.y, ...middleHead(world));

/** Turn world.front to a side with room for a `line` of machines, well away from the last one. */
export function turnFront(world: World, line: typeof ASSAULT.line = ASSAULT.line) {
  if (world.heads) return (world.front = world.convoy ? towardHeads(world) : NORTH); // every one of them lies there, but for those of the convoy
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

/**
 * The middle of a horde lies between its places (`lay`), which stay where they are once it has broken loose. Else where world.heads are set it stays at the middle one. Otherwise the middle of the line follows the player, so the announced direction
 * stays true while they move.
 */
function placeLine(world: World, assault: Assault) {
  if (assault.lay) {
    if (assault.phase === 'warn') assault.sites = assault.lay.sites(world, assault);
    assault.x = assault.sites!.reduce((sum, [positionX]) => sum + positionX, 0) / assault.sites!.length;
    assault.y = assault.sites!.reduce((sum, [, positionY]) => sum + positionY, 0) / assault.sites!.length;
    return;
  }
  if (world.heads) return ([assault.x, assault.y] = middleHead(world));
  const player = world.player, [lo, hi] = assault.form.line.dist;
  const radius = Math.min((lo + hi) / 2, roomToward(world, assault.a));
  assault.x = player.x + Math.cos(assault.a) * radius;
  assault.y = player.y + Math.sin(assault.a) * radius;
}

/**
 * Announce an assault of `count` machines (before difficulty) drawn from the weights in `mix`, in the shape and pace of `form`
 * (ASSAULT, or HORDE for the one that covers a whole side); a plain one joins whatever is already under way. lay, for a horde: {sites(world, s) -> [[x, y]..], place(world) -> [x, y], most (alive at once)}.
 * world.assault: {form, a (angle), x, y (middle of its line), sites (of a horde: the places it climbs out at now), n, phase 'warn'|'pour', t, total, crowd}, until all of it is out.
 * Emits `assault {phase, x, y, a, n, t, pour (s it pours), horde}` when it is announced and again when it breaks loose; phase 'next': the next wave of a horde comes from elsewhere.
 */
export function startAssault(world: World, count: number, mix?: Mix, form: Assault['form'] = ASSAULT, lay: Lay | null = null) {
  const scaledCount = Math.round(count * crowding(world, mix ?? form.mix)), running = world.assault;
  if (running && form === ASSAULT) {
    running.n = Math.min(running.form.max, running.n + scaledCount);
    if (running.crowd) running.crowd.n = running.n;
    return;
  }
  const joining = running?.phase === 'warn' ? running.n : 0; // announced and not here yet: it comes with the horde
  turnFront(world, form.line);
  const assault: Assault = world.assault = {
    form, a: world.front!, x: 0, y: 0, n: Math.min(form.max, scaledCount + joining), mix: mix ?? form.mix, phase: 'warn', t: form.warn, total: form.warn,
    crowd: null, lay, sites: null,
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
    n: assault.n, over: form.pour, mix: assault.mix, waits: form.waits, most: assault.lay?.most, batch: form.batch, place: () => (assault.lay ? assault.lay.place(world) : spawnPoint(world, 'front', form, assault.a)),
    opts: { emerge: form.emerge, march: form.march, pay: form.pay },
  });
  emitAssault(world, assault);
}
