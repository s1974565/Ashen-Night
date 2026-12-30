// The beams of the giants (hazards of kind 'line' with `active`): one straight ray from the mouth to its foot, which ends at the first thing in its way, the ground, a wall or a dome. Nothing burns but what lies under
// the foot, and that moves: along the line that was marked from one end to the other, or after the player.
// A beam h, past what hazards.js gives it: runs (its foot goes along the line; else after the player, `follow` units/s), once (who has no hull is struck once as its foot goes over them, whatever has one burns from then on and
// has lost all of its share when the beam is over; without it both only while the foot is on them, and what stops it on its way takes nothing: a sweep), till {x, y, z}: as far along its line as it gets,
// spot {x, y, z}: where its foot would be with nothing in its way, stop {x, y, z, dome?} | null: what is, rests: its foot lies on what it was aimed at, from: its mouth.
// Its own: burnt (s it has burnt), since (s since it last took anything of what it lies on), met (whom it has struck), lit [{t, kind, all, over, left}] (what burns, kindle), mark {x, y} (its last scorch).
import { ENEMIES, ENEMY_AI as AI } from '../../config/index.js';
import { clamp, dist2, lerp } from '../../core/math.js';
import { damageStructure, hitObstacle } from '../combat.js';
import { beamOnDome, dealtBy, wearDome } from '../domes.js';
import { damageSentry, footOf, reachable } from '../sentries.js';
import { coverOn, heightAt } from '../terrain.js';
import { blast, gatesUnder, gunsUnder, strike } from './attacks.js';

const HULLS = new Set(['site', 'sentry', 'wall']);

/** Is it for a thing with a hull (`at`)? Its line ends there, and its foot stays on it. */
const isForHull = ({ once, at }) => !!once && HULLS.has(at);

/** Does the beam of h only sweep by, so that what stands in its way takes nothing? */
const isSweep = (h) => h.runs && !h.once;

/** The line of a beam out of the mouth of `e` (at `mouth` of its height) at a thing of the kind `at` at (x, y): from where it comes down to the height of a machine to that thing, if it has a hull, or else `past` farther along the ground. */
export function beamLine(e, x, y, at, past, mouth) {
  const dx = x - e.x, dy = y - e.y, d = Math.max(1, Math.hypot(dx, dy)), from = 1 - Math.min(1, AI.beamBurns / (ENEMIES[e.type].height * mouth)), on = HULLS.has(at) ? 0 : past / d;
  return { kind: 'line', x: e.x + dx * from, y: e.y + dy * from, x2: x + dx * on, y2: y + dy * on, at };
}

/** How long the foot of such a beam lies on what it was aimed at, s, where nothing stops it. */
export const restOf = ({ lasts }) => lasts * (1 - AI.beamRun);

/** The mouth it comes from: [x, y, z]. */
function mouthOf({ map }, { owner: { x, y, type } }) {
  const { beam, height } = ENEMIES[type];
  return [x, y, heightAt(map, x, y) + height * beam.mouth];
}

/** The place k of the way along its line, on the ground, and at its end as high as what it is for. */
function along({ map }, h, k) {
  const x = lerp(h.x, h.x2, k), y = lerp(h.y, h.y2, k);
  return { x, y, z: heightAt(map, x, y) + (isForHull(h) ? h.up * k : 0) };
}

/** What stops a straight ray from the mouth of h before `end`: {x, y, z, dome?} or null. */
function stopOf(world, h, end) {
  const from = mouthOf(world, h), to = [end.x, end.y, end.z], met = world.domes.length ? beamOnDome(world, from, to) : null;
  const u = coverOn(world.map, from, to, { spare: isSweep(h) ? h.w / 2 : 0 });
  h.from = from;
  return u < 1 && !(met && met.u < u) ? { x: lerp(from[0], to[0], u), y: lerp(from[1], to[1], u), z: lerp(from[2], to[2], u) } : met;
}

/** Its foot goes on: after the player, slower than they walk, or along the line, on which it is at the end after the share AI.beamRun of its time where it rests there. */
function moveFoot(world, h, dt) {
  if (!h.follow) {
    h.spot = along(world, h, clamp(h.burnt / (h.lasts * (isForHull(h) ? AI.beamRun : 1)), 0, 1));
    return;
  }
  const { player: p } = world;
  if (p.mode !== 'dropping') Object.assign(h, { x2: p.x, y2: p.y });
  const d = Math.hypot(h.x2 - h.x, h.y2 - h.y), k = d > 0 ? Math.min(1, (h.follow * dt) / d) : 1;
  h.spot = along(world, h, k);
  Object.assign(h, { x: h.spot.x, y: h.spot.y, till: along(world, h, 1) });
}

/** Its foot has come to what it was aimed at, and nothing stops it but what stands so near to that that it belongs to it. */
const isThere = (h) => isForHull(h) && h.burnt >= h.lasts * AI.beamRun && (!h.stop || (!h.stop.dome && dist2(h.stop.x, h.stop.y, h.spot.x, h.spot.y) < (h.w / 2 + AI.cover.wall) ** 2));

/** What burns under its foot: a circle, or null where a dome takes it or a sweep does not get down. */
function burning(h) {
  const { stop, w, owner, purse, top, from } = h;
  if (stop && (stop.dome || isSweep(h))) return null;
  const { x, y } = stop && !h.rests ? stop : h.spot;
  return { kind: 'circle', x, y, r: w / 2, owner, purse, top, from, ox: owner.x, oy: owner.y };
}

