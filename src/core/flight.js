// The way of the planes of a strike: in on a wide turn, straight and level along their lane, off on a climbing turn. The simulation knows
// only the lane (sim/salvo.js); what draws the planes and what sounds them take the rest from here. Points as in core/ship.js.
import { SHIP } from '../config/ship.js';
import { hermite } from './curve.js';
import { angleDiff, clamp, lerp, smoothstep } from './math.js';

const A = SHIP.aircraft;
const STEP = 1 / 20; // s between two points of a way

/** rad/s of a turn, t s after it begins: rolled into and out of over A.roll s. */
const turnRate = ({ rate, lasts }, t) => rate * smoothstep(0, A.roll, t) * (1 - smoothstep(lasts, lasts + A.roll, t));

/** The turn that takes a plane at (x, z) from `heading` toward the ship, or, `other`, just as much of one to the other side. */
function turnToShip(ship, x, z, heading, speed, other) {
  const off = angleDiff(heading, Math.atan2(ship.z - z, ship.x - x)), side = off < 0 !== other ? -1 : 1, rate = speed / A.radius;
  return { rate: side * rate, lasts: clamp(Math.abs(off), ...A.sweep) / rate };
}

/** Makes the climb of a leg from height y as steep as it takes to stay clear of the mountains below it. */
function overMountains(pieces, y, ground) {
  const [usual, steepest] = A.climb;
  const need = pieces.reduce((most, p) => (p.y1 > y ? Math.max(most, (ground(p.x1, p.z1) + A.clear - y) / (p.y1 - y)) : most), 1);
  const k = Math.min(need, steepest / usual);
  for (const p of pieces) Object.assign(p, { y0: lerp(y, p.y0, k), y1: lerp(y, p.y1, k), vy0: p.vy0 * k, vy1: p.vy1 * k });
  return pieces;
}

/** The way from an end of the lane outward for `seconds`, as pieces of STEP s: faster, higher and round into its turn, all of it gradually. */
function leg(x, y, z, heading, speed, turn, seconds) {
  const point = { x, y, z };
  const knot = (t) => {
    const v = speed * lerp(1, A.haste, smoothstep(0, A.gather, t));
    return { ...point, vx: Math.cos(heading) * v, vy: v * A.climb[0] * smoothstep(0, A.pull, t), vz: Math.sin(heading) * v };
  };
  let a = knot(0);
  return Array.from({ length: Math.ceil(seconds / STEP) }, (_, i) => {
    const t = i * STEP;
    heading += turnRate(turn, t + STEP / 2) * STEP;
    const next = knot(t + STEP);
    for (const c of ['x', 'y', 'z']) point[c] += ((a[`v${c}`] + next[`v${c}`]) / 2) * STEP;
    const b = Object.assign(next, point), piece = {
      x0: a.x, y0: a.y, z0: a.z, vx0: a.vx, vy0: a.vy, vz0: a.vz, x1: b.x, y1: b.y, z1: b.z, vx1: b.vx, vy1: b.vy, vz1: b.vz, T: STEP };
    a = b;
    return piece;
  });
}

/**
 * The way of the planes of one pass, whose middle flies `run` (jetRun of the sim) at the height `y`. They come from the ship's side and go back to
 * it, every second pass round the other side. Returns at(t, side, out): the place, t s after the run began (< 0: before it), of the plane
 * `side` to the right of the middle, with its velocity (dx, dy, dz), how fast it turns (turn, rad/s) and its bank (radians, > 0 to the right).
 * ground(x, z): the height of the land, for those who see it.
 */
export function planFlight({ x0, y0, x1, y1, dur }, pass, ship, y, ground = () => -Infinity) {
  const vx = (x1 - x0) / dur, vz = (y1 - y0) / dur, speed = Math.hypot(vx, vz), heading = Math.atan2(vz, vx), other = pass % 2 === 1;
  const back = heading + Math.PI; // the way in is made from the lane backward
  const turnIn = turnToShip(ship, x0, y0, back, speed, other), turnOut = turnToShip(ship, x1, y1, heading, speed, other);
  const wayIn = overMountains(leg(x0, y, y0, back, speed, turnIn, A.seen.before), y, ground);
  const wayOut = overMountains(leg(x1, y, y1, heading, speed, turnOut, A.seen.after), y, ground);

  /** On a leg, t s from the lane; sense: -1 on the way in, against its direction. */
  function onLeg(pieces, turn, t, sense, out) {
    const i = Math.min(pieces.length - 1, Math.floor(t / STEP));
    hermite(pieces[i], Math.min(1, t / STEP - i), out);
    out.dx *= sense; out.dy *= sense; out.dz *= sense;
    out.turn = sense * turnRate(turn, t);
  }

  return function at(t, side, out) {
    if (t < 0) onLeg(wayIn, turnIn, -t, -1, out);
    else if (t > dur) onLeg(wayOut, turnOut, t - dur, 1, out);
    else Object.assign(out, { x: x0 + vx * t, y, z: y0 + vz * t, dx: vx, dy: 0, dz: vz, turn: 0 });
    const v = Math.hypot(out.dx, out.dz), k = 1 - (side * out.turn) / v; // on the inside of a turn slower, on the outside faster
    out.x -= (out.dz / v) * side;
    out.z += (out.dx / v) * side;
    out.dx *= k;
    out.dz *= k;
    out.bank = (out.turn * A.radius * A.maxBank) / speed;
    return out;
  };
}
