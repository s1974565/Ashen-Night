import type { Fleet, World } from './types.ts';
// The fleet that comes on the last night (ARMADA): world.fleet, null until it is called, then {t0 (world.time at which the ark jumps in), arrive (s from there until
// all of them are in place), seen, firing (it is in place), ships, called (the beacon has been thrown), waits (how often it has asked for that), waitT (s until it asks again),
// t: s since the ark came, line: y of the front the bands are measured from (fleet/bands.ts), focus: the middle of the field the shells fall on (fleet/focus.ts), call: null until the beacon has gone off, then {x, y, t: s since},
// ark {t: s to its next shot, shots, mark: {x, y} it will fire at, was: the one before}, null without one, fronts (of its blasts, fleet/ark.ts), rails [{ship, t: s to its next shot, fired: how many of this volley it has, prey}], wave (the shells that roll over the field now, fleet/guns.ts),
// squads: how many it has dropped beside the player (director/guards.ts), squadT: s to the next, passT, beyondT: s to the next plane ahead of the player and far off, rounds [{x, y, t: s until it lands, kind 'shell' | 'bomb' | 'ark'}]}.
// As it comes it saves the player: the planes strike near them, the rail guns at the giants, and both go on by themselves. The beacon sets off the rest: the shells of its ships on the thickest of the enemy, the ark at the
// horizon. It strikes as long as anybody is there.
// The ship that is there every night takes no part in it: it goes on with what the player calls.
// Events: fleetCall {t}, fleetSeen, fleetArrive, fleetWaits {n}, bombard {x, y, dirX, dirY}, launch {n}, wingRun and planeRun (fleet/planes.ts), fleetWave and fleetSalvo (fleet/guns.ts),
// arkShot (fleet/ark.ts).
import { ARMADA, SHIP } from '../config/index.ts';
import { fireArk, landArk, markNext, runFronts } from './fleet/ark.ts';
import { followPlayer, frontOf } from './fleet/bands.ts';
import { fireRails, landShell, rollOn } from './fleet/guns.ts';
import { landBomb, sendPlanes } from './fleet/planes.ts';
import { fallsOn } from './hull.ts';
import { stillComing } from './tide.ts';

const { ark: { first: FIRST }, rail: RAIL, ask: ASK, pass: PASS } = ARMADA;
const LAND = { shell: landShell, bomb: landBomb, ark: landArk };

/** The fleet skips shots near allies. Once it fires, follow the first shell all the way down. */
export const untilFirstShell = (call?: Fleet['call']) => call?.firstShell?.t ??
  Math.max(0, ARMADA.shells.first - (call?.t ?? 0)) + SHIP.falls.shell.flight;

export function callFleet(world: World) {
  world.fleet = {
    t0: world.time + ARMADA.lead, arrive: ARMADA.arrive, seen: false, firing: false, ships: ARMADA.ships, called: false, waits: 0, waitT: ASK.every, t: 0, line: frontOf(world), focus: null, call: null,
    ark: { t: Infinity, shots: 0, mark: null, was: null }, wave: null, fronts: [], squads: 0, squadT: 0, passT: PASS.first, beyondT: PASS.first, rounds: [],
    rails: Array.from({ length: ARMADA.ships }, (_, index) => ({ ship: index + 1, t: RAIL.first[index], fired: 0, prey: null })),
  };
  world.events.emit('fleetCall', { t: ARMADA.lead });
}

/** The beacon has gone off at (x, y): the signal for all of them, once. */
export function bombard(world: World, worldX: number, worldY: number, dirX: number, dirY: number) {
  const { fleet } = world;
  if (!fleet || fleet.call) return;
  fleet.called = true;
  fleet.call = { x: worldX, y: worldY, t: 0 };
  fleet.ark.t = FIRST;
  markNext(world, fleet);
  world.events.emit('bombard', { x: worldX, y: worldY, dirX, dirY });
}

/** Is there still somebody to fire at? By day those who are on their way home are let go. */
const isAnyoneLeft = (world: World) => world.enemies.some((enemy) => !enemy.dead) || (world.tide?.home ? stillComing(world) : world.tide?.left!) > 0;

/** In place, they ask for the beacon again and again. */
function wait(world: World, fleet: Fleet, dt: number) {
  fleet.waitT -= dt;
  if (fleet.waitT > 0) return;
  fleet.waitT = ASK.every;
  world.events.emit('fleetWaits', { n: ++fleet.waits });
}

/** What it does by itself from its coming on, and what it does beside that from the beacon on. */
function strike(world: World, fleet: Fleet, dt: number) {
  followPlayer(world, fleet, dt);
  const before = fleet.t, { call } = fleet;
  fleet.t += dt;
  if (call) call.t += dt;
  runFronts(world, fleet, dt);
  if (!isAnyoneLeft(world)) return;
  sendPlanes(world, fleet, before, dt);
  fireRails(world, fleet, dt);
  if (!call) return;
  rollOn(world, fleet, dt);
  fireArk(world, fleet, dt);
}

export function updateFleet(world: World, dt: number) {
  const { fleet, time } = world;
  if (!fleet) return;
  const since = time - fleet.t0;
  if (!fleet.seen && since >= 0) {
    fleet.seen = true;
    world.events.emit('fleetSeen', {});
  }
  if (!fleet.firing && since >= fleet.arrive) {
    fleet.firing = true;
    world.events.emit('fleetArrive', {});
  }
  if (!fleet.seen) return;
  strike(world, fleet, dt);
  if (fleet.firing && !fleet.called) wait(world, fleet, dt);
  fleet.rounds = fleet.rounds.filter((shot) => {
    shot.t -= dt;
    if (shot.t > 0) return true;
    LAND[shot.kind](world, shot.x, shot.y, fallsOn(world, shot.x, shot.y));
    return false;
  });
}