/** A gate loses `amount` of its hull whatever its guard says. Event gateStruck {name, x, y, share: of its hull that is gone with it, source}. */
function breakGate(world, s, amount, source) {
  damageStructure(world, s, amount, true);
  world.events.emit('gateStruck', { name: s.name, x: s.x, y: s.y, share: amount / s.maxHp, source });
}

/** The same for every gate that `shape` touches. */
export function batter(world, shape, amount, source = shape.source) {
  for (const s of gatesUnder(world, shape)) breakGate(world, s, amount, source);
}

/** What one that burns on loses to h, by what it is: `gate` and `gun` the share for those (batter, maul), `wall` the obstacle it was aimed at, anything else what the fire does to a body like its own. */
const HARM = {
  gate: (world, h, s, amount) => { if (s.hp > 0) breakGate(world, s, amount, h.source); },
  gun: (world, h, s, amount) => damageSentry(world, s, amount, false, h.owner),
  wall: (world, h, o, amount) => { if (!o.dead) hitObstacle(world, o, amount, h.source, o.x, o.y, 'raw'); },
  site: (world, h, s, amount, fire) => strike(world, s, 'site', amount, fire, 0),
  sentry: (world, h, s, amount, fire) => strike(world, s, 'sentry', amount, fire, 0),
};

/** From now on t burns: it loses `all` over the `over` s that the beam has left. */
function kindle(h, t, kind, all, over) {
  if (all > 0 && !h.lit.some((l) => l.t === t && l.kind === kind)) h.lit.push({ t, kind, all, over, left: all });
}

/** Does a turret stand so high over the giant that its beam does not get at it, though its foot lies beside it on a wall? */
const isTooHigh = (world, h, s) => !reachable(world, s, h.x, h.y) && footOf(world, s) >= h.top;

/** Its foot goes over whoever stands there, `left` s before it is over. */
function runOver(world, h, fire, left, dt) {
  const { batter: gate, maul: gun, dps, lasts } = h;
  blast(world, fire, dps * dt, 0, (t, kind) => {
    if (kind === 'sentry' && isTooHigh(world, h, t)) return;
    if (HARM[kind]) return kindle(h, t, kind, dps * lasts * (kind === 'site' ? AI.siteFrac : 1), left);
    if (h.met.includes(t)) return;
    h.met.push(t);
    strike(world, t, kind, dps * AI.beamPass, fire, 0);
  });
  if (gate) for (const s of gatesUnder(world, fire)) kindle(h, s, 'gate', gate, left);
  if (gun) for (const s of gunsUnder(world, fire)) kindle(h, s, 'gun', gun, left);
  if (gun && h.wall && h.rests) kindle(h, h.wall, 'wall', gun, left);
}

/** What lies under its foot (`fire`) or burns since that has gone over it, or the dome that takes it, loses its share. */
function burn(world, h, fire) {
  const { stop, dps, lasts, since } = h, tick = AI.beamTick;
  h.tick = tick;
  h.since = 0;
  if (stop?.dome) return wearDome(world, stop.dome, dps * tick, stop.x, stop.y, stop.z, dealtBy(h));
  if (fire && !h.once) {
    blast(world, fire, dps * tick, 0);
    if (h.batter) batter(world, fire, (h.batter * tick) / lasts, h.source);
    if (h.maul) for (const s of gunsUnder(world, fire)) HARM.gun(world, h, s, (h.maul * tick) / lasts);
  }
  for (const l of h.lit) {
    const amount = Math.min(l.left, (l.all * since) / l.over);
    l.left -= amount;
    if (amount > 0) HARM[l.kind](world, h, l.t, amount, { ...h.spot, owner: h.owner, from: h.from });
  }
}

/** Its foot leaves a trail that glows. */
function scorch(world, h, { x, y, r }) {
  if (h.mark && dist2(h.mark.x, h.mark.y, x, y) < (r * AI.beamTrail) ** 2) return;
  h.mark = { x, y };
  world.decals.push({ x, y, r });
}

/** A beam that is only told yet shows no farther along its line than it will get. */
export function lookAlong(world, h, dt) {
  h.look = (h.look ?? 0) - dt;
  if (h.look > 0) return;
  h.look = AI.cover.look;
  const end = along(world, h, 1);
  h.till = isSweep(h) ? end : stopOf(world, h, end) ?? end;
}

/** One step of a beam that burns; true while it does. */
export function fireBeam(world, h, dt) {
  if (!(h.active > 0)) return false;
  if (!h.lit) Object.assign(h, { firing: true, burnt: 0, since: 0, met: [], lit: [], mark: null });
  const left = h.active;
  h.active -= dt;
  h.tick -= dt;
  h.burnt += dt;
  h.since += dt;
  moveFoot(world, h, dt);
  h.stop = stopOf(world, h, h.spot);
  h.rests = isThere(h);
  const fire = burning(h);
  if (fire && !h.stop) scorch(world, h, fire);
  if (fire && h.once) runOver(world, h, fire, left, dt);
  if (h.tick <= 0 || h.active <= 0) burn(world, h, fire);
  return h.active > 0;
}
