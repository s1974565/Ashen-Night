// After the battle. Once a night is won (`mission.lift` says when: dawn.js) nothing can lose it any more, and nothing hurries: the player may hunt what is left or look
// at what has become of the place, while a carrier hangs low over open ground nearby and a beacon marks it. Whoever stands under it for a moment is taken hold of and
// carried up; that ends the night, in the canyon as soon as its ash has closed around them. Meanwhile other carriers fetch the machines that are left (ferry.js); neither waits for the other.
//
// world.after {at (world.time as it was won), still (s nobody has been after the player), calm (the battle is over for them)}
// world.lift: null until the carrier sets out (`mission.liftAfter` s after the night is won), then {x, y, z (ground), r, state 'coming' | 'waiting' | 'reel' | 'away', t (s in it), board (0..1), holding, carrier (in world.carriers), from {x, y, z}, waits (a giant is too near for it to come down), waited (s, in all), mode
// ('mech' | 'pilot': who rides), fade (0..1)}
// Events: nightWon {left}, liftCall {x, y, t (s until it is there)}, liftHere {x, y}, liftGrab {x, y} (its cables come down), liftLatch {x, y} (they hold), liftAway {}, and as it ends missionWon {lifted: true}.
import { ASHPALL, CARRIER, ENEMIES, PICKUP as P } from '../../config/index.js';
import { clamp, dist2 } from '../../core/math.js';
import { OVER_PLACE, riderAt } from '../../core/carrier.js';
import { launch } from '../carriers.js';
import { heightAt } from '../terrain.js';
import { eachComing } from '../tide.js';
import { walking } from './bosses.js';
import { headingAt, pickupSpot } from './carrierplaces.js';
import { updateFerry } from './ferry.js';

export function winNight(world) {
  world.after = { at: world.time, still: 0, calm: false };
  world.rally = null; // nobody has to fall back any more
  world.events.emit('nightWon', { left: world.dawn.left });
  if (!world.mission.liftAfter) sendLift(world);
}

// ---------- the carrier ----------

/** Does a giant walk so near its place that it had better not come down? Not for ever: one that nobody can get at, or that stays off, must not keep the player here. */
function isBeset(world, { x, y, waited }) {
  const { reach, time } = world.mission.sweeps ? P.wait.covered : P.wait;
  return waited < time && walking(world).some((e) => dist2(e.x, e.y, x, y) < reach ** 2);
}

/** It is on its way in, or stays high over its place while there is a giant by it. */
function come(world, lift, dt) {
  const { carrier: c } = lift, { ease } = P.wait;
  lift.waits = c.t <= OVER_PLACE && isBeset(world, lift);
  if (lift.waits) lift.waited += dt;
  c.high = clamp(c.high + (lift.waits ? dt : -dt) / ease, 0, 1);
  const next = Math.min(CARRIER.arrive, c.t + dt);
  c.t = c.high > 0 ? Math.max(c.t, Math.min(next, OVER_PLACE)) : next;
}

function sendLift(world) {
  const [x, y] = pickupSpot(world), z = heightAt(world.map, x, y), { arena: { w, h } } = world;
  const carrier = launch(world, { job: 'home', x, y, z: z + P.hover, face: headingAt(world, x, y) ?? Math.atan2(h / 2 - y, w / 2 - x), hang: 0, ride: 0, high: 0 });
  world.lift = { x, y, z, r: P.r, state: 'coming', t: 0, waits: false, waited: 0, board: 0, holding: false, carrier, from: null, mode: null, fade: 0 };
  world.lift.waits = isBeset(world, world.lift);
  carrier.high = world.lift.waits ? 1 : 0;
  world.events.emit('liftCall', { x, y, t: CARRIER.arrive });
}

// ---------- the quiet ----------

/** Is any machine after the player, or near enough to be? */
function isHunted(world) {
  const { x, y } = world.player, r2 = P.calm.reach ** 2;
  if (world.dawn.left && world.enemies.some((e) => !e.dead && !ENEMIES[e.type].static && dist2(e.x, e.y, x, y) < r2)) return true;
  let comes = false;
  eachComing(world, (ex, ey) => { comes ||= dist2(ex, ey, x, y) < r2 * 4; });
  return comes;
}

