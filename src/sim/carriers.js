// Carriers (config/carrier.js): world.carriers [{job: 'bring' (it sets an allied machine down) | 'home' (it has come for the player, director/lift.js) | 'grip' | 'hold' (it fetches one machine, or as many as fit into its hold: director/ferry.js),
// type (ALLIES; what hangs in its grip, else null), x, y, z (ground), face, t, down, jumps (how often the ship had jumped as it set out, or turned for home), rest (0..1: how far its engines have sunk while it stands)}].
// bring: mode, returned; world.toBring {list [{type, x, y, ahead, mode, returned}]: those that still wait in the hangar for the one before them, from: s of the night at which the next may go, n: how many have gone}. grip and hold: holds (it stays on the ground until the ferry lets it go), hovered (s it has waited over the player's head). grip: from {x, y, z, face, aim} | null. hold: ramp (0..1 open), slope, riders, hovers (only its ramp touches the ground). Nothing harms one.
// Events: carrierDown {x, y, job} as it sets its load down, or itself.
import { ALLIES, CARRIER, FERRY } from '../config/index.js';
import { OVER_PLACE, carrierAt, carrierGone, fromHull, outbound } from '../core/carrier.js';
import { dist2 } from '../core/math.js';
import { spawnAlly } from './allies.js';
import { comeClear } from './gunnery.js';
import { landingGround } from './clearsky.js';
import { riseOver } from './landway.js';
import { heightAt } from './terrain.js';

const P = {}, ROOM = 120; // scratch; how far over a slope it has to pass
const CRAFT = { kind: 'wing' }; // its way from the ship (sim/reach.js)

/** One sets out from the ship for (x, y), where it will stand or hang facing `face`. */
export function launch(world, { job, x, y, face, type = null, z = heightAt(world.map, x, y), ...more }) {
  const c = { job, type, x, y, z, face, t: 0, down: false, jumps: world.ship.jumps, rest: 0, rise: 0, ...more };
  c.rise = riseOver(world.map, c, ROOM, CARRIER.arrive + CARRIER.wait + CARRIER.leave, (rise, t) => carrierAt({ ...c, job: 'bring', rise, t }, world.ship, P));
  world.carriers.push(c);
  return c;
}

/** One with an allied machine sets off for (x, y) from the ship, as soon as the one before it is far enough on its way; `ahead`: the sim angle the fight lies in, which the machine will face. mode, returned: see spawnAlly. */
export function sendCarrier(world, type, x, y, ahead, mode, returned = false) {
  world.toBring.list.push({ type, x, y, ahead, mode, returned });
  bringNext(world);
}

function bringNext(world) {
  const b = world.toBring;
  if (!b.list.length || world.time < b.from) return;
  const { type, x, y, ahead, mode, returned } = b.list.shift(), { search: { room, ...search }, apart, clear } = CARRIER;
  const alone = (px, py) => world.carriers.every((c) => dist2(c.x, c.y, px, py) >= clear * clear), fit = ALLIES[type].radius;
  const [px, py] = landingGround(world, x, y, room, search, null, alone) ?? landingGround(world, x, y, fit, search, null, alone) ?? landingGround(world, x, y, fit, search);
  comeClear(world, CRAFT, { x: px, y: py });
  launch(world, { job: 'bring', type, x: px, y: py, face: ahead, mode, returned });
  b.from = world.time + apart[b.n++ % apart.length];
}

/** Does the player stand under a hull that is about to come down there? */
function isUnder({ player: p }, c) {
  const { hull, ramp, under: { room } } = FERRY, [ahead, right] = fromHull(c, p.x, p.y);
  return p.mode !== 'dropping' && ahead > ramp.hinge - ramp.long - room && ahead < hull.ahead + room && Math.abs(right) < hull.half + room;
}

/** The clock of one that fetches: it stays high over its place for a moment while the player is right under it, and on the ground until it is let go. */
function goOn(world, c, dt) {
  const { arrive } = CARRIER, waits = c.job === 'hold' && c.t <= OVER_PLACE && c.t + dt > OVER_PLACE && c.hovered < FERRY.under.time && isUnder(world, c);
  if (waits) c.hovered += dt;
  else c.t = c.holds && c.t <= arrive ? Math.min(arrive, c.t + dt) : c.t + dt;
  const stands = c.job === 'hold' && c.holds && !c.hovers && c.t >= arrive;
  c.rest = Math.min(1, Math.max(0, c.rest + (stands ? dt : -dt) / CARRIER.rest.ease));
}

export function updateCarriers(world, dt) {
  bringNext(world);
  for (const c of world.carriers) {
    if (c.job === 'home') continue;
    const out = outbound(c);
    if (c.job === 'bring') c.t += dt; else goOn(world, c, dt);
    if (out && !outbound(c)) c.jumps = world.ship.jumps;
    if (c.down || c.t < CARRIER.arrive) continue;
    c.down = true;
    if (c.job === 'bring') spawnAlly(world, c.type, c.x, c.y, { mode: c.mode, face: c.face, returned: c.returned });
    world.events.emit('carrierDown', { x: c.x, y: c.y, job: c.job });
  }
  if (world.carriers.some(carrierGone)) world.carriers = world.carriers.filter((c) => !carrierGone(c));
}
