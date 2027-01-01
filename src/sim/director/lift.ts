import type { Input, World } from '../types.ts';
import type { Lift } from './types.ts';
// After the battle. Once a night is won (`mission.lift` says when: dawn.ts) nothing can lose it any more, and nothing hurries: the player may hunt what is left or look
// at what has become of the place, while a carrier hangs low over open ground nearby and a beacon marks it. Whoever stands under it for a moment is taken hold of and
// carried up; that ends the night, in the canyon as soon as its ash has closed around them. Meanwhile other carriers fetch the machines that are left (ferry.ts); neither waits for the other.
//
// world.after {at (world.time as it was won), still (s nobody has been after the player), calm (the battle is over for them)}
// world.lift: null until the carrier sets out (`mission.liftAfter` s after the night is won), then {x, y, z (ground), r, state 'coming' | 'waiting' | 'reel' | 'away', t (s in it), board (0..1), holding, carrier (in world.carriers), from {x, y, z}, waits (a giant is too near for it to come down), waited (s, in all), mode
// ('mech' | 'pilot': who rides), fade (0..1)}
// Events: nightWon {left}, liftCall {x, y, t (s until it is there)}, liftHere {x, y}, liftGrab {x, y} (its cables come down), liftLatch {x, y} (they hold), liftAway {}, and as it ends missionWon {lifted: true}.
import { ASHPALL, CARRIER, ENEMIES, PICKUP } from '../../config/index.ts';
import { clamp, dist2 } from '../../core/math.ts';
import { OVER_PLACE, riderAt } from '../../core/flight/carrier.ts';
import { descentBlocked, launch } from '../carriers.ts';
import { heightAt } from '../terrain.ts';
import { eachComing } from '../tide.ts';
import { walking } from './bosses.ts';
import { headingAt, pickupSpot } from './carrierplaces.ts';
import { updateFerry } from './ferry.ts';

export function winNight(world: World) {
  world.after = { at: world.time, still: 0, calm: false };
  world.rally = null; // nobody has to fall back any more
  world.events.emit('nightWon', { left: world.dawn!.left });
  if (!world.mission.liftAfter) sendLift(world);
}

// ---------- the carrier ----------

/** Does a giant walk so near its place that it had better not come down? Not for ever: one that nobody can get at, or that stays off, must not keep the player here. */
function isBeset(world: World, { x: positionX, y: positionY, waited }: Lift) {
  const { reach, time } = world.mission.sweeps ? PICKUP.wait.covered : PICKUP.wait;
  return waited < time && walking(world).some((enemy) => dist2(enemy.x, enemy.y, positionX, positionY) < reach ** 2);
}

/** It is on its way in, or stays high over its place while there is a giant by it. */
function come(world: World, lift: Lift, deltaTime: number) {
  const { carrier: carrier } = lift, { ease } = PICKUP.wait;
  lift.waits = carrier.t <= OVER_PLACE && isBeset(world, lift);
  if (lift.waits) lift.waited += deltaTime;
  carrier.high = clamp(carrier.high! + (lift.waits ? deltaTime : -deltaTime) / ease, 0, 1);
  if (descentBlocked(world, carrier, deltaTime)) return;
  const next = Math.min(CARRIER.arrive, carrier.t + deltaTime);
  carrier.t = carrier.high > 0 ? Math.max(carrier.t, Math.min(next, OVER_PLACE)) : next;
}

function sendLift(world: World) {
  const at = pickupSpot(world);
  if (!at) return;
  const [positionX, positionY] = at, height = heightAt(world.map, positionX, positionY), { arena: { w: width, h: otherHeight } } = world;
  const carrier = launch(
    world,
    { job: 'home', x: positionX, y: positionY, z: height + PICKUP.hover, face: headingAt(world, positionX, positionY) ?? Math.atan2(otherHeight / 2 - positionY, width / 2 - positionX), hang: 0, ride: 0, high: 0 }
  );
  world.lift = { x: positionX, y: positionY, z: height, r: PICKUP.r, state: 'coming', t: 0, waits: false, waited: 0, board: 0, holding: false, carrier, from: null, mode: null, fade: 0 };
  world.lift.waits = isBeset(world, world.lift);
  carrier.high = world.lift.waits ? 1 : 0;
  world.events.emit('liftCall', { x: positionX, y: positionY, t: CARRIER.arrive });
}

// ---------- the quiet ----------

