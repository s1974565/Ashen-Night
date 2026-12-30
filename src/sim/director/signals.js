// The calls for help out of a valley where nobody can be alive (config/signal.js): several voices, all from one house (map.signal). As long as a nest stands they are faint and nobody can say where
// they come from. With the last nest the swarm in the canyon goes to pieces, it gets quiet, and the house is marked: whoever stands before its open side for a while sees who called, and is not left
// alone with it: it comes along on the player's machine, and stays with them if that is lost. That is the night's second task: nothing new comes meanwhile, and no clock runs.
// world.signal {x, y, r (the circle before the house), house {x, y}, echo {x, y, up}, state 'calls' | 'open' | 'found' | 'aboard', next, at (times of the next and the latest call), voice (whose it was), heard (how many voices
// so far), near (the player has come close), progress (0..1), holding, foundAt, falls [[enemy, when]]}
// Events: signal {x, y, voice, clear (0..1: how near the player is)} each call; once each: signal1.. (a voice is heard for the first time), signalLeft {x, y}, signalNear {x, y}, signalFound {x, y}, signalAboard {x, y}.
import { ENEMIES, SIGNAL as S } from '../../config/index.js';
import { climbOf } from '../../core/echo.js';
import { clamp, dist, dist2 } from '../../core/math.js';
import { fellEnemy } from '../combat.js';
import { callOff } from '../crowd.js';

export function setupSignal(world) {
  world.signal = { ...world.map.signal, state: 'calls', next: S.first, at: -Infinity, voice: 0, heard: 0, near: false, progress: 0, holding: false, foundAt: null, falls: [] };
}

/** Is the house being looked for? Nothing new comes then. */
export const isSearching = ({ signal }) => !!signal && signal.state !== 'calls';
/** Is who called with the player? */
export const isAboard = ({ signal: s }) => !s || s.state === 'aboard';

function call(world, s) {
  const { player: p, events, time } = world, open = s.state !== 'calls';
  s.voice = open ? S.voices - 1 : s.heard % S.voices;
  s.next = time + (open ? S.looked : S.every);
  s.at = time;
  events.emit('signal', { x: s.x, y: s.y, voice: s.voice, clear: clamp(1 - dist(p.x, p.y, s.house.x, s.house.y) / S.reach, 0, 1) });
  if (!open && s.heard++ < S.voices) events.emit(`signal${s.heard}`, { x: s.x, y: s.y });
}

/** The last nest is gone: no more packs, and what is left falls by itself, one after the other. */
function goQuiet(world, s) {
  const { player: p, enemies } = world, { after, over, reach } = S.hush;
  Object.assign(world, { assault: null, horde: null });
  callOff(world);
  const left = enemies.filter((e) => !e.dead && (!ENEMIES[e.type].static || dist2(e.x, e.y, s.house.x, s.house.y) < reach * reach));
  left.sort((a, b) => dist2(b.x, b.y, p.x, p.y) - dist2(a.x, a.y, p.x, p.y));
  s.falls = left.map((e, i) => [e, world.time + after + (over - after) * ((i + 1) / left.length)]);
  s.state = 'open';
  s.next = world.time + S.looked;
  world.events.emit('signalLeft', { x: s.x, y: s.y });
}

function fallSilent(world, s) {
  while (s.falls.length && s.falls[0][1] <= world.time) {
    const [e] = s.falls.shift();
    if (e.dead) continue;
    e.spent = true; // no blast of its own
    fellEnemy(world, e, 'dawn');
  }
}

function comeAlong({ player: p, time, events }, s) {
  if (s.state === 'aboard' || climbOf(s, time) < 1) return;
  s.state = 'aboard';
  events.emit('signalAboard', { x: p.x, y: p.y });
}

/** left: how many nests stand. */
export function updateSignal(world, dt, left) {
  const { signal: s, player: p, time, events } = world;
  if (s.state === 'calls' && !left) goQuiet(world, s);
  fallSilent(world, s);
  if (s.foundAt !== null) return comeAlong(world, s);
  if (time >= s.next) call(world, s);
  if (s.state !== 'open') return;
  if (!s.near && dist(p.x, p.y, s.house.x, s.house.y) < S.near) {
    s.near = true;
    events.emit('signalNear', { x: s.x, y: s.y });
  }
  s.holding = p.mode !== 'dropping' && dist2(p.x, p.y, s.x, s.y) < s.r * s.r;
  if (s.holding) s.progress = Math.min(1, s.progress + dt / S.hold);
  if (s.progress < 1) return;
  Object.assign(s, { state: 'found', holding: false, foundAt: time });
  events.emit('signalFound', { x: s.x, y: s.y });
}
