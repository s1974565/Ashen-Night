// Where the ark is (world.fleet, config/ark.js): it jumps in high over the town with its bow and the gun in it toward the plain, and creeps on ahead, slower and slower, until it stands.
// Points as in core/ship.js. Shared by what draws it, what comes out of its hangars and what sounds them.
import { ARK } from '../config/ark.js';
import { clamp, smoothstep, TAU } from './math.js';

const { place: P, way: W, barrel: B, look: { charge }, shot: { beam: { far: FAR } } } = ARK, J = W.jump;

/**
 * The ark over an arena {w, h}, t s after it begins to show, written to out: { x, y, z, yaw, pitch (radians its bow hangs down) }, and as it comes stretch (how many times as long it is drawn).
 */
export function arkAt({ w, h }, t, out) {
  const come = clamp(t / J.time, 0, 1), left = 1 - clamp(t / W.over, 0, 1), on = W.glide * (1 - left * left) - J.reach * (1 - come) ** 4; // how far its bow is ahead of where it comes in
  const hull = Math.cos(P.pitch) * P.ahead - on; // from its bow to its middle
  out.stretch = 1 + (J.stretch - 1) * (1 - come) ** 2;
  out.pitch = P.pitch;
  out.yaw = P.yaw + Math.sin((t / W.sway[1]) * TAU) * W.sway[0];
  out.x = w / 2 + P.bow[0] - Math.cos(P.yaw) * hull;
  out.y = P.bow[1] + Math.sin(P.pitch) * P.ahead;
  out.z = h / 2 + P.bow[2] + Math.sin(P.yaw) * hull;
  return out;
}

/** A point [x, y, z] of ark space in the world, written to out. */
export function aboardArk({ x, y, z, yaw, pitch }, [px, py, pz], out) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch), c = Math.cos(yaw) * ARK.scale, s = Math.sin(yaw) * ARK.scale, ahead = px * cp + py * sp;
  out.x = x + ahead * c + pz * s;
  out.y = y + (py * cp - px * sp) * ARK.scale;
  out.z = z - ahead * s + pz * c;
  return out;
}

/** Where the beam of its gun ends that is fired at (x, y) of the field, as seen from the eye at (ex, ez), written to out: on the horizon right behind that place, for the gun hangs so high that a line to the place itself would come down like something dropped. */
export function beamEnd({ x, y }, ex, ez, out) {
  const k = FAR / Math.hypot(x - ex, y - ez);
  return Object.assign(out, { x: ex + (x - ex) * k, y: 0, z: ez + (y - ez) * k });
}

const pivot = {}; // scratch

/** How its barrel has to be laid for a line through it to meet the point (x, y, z), as far as it goes, written to out: turn (radians to the side of +Z of ark space), dip (down from where the bow points). */
export function layOn(ark, { x, y, z }, out) {
  aboardArk(ark, [...B.pivot, 0], pivot);
  const dx = x - pivot.x, dy = y - pivot.y, dz = z - pivot.z, c = Math.cos(ark.yaw), s = Math.sin(ark.yaw), cp = Math.cos(ark.pitch), sp = Math.sin(ark.pitch), ahead = dx * c - dz * s, side = dx * s + dz * c, on = ahead * cp - dy * sp;
  out.turn = clamp(Math.atan2(side, on), -B.turn, B.turn);
  out.dip = clamp(Math.atan2(-ahead * sp - dy * cp, Math.hypot(on, side)), 0, B.dip);
  return out;
}

/** Share of the way from where the barrel was laid for the last shot to where it is for the next, `left` s before that. */
export const laidBy = (left) => smoothstep(0, 1, (B.lays[0] - left) / (B.lays[0] - B.lays[1]));

/**
 * How it looks t s after it begins to show, written to out: seen (its lamps), clear (its hull), power (its windows wake from the bow aft), charge (light in its gun, from s to the next shot), cast (the light of its jump
 * over the field), behind (units behind its lamp that this light still is: it comes in low from the horizon and rises, so that the shadows it throws are long at first).
 */
export function arkLook({ t: left }, t, out) {
  out.seen = out.clear = smoothstep(J.shows[0], J.shows[1], t);
  out.power = W.dark + (1 - W.dark) * smoothstep(...W.wake, t);
  out.charge = left < charge.time ? Math.max(0, 1 - left / charge.time) : 0;
  out.cast = smoothstep(0, W.cast.rise, t) * (1 - smoothstep(...W.cast.gone, t));
  out.behind = W.cast.behind * (1 - clamp(t / W.cast.over, 0, 1)) ** 1.5;
  return out;
}

/** A hangar mouth: [x, y, z] of ark space, and which way out of it leads across the ship: outward (1) or into the vault between the keels (-1). */
export const BAYS = ARK.bays.flatMap(({ from, to, n, y, z, out }) => Array.from({ length: n }, (_, i) => [1, -1].map((side) => {
  const k = (i + 0.5) / n, mid = (a) => (Array.isArray(a) ? a[0] + (a[1] - a[0]) * k : a);
  return { at: [mid([from, to]), mid(y), side * mid(z)], out: side * out };
})).flat());