/** Is any machine after the player, or near enough to be? */
function isHunted(world: World) {
  const { x: positionX, y: positionY } = world.player, r2 = PICKUP.calm.reach ** 2;
  if (world.dawn!.left && world.enemies.some((enemy) => !enemy.dead && !ENEMIES[enemy.type].static && dist2(enemy.x, enemy.y, positionX, positionY) < r2)) return true;
  let comes = false;
  eachComing(world, (ex, ey) => { comes ||= dist2(ex, ey, positionX, positionY) < r2 * 4; });
  return comes;
}

/** Is the night won, and has nobody been after the player for a while? */
export const isQuiet = ({ after }: World) => !!after && after.still >= PICKUP.calm.after;

function settle(world: World, deltaTime: number) {
  const { after } = world;
  after!.still = isHunted(world) ? 0 : after!.still + deltaTime;
  if (after!.calm || !isQuiet(world) || !world.lift || world.player.mode === 'dropping') return;
  after!.calm = true;
  world.events.emit('fieldQuiet', {});
}

// ---------- the way home ----------

function enter(lift: Lift, state: string) {
  lift.state = state;
  lift.t = 0;
}

/** It has them: from here on the player only looks. */
function grab(world: World, lift: Lift) {
  const { player: player, call } = world;
  lift.from = { x: player.x, y: player.y, z: heightAt(world.map, player.x, player.y) + player.z };
  lift.mode = player.mode;
  lift.holding = false;
  player.mode = 'dropping';
  Object.assign(player, { vx: 0, vy: 0, dashT: 0, rocketQueue: 0 });
  call.ready = null;
  call.entered.length = 0;
  enter(lift, 'reel');
  world.events.emit('liftGrab', { x: player.x, y: player.y });
}

const at = { x: 0, y: 0, z: 0 }; // scratch: where the rider is

/** Has the ash over the canyon closed around them? There is nothing left to look at then. */
const isSwallowed = ({ map }: World) => !!map.pall && at.y > ASHPALL.closed;

const STATES = {
  coming(world: World, lift: Lift) {
    if (lift.carrier.t < CARRIER.arrive) return;
    enter(lift, 'waiting');
    world.events.emit('liftHere', { x: lift.x, y: lift.y });
  },
  waiting(world: World, lift: Lift, input: Input, deltaTime: number) {
    const player = world.player;
    lift.holding = player.mode !== 'dropping' && dist2(player.x, player.y, lift.x, lift.y) < lift.r ** 2;
    lift.board = clamp(lift.board + (lift.holding ? deltaTime / PICKUP.board : -deltaTime / PICKUP.leak), 0, 1);
    if (lift.board >= 1) grab(world, lift);
  },
  reel(world: World, lift: Lift, input: Input, deltaTime: number) {
    if (lift.t >= PICKUP.reel.latch && lift.t - deltaTime < PICKUP.reel.latch) world.events.emit('liftLatch', { x: lift.from!.x, y: lift.from!.y });
    if (lift.t < PICKUP.reel.time) return;
    enter(lift, 'away');
    world.events.emit('liftAway', {});
  },
  away(world: World, lift: Lift, input: Input) {
    const { time, fade, deaf } = PICKUP.ride;
    if (lift.t > deaf && (input?.jump || isSwallowed(world))) lift.t = Math.max(lift.t, time - fade);
    lift.carrier.ride = Math.max(lift.t, 1e-6);
    lift.fade = clamp((lift.t - time + fade) / fade, 0, 1);
    if (lift.t < time) return;
    world.status = 'won';
    world.events.emit('missionWon', { lifted: true });
  },
};

/** The rider is where the carrier has them, for whoever asks where the player is; the sight goes by riderAt itself (render/camera.ts). */
function carry(world: World, lift: Lift) {
  const player = world.player, { w: width, h: height } = world.arena;
  riderAt(lift as Lift & { from: NonNullable<Lift['from']> }, world.ship, at);
  player.x = clamp(at.x, player.radius, width - player.radius);
  player.y = clamp(at.z, player.radius, height - player.radius);
  player.z = Math.max(0, at.y - heightAt(world.map, player.x, player.y));
}

/** One step of the time after the battle. */
export function updateLift(world: World, input: Input, deltaTime: number) {
  settle(world, deltaTime);
  if (!world.lift && world.time >= world.after!.at + (world.mission.liftAfter ?? 0)) sendLift(world);
  const { lift } = world;
  if (!lift) return;
  const { carrier } = lift;
  if (!world.convoy && (world.ferry || isQuiet(world) || lift.from)) updateFerry(world, deltaTime);
  lift.t += deltaTime;
  if (lift.state === 'coming') come(world, lift, deltaTime);
  if (carrier.t >= CARRIER.arrive) carrier.hang! += deltaTime;
  STATES[lift.state as keyof typeof STATES](world, lift, input, deltaTime);
  if (lift.from) carry(world, lift);
}
