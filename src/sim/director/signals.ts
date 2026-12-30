import type { World } from '../types.ts';
// The calls for help out of a valley where nobody can be alive (config/missions/signal.ts): several voices, all from one house (map.signal). As long as a nest stands they are faint and nobody can say where
// they come from. With the last nest the swarm in the canyon goes to pieces, it gets quiet, and the house is marked: whoever stands before its open side for a while sees who called, and is not left
// alone with it: it comes along on the player's machine, and stays with them if that is lost. That is the night's second task: nothing new comes meanwhile, and no clock runs.
// world.signal {x, y, r (the circle before the house), house {x, y}, echo {x, y, up}, state 'calls' | 'open' | 'found' | 'aboard', next, at (times of the next and the latest call), voice (whose it was), heard (how many voices
// so far), near (the player has come close), progress (0..1), holding, foundAt, falls [[enemy, when]]}
// Events: signal {x, y, voice, clear (0..1: how near the player is)} each call; once each: signal1.. (a voice is heard for the first time), signalLeft {x, y}, signalNear {x, y}, signalFound {x, y}, signalAboard {x, y}.
import { ENEMIES, SIGNAL } from '../../config/index.ts';
import { climbOf } from '../../core/battle/echo.ts';
import { clamp, dist, dist2 } from '../../core/math.ts';
import { fellEnemy } from '../combat.ts';
import { callOff } from '../crowd.ts';

export function setupSignal(world: World) {
  world.signal = { ...world.map.signal!, state: 'calls', next: SIGNAL.first, at: -Infinity, voice: 0, heard: 0, near: false, progress: 0, holding: false, foundAt: null, falls: [] };
}

/** Is the house being looked for? Nothing new comes then. */
export const isSearching = ({ signal }: World) => !!signal && signal.state !== 'calls';
/** Is who called with the player? */
export const isAboard = ({ signal: signal }: World) => !signal || signal.state === 'aboard';

function call(world: World, circle: NonNullable<World['signal']>) {
  const { player: player, events, time } = world, open = circle.state !== 'calls';
  circle.voice = open ? SIGNAL.voices - 1 : circle.heard % SIGNAL.voices;
  circle.next = time + (open ? SIGNAL.looked : SIGNAL.every);
  circle.at = time;
  events.emit('signal', { x: circle.x, y: circle.y, voice: circle.voice, clear: clamp(1 - dist(player.x, player.y, circle.house.x, circle.house.y) / SIGNAL.reach, 0, 1) });
  if (!open && circle.heard++ < SIGNAL.voices) events.emit(`signal${circle.heard}` as "signal1" | "signal2" | "signal3", { x: circle.x, y: circle.y });
}

/** The last nest is gone: no more packs, and what is left falls by itself, one after the other. */
function goQuiet(world: World, circle: NonNullable<World['signal']>) {
  const { player: player, enemies } = world, { after, over, reach } = SIGNAL.hush;
  Object.assign(world, { assault: null, horde: null });
  callOff(world);
  const left = enemies.filter((enemy) => !enemy.dead && (!ENEMIES[enemy.type].static || dist2(enemy.x, enemy.y, circle.house.x, circle.house.y) < reach * reach));
  left.sort((enemy, otherEnemy) => dist2(otherEnemy.x, otherEnemy.y, player.x, player.y) - dist2(enemy.x, enemy.y, player.x, player.y));
  circle.falls = left.map((enemy, index) => [enemy, world.time + after + (over - after) * ((index + 1) / left.length)]);
  circle.state = 'open';
  circle.next = world.time + SIGNAL.looked;
  world.events.emit('signalLeft', { x: circle.x, y: circle.y });
}

function fallSilent(world: World, circle: NonNullable<World['signal']>) {
  while (circle.falls.length && circle.falls[0][1] <= world.time) {
    const [enemy] = circle.falls.shift()!;
    if (enemy.dead) continue;
    enemy.spent = true; // no blast of its own
    fellEnemy(world, enemy, 'dawn');
  }
}

function comeAlong({ player: player, time, events }: World, circle: NonNullable<World['signal']>) {
  if (circle.state === 'aboard' || climbOf(circle, time) < 1) return;
  circle.state = 'aboard';
  events.emit('signalAboard', { x: player.x, y: player.y });
}

/** left: how many nests stand. */
export function updateSignal(world: World, deltaTime: number, left: number) {
  const { player: player, time, events } = world, circle = world.signal!;
  if (circle.state === 'calls' && !left) goQuiet(world, circle);
  fallSilent(world, circle);
  if (circle.foundAt !== null) return comeAlong(world, circle);
  if (time >= circle.next) call(world, circle);
  if (circle.state !== 'open') return;
  if (!circle.near && dist(player.x, player.y, circle.house.x, circle.house.y) < SIGNAL.near) {
    circle.near = true;
    events.emit('signalNear', { x: circle.x, y: circle.y });
  }
  circle.holding = player.mode !== 'dropping' && dist2(player.x, player.y, circle.x, circle.y) < circle.r * circle.r;
  if (circle.holding) circle.progress = Math.min(1, circle.progress + deltaTime / SIGNAL.hold);
  if (circle.progress < 1) return;
  Object.assign(circle, { state: 'found', holding: false, foundAt: time });
  events.emit('signalFound', { x: circle.x, y: circle.y });
}
