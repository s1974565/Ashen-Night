// One-sided assaults: the swarm masses on one side of the player, is announced, then pours in from there all at once.
// world.front is that side (an angle seen from the player); the packs between assaults come from it too.
import { ASSAULT } from '../../config/index.js';
import { NORTH, TAU, angleDiff, angleTo } from '../../core/math.js';
import { crowding, muster } from '../crowd.js';
import { roomToward, spawnPoint } from '../spawn.js';

/** How deep the arena is along the whole of a `line` toward angle `a`. */
const roomAlong = (world, a, { spread }) => Math.min(roomToward(world, a - spread), roomToward(world, a), roomToward(world, a + spread));

const middleHead = ({ heads }) => heads[heads.length >> 1];
const towardHeads = (world) => angleTo(world.player.x, world.player.y, ...middleHead(world));

/** Turn world.front to a side with room for a `line` of machines, well away from the last one. */
export function turnFront(world, line = ASSAULT.line) {
  if (world.heads) return (world.front = world.convoy ? towardHeads(world) : NORTH); // every one of them lies there, but for those of the convoy
  const F = ASSAULT.front, rng = world.rng, old = world.front;
  const start = rng.next() * TAU;
  let best = start, bestRoom = -1;
  for (let i = 0; i < F.sides; i++) {
    const a = start + (i / F.sides) * TAU;
    if (old !== null && Math.abs(angleDiff(old, a)) < F.turn) continue;
    const room = roomAlong(world, a, line);
    if (room >= line.dist[1]) { best = a; break; }
    if (room > bestRoom) { best = a; bestRoom = room; }
  }
  world.front = angleDiff(0, best);
}

/**
 * The middle of a horde lies between its places (`lay`), which stay where they are once it has broken loose. Else where world.heads are set it stays at the middle one. Otherwise the middle of the line follows the player, so the announced direction
 * stays true while they move.
 */
function placeLine(world, s) {
  if (s.lay) {
    if (s.phase === 'warn') s.sites = s.lay.sites(world, s);
    s.x = s.sites.reduce((sum, [x]) => sum + x, 0) / s.sites.length;
    s.y = s.sites.reduce((sum, [, y]) => sum + y, 0) / s.sites.length;
    return;
  }
  if (world.heads) return ([s.x, s.y] = middleHead(world));
  const p = world.player, [lo, hi] = s.form.line.dist;
  const r = Math.min((lo + hi) / 2, roomToward(world, s.a));
  s.x = p.x + Math.cos(s.a) * r;
  s.y = p.y + Math.sin(s.a) * r;
}

/**
 * Announce an assault of `count` machines (before difficulty) drawn from the weights in `mix`, in the shape and pace of `form`
 * (ASSAULT, or HORDE for the one that covers a whole side); a plain one joins whatever is already under way. lay, for a horde: {sites(world, s) -> [[x, y]..], place(world) -> [x, y], most (alive at once)}.
 * world.assault: {form, a (angle), x, y (middle of its line), sites (of a horde: the places it climbs out at now), n, phase 'warn'|'pour', t, total, crowd}, until all of it is out.
 * Emits `assault {phase, x, y, a, n, t, pour (s it pours), horde}` when it is announced and again when it breaks loose; phase 'next': the next wave of a horde comes from elsewhere.
 */
export function startAssault(world, count, mix, form = ASSAULT, lay = null) {
  const n = Math.round(count * crowding(world, mix ?? form.mix)), running = world.assault;
  if (running && form === ASSAULT) {
    running.n = Math.min(running.form.max, running.n + n);
    if (running.crowd) running.crowd.n = running.n;
    return;
  }
  const joining = running?.phase === 'warn' ? running.n : 0; // announced and not here yet: it comes with the horde
  turnFront(world, form.line);
  const s = world.assault = {
    form, a: world.front, x: 0, y: 0, n: Math.min(form.max, n + joining), mix: mix ?? form.mix, phase: 'warn', t: form.warn, total: form.warn,
    crowd: null, lay, sites: null,
  };
  placeLine(world, s);
  emitAssault(world, s);
}

export function emitAssault(world, s, phase = s.phase) {
  world.events.emit('assault', { phase, x: s.x, y: s.y, a: s.a, n: s.n, t: s.total, pour: s.form.pour, horde: s.form !== ASSAULT });
}

export function updateAssault(world, dt) {
  const s = world.assault;
  if (!s) return;
  s.t = Math.max(0, s.t - dt);
  placeLine(world, s);
  if (s.t > 0) return;
  if (s.phase === 'pour') {
    if (!world.musters.includes(s.crowd)) world.assault = null;
    return;
  }
  const { form } = s;
  s.phase = 'pour';
  s.t = s.total = form.pour;
  s.crowd = muster(world, {
    n: s.n, over: form.pour, mix: s.mix, waits: form.waits, most: s.lay?.most, batch: form.batch, place: () => (s.lay ? s.lay.place(world) : spawnPoint(world, 'front', form, s.a)),
    opts: { emerge: form.emerge, march: form.march, pay: form.pay },
  });
  emitAssault(world, s);
}
