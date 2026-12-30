import type { Arena, Point } from '../math.ts';
import type { Vector } from '../curve.ts';

export interface ArkPose extends Vector { yaw: number; pitch: number; stretch: number }
interface ArkLook { seen: number; clear: number; power: number; charge: number; cast: number; behind: number }
type Aim = { turn: number; dip: number };

// Where the ark is (world.fleet, config/fleet/ark.ts): it jumps in high over the town with its bow and the gun in it toward the plain, and creeps on ahead, slower and slower, until it stands.
// Points as in core/flight/ship.ts. Shared by what draws it, what comes out of its hangars and what sounds them.
import { ARK } from '../../config/fleet/ark.ts';
import { clamp, smoothstep, TAU } from '../math.ts';

const { place: place, way: way, barrel: barrel, look: { charge }, shot: { beam: { far: FAR } } } = ARK, jump = way.jump;

/**
 * The ark over an arena {w, h}, t s after it begins to show, written to out: { x, y, z, yaw, pitch (radians its bow hangs down) }, and as it comes stretch (how many times as long it is drawn).
 */
export function arkAt({ w: width, h: height }: Arena, time: number, out: Partial<ArkPose>) {
  const come = clamp(time / jump.time, 0, 1), left = 1 - clamp(time / way.over, 0, 1), on = way.glide * (1 - left * left) - jump.reach * (1 - come) ** 4; // how far its bow is ahead of where it comes in
  const hull = Math.cos(place.pitch) * place.ahead - on; // from its bow to its middle
  out.stretch = 1 + (jump.stretch - 1) * (1 - come) ** 2;
  out.pitch = place.pitch;
  out.yaw = place.yaw + Math.sin((time / way.sway[1]) * TAU) * way.sway[0];
  out.x = width / 2 + place.bow[0] - Math.cos(place.yaw) * hull;
  out.y = place.bow[1] + Math.sin(place.pitch) * place.ahead;
  out.z = height / 2 + place.bow[2] + Math.sin(place.yaw) * hull;
  return out as ArkPose;
}

/** A point [x, y, z] of ark space in the world, written to out. */
export function aboardArk({ x, y, z, yaw, pitch }: ArkPose, [px, py, pz]: readonly number[], out: Partial<Vector>) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cosine = Math.cos(yaw) * ARK.scale, sine = Math.sin(yaw) * ARK.scale, ahead = px * cp + py * sp;
  out.x = x + ahead * cosine + pz * sine;
  out.y = y + (py * cp - px * sp) * ARK.scale;
  out.z = z - ahead * sine + pz * cosine;
  return out as Vector;
}

/** Where the beam of its gun ends that is fired at (x, y) of the field, as seen from the eye at (ex, ez), written to out: on the horizon right behind that place, for the gun hangs so high that a line to the place itself would come down like something dropped. */
export function beamEnd({ x, y }: Point, ex: number, ez: number, out: Partial<Vector>) {
  const scale = FAR / Math.hypot(x - ex, y - ez);
  return Object.assign(out, { x: ex + (x - ex) * scale, y: 0, z: ez + (y - ez) * scale });
}

const pivot = {} as Vector; // scratch

/** How its barrel has to be laid for a line through it to meet the point (x, y, z), as far as it goes, written to out: turn (radians to the side of +Z of ark space), dip (down from where the bow points). */
export function layOn(ark: ArkPose, { x, y, z }: Vector, out: Partial<Aim>) {
  aboardArk(ark, [...barrel.pivot, 0], pivot);
  const dx = x - pivot.x, dy = y - pivot.y, dz = z - pivot.z, cosine = Math.cos(ark.yaw), sine = Math.sin(ark.yaw), cp = Math.cos(ark.pitch), sp = Math.sin(ark.pitch), ahead = dx * cosine - dz * sine, side = dx * sine + dz * cosine, on = ahead * cp - dy * sp;
  out.turn = clamp(Math.atan2(side, on), -barrel.turn, barrel.turn);
  out.dip = clamp(Math.atan2(-ahead * sp - dy * cp, Math.hypot(on, side)), 0, barrel.dip);
  return out as Aim;
}

/** Share of the way from where the barrel was laid for the last shot to where it is for the next, `left` s before that. */
export const laidBy = (left: number) => smoothstep(0, 1, (barrel.lays[0] - left) / (barrel.lays[0] - barrel.lays[1]));

/**
 * How it looks t s after it begins to show, written to out: seen (its lamps), clear (its hull), power (its windows wake from the bow aft), charge (light in its gun, from s to the next shot), cast (the light of its jump
 * over the field), behind (units behind its lamp that this light still is: it comes in low from the horizon and rises, so that the shadows it throws are long at first).
 */
export function arkLook({ t: left }: { t: number }, time: number, out: Partial<ArkLook>) {
  out.seen = out.clear = smoothstep(jump.shows[0], jump.shows[1], time);
  out.power = way.dark + (1 - way.dark) * smoothstep(way.wake[0], way.wake[1], time);
  out.charge = left < charge.time ? Math.max(0, 1 - left / charge.time) : 0;
  out.cast = smoothstep(0, way.cast.rise, time) * (1 - smoothstep(way.cast.gone[0], way.cast.gone[1], time));
  out.behind = way.cast.behind * (1 - clamp(time / way.cast.over, 0, 1)) ** 1.5;
  return out as ArkLook;
}

/** A hangar mouth: [x, y, z] of ark space, and which way out of it leads across the ship: outward (1) or into the vault between the keels (-1). */
export const BAYS = ARK.bays.flatMap(({ from, to, n: count, y, z, out }) => Array.from({ length: count }, (_, index) => [1, -1].map((side) => {
  const fraction = (index + 0.5) / count, mid = (range: number | number[]) => (Array.isArray(range) ? range[0] + (range[1] - range[0]) * fraction : range);
  return { at: [mid([from, to]), mid(y), side * mid(z)], out: side * out };
})).flat());
