import type { World } from '../types.ts';
import { SIGNAL } from '../../config/index.ts';
import { climbOf } from '../../core/battle/echo.ts';
import { clamp, dist } from '../../core/math.ts';
import { callOff } from '../crowd.ts';
import { canyonThreat, clearStragglers } from './dawn.ts';
import { holdCircle } from './sides.ts';

export function setupSignal(world: World) {
  world.signal = { ...world.map.signal!, state: 'calls', left: 0, quiet: 0, next: SIGNAL.first, at: -Infinity, voice: 0, heard: 0, near: false, progress: 0, holding: false, foundAt: null };
}

/** Is the house being looked for? Nothing new comes then. */
export const isSearching = ({ signal }: World) => !!signal && signal.state !== 'calls' && signal.state !== 'clearing';
/** Is who called with the player? */
export const isAboard = ({ signal: signal }: World) => !signal || signal.state === 'aboard';

function call(world: World, circle: NonNullable<World['signal']>) {
  const { player, events, time } = world, open = circle.state === 'open';
  circle.voice = open ? SIGNAL.voices - 1 : circle.heard % SIGNAL.voices;
  circle.next = time + (open ? SIGNAL.looked : SIGNAL.every);
  circle.at = time;
  events.emit('signal', { x: circle.x, y: circle.y, voice: circle.voice, clear: clamp(1 - dist(player.x, player.y, circle.house.x, circle.house.y) / SIGNAL.reach, 0, 1) });
  if (!open && circle.heard++ < SIGNAL.voices) events.emit(`signal${circle.heard}` as "signal1" | "signal2" | "signal3", { x: circle.x, y: circle.y });
}

/** A warning owns its whole wave. Once pouring, only its unsent ranks and queued bodies remain to be counted. */
function incoming({ assault, musters, queue, burrows }: World) {
  let count = queue.n;
  if (assault?.phase === 'warn') count += assault.n;
  for (const group of musters) if (!group.opts.from?.dead) count += group.n - group.sent;
  for (const ambush of burrows) count += ambush.count;
  return count;
}

function comeAlong({ player: player, time, events }: World, circle: NonNullable<World['signal']>) {
  if (circle.state === 'aboard' || climbOf(circle, time) < 1) return;
  circle.state = 'aboard';
  events.emit('signalAboard', { x: player.x, y: player.y });
}

export function updateSignal(world: World, deltaTime: number, nests: number) {
  const { player, time, events } = world, circle = world.signal!;
  if (!nests && !isSearching(world)) {
    const pending = incoming(world);
    let left = pending;
    for (const enemy of world.enemies) if (canyonThreat(enemy)) left++;
    clearStragglers(world, circle, left, deltaTime, pending);
    if (circle.left) {
      if (circle.state === 'calls') events.emit('signalMasked', { x: player.x, y: player.y });
      circle.state = 'clearing';
      return;
    }
    callOff(world);
    world.assault = null;
    world.hives.length = 0;
    circle.state = 'open';
    circle.next = time + SIGNAL.looked;
    events.emit('signalLeft', { x: circle.x, y: circle.y });
  }
  if (circle.foundAt !== null) return comeAlong(world, circle);
  if (time >= circle.next) call(world, circle);
  if (circle.state !== 'open') return;
  if (!circle.near && dist(player.x, player.y, circle.house.x, circle.house.y) < SIGNAL.near) {
    circle.near = true;
    events.emit('signalNear', { x: circle.x, y: circle.y });
  }
  holdCircle(player, circle, deltaTime, SIGNAL.hold);
  if (circle.progress < 1) return;
  Object.assign(circle, { state: 'found', holding: false, foundAt: time });
  events.emit('signalFound', { x: circle.x, y: circle.y });
}