/** Is the night won, and has nobody been after the player for a while? */
export const isQuiet = ({ after }) => !!after && after.still >= P.calm.after;

function settle(world, dt) {
  const { after } = world;
  after.still = isHunted(world) ? 0 : after.still + dt;
  if (after.calm || !isQuiet(world) || !world.lift || world.player.mode === 'dropping') return;
  after.calm = true;
  world.events.emit('fieldQuiet', {});
}

// ---------- the way home ----------

function enter(lift, state) {
  lift.state = state;
  lift.t = 0;
}

/** It has them: from here on the player only looks. */
function grab(world, lift) {
  const { player: p, call } = world;
  lift.from = { x: p.x, y: p.y, z: heightAt(world.map, p.x, p.y) + p.z };
  lift.mode = p.mode;
  lift.holding = false;
  p.mode = 'dropping';
  Object.assign(p, { vx: 0, vy: 0, dashT: 0, rocketQueue: 0 });
  call.ready = null;
  call.entered.length = 0;
  enter(lift, 'reel');
  world.events.emit('liftGrab', { x: p.x, y: p.y });
}

const at = {}; // scratch: where the rider is

/** Has the ash over the canyon closed around them? There is nothing left to look at then. */
const isSwallowed = ({ map }) => !!map.pall && at.y > ASHPALL.closed;

const STATES = {
  coming(world, lift) {
    if (lift.carrier.t < CARRIER.arrive) return;
    enter(lift, 'waiting');
    world.events.emit('liftHere', { x: lift.x, y: lift.y });
  },
  waiting(world, lift, input, dt) {
    const p = world.player;
    lift.holding = p.mode !== 'dropping' && dist2(p.x, p.y, lift.x, lift.y) < lift.r ** 2;
    lift.board = clamp(lift.board + (lift.holding ? dt / P.board : -dt / P.leak), 0, 1);
    if (lift.board >= 1) grab(world, lift);
  },
  reel(world, lift, input, dt) {
    if (lift.t >= P.reel.latch && lift.t - dt < P.reel.latch) world.events.emit('liftLatch', { x: lift.from.x, y: lift.from.y });
    if (lift.t < P.reel.time) return;
    enter(lift, 'away');
    world.events.emit('liftAway', {});
  },
  away(world, lift, input) {
    const { time, fade, deaf } = P.ride;
    if (lift.t > deaf && (input?.jump || isSwallowed(world))) lift.t = Math.max(lift.t, time - fade);
    lift.carrier.ride = Math.max(lift.t, 1e-6);
    lift.fade = clamp((lift.t - time + fade) / fade, 0, 1);
    if (lift.t < time) return;
    world.status = 'won';
    world.events.emit('missionWon', { lifted: true });
  },
};

/** The rider is where the carrier has them, for whoever asks where the player is; the sight goes by riderAt itself (render/camera.js). */
function carry(world, lift) {
  const p = world.player, { w, h } = world.arena;
  riderAt(lift, world.ship, at);
  p.x = clamp(at.x, p.radius, w - p.radius);
  p.y = clamp(at.z, p.radius, h - p.radius);
  p.z = Math.max(0, at.y - heightAt(world.map, p.x, p.y));
}

/** One step of the time after the battle. */
export function updateLift(world, input, dt) {
  settle(world, dt);
  if (!world.lift && world.time >= world.after.at + world.mission.liftAfter) sendLift(world);
  const { lift } = world;
  if (!lift) return;
  const { carrier } = lift;
  if (world.ferry || isQuiet(world) || lift.from) updateFerry(world, dt); // whoever leaves at once sees them come as well
  lift.t += dt;
  if (lift.state === 'coming') come(world, lift, dt);
  if (carrier.t >= CARRIER.arrive) carrier.hang += dt;
  STATES[lift.state](world, lift, input, dt);
  if (lift.from) carry(world, lift);
}
