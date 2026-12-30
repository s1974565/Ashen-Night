// The way of the planes of a strike: out of the ship's hangar, round onto their lane, straight and level along it, round again and back into the
// hangar. The simulation knows only the lane (sim/salvo.js); what draws the planes and what sounds them take the rest from here. Points as in core/ship.js.
import { SHIP } from '../config/ship.js';
import { hermite } from './curve.js';
import { angleDiff, clamp, lerp, smoothstep } from './math.js';
import { asOf, fromHangar, toHangar } from './ship.js';

const A = SHIP.aircraft;
const STEP = 1 / 40; // s between two points of a turn
const LOOK = 1 / 60; // s ahead at which a way's turning is measured

/** rad/s of a turn, t s after it begins: rolled into and out of over A.roll s. */
const turnRate = ({ rate, lasts }, t) => rate * smoothstep(0, A.roll, t) * (1 - smoothstep(lasts, lasts + A.roll, t));

/**
 * The turn from an end of the lane, at (x, y, z) in the direction `heading` away from it, toward the hangar: faster and round, and up to the
 * slope at which the ship is seen, all of it gradually. { rate, lasts, time, pieces of STEP s, end (as a place on a way: core/ship.js) }.
 */
function turnToShip(ship, x, y, z, heading, speed) {
  const [door] = ship.ports.hangar, off = angleDiff(heading, Math.atan2(door.z - z, door.x - x)), lasts = Math.max(Math.abs(off) / A.rate, A.roll);
  const turn = { rate: off / lasts, lasts, time: Math.ceil((lasts + A.roll) / STEP) * STEP, pieces: [], end: null };
  const slope = (door.y - y) / Math.hypot(door.x - x, door.z - z), point = { x, y, z };
  const knot = (t) => {
    const v = speed * lerp(1, A.haste, smoothstep(0, A.gather, t));
    return { ...point, dx: Math.cos(heading) * v, dy: v * slope * smoothstep(0, turn.time, t), dz: Math.sin(heading) * v };
  };
  let a = knot(0);
  for (let t = 0; t < turn.time - STEP / 2; t += STEP) {
    heading += turnRate(turn, t + STEP / 2) * STEP;
    const next = knot(t + STEP);
    for (const c of ['x', 'y', 'z']) point[c] += ((a[`d${c}`] + next[`d${c}`]) / 2) * STEP;
    const b = Object.assign(next, point);
    turn.pieces.push({ x0: a.x, y0: a.y, z0: a.z, vx0: a.dx, vy0: a.dy, vz0: a.dz, x1: b.x, y1: b.y, z1: b.z, vx1: b.dx, vy1: b.dy, vz1: b.dz, T: STEP });
    a = b;
  }
  turn.end = a;
  return turn;
}

const ahead = {}; // scratch

/**
 * The way of the planes of one pass, whose middle flies `run` (jetRun of the sim) at the height `y`; they leave the hangar `out` s before the run
 * begins and are back in it SHIP.aircraft.home s after its end, wherever the ship has sailed by then; one that has jumped away meanwhile is only followed by those that
 * have not turned for home yet. Returns at(t, side, at): the place, t s after
 * the run began (< 0: before it), of the plane `side` to the right of the middle, with its velocity (dx, dy, dz), how fast it turns (turn, rad/s)
 * and its bank (radians, > 0 to the right).
 */
export function planFlight({ x0, y0, x1, y1, dur }, ship, y, out) {
  const vx = (x1 - x0) / dur, vz = (y1 - y0) / dur, speed = Math.hypot(vx, vz), heading = Math.atan2(vz, vx), door = { ...ship.ports.hangar[0] };
  const turnIn = turnToShip(ship, x0, y, y0, heading + Math.PI, speed), turnOut = turnToShip(ship, x1, y, y1, heading, speed); // the one in is made from the lane backward
  const { end } = turnIn, wayIn = fromHangar(ship, { ...end, dx: -end.dx, dy: -end.dy, dz: -end.dz }, Math.max(out - turnIn.time, STEP), {});
  const wayHome = toHangar(ship, turnOut.end, A.home - turnOut.time, {}), left = ship.jumps;
  let homeward = left; // jumps the ship had made as they turned for home

  /** On a turn, t s from the lane; sense: -1 on the way in, against its direction. */
  function onTurn(turn, t, sense, at) {
    const i = Math.min(turn.pieces.length - 1, Math.floor(t / STEP));
    hermite(turn.pieces[i], Math.min(1, t / STEP - i), at);
    at.dx *= sense; at.dy *= sense; at.dz *= sense;
    at.turn = sense * turnRate(turn, t);
  }

  /** On a way between a turn and the hangar, `t` s from the turn. Returns how far it is on it: 0 at the turn, 1 at the hangar. */
  function onWay(way, t, sense, at) {
    const far = clamp(t / way.T, 0, 1), u = sense > 0 ? far : 1 - far, [now] = asOf(ship, sense > 0 ? homeward : left).ports.hangar, aboard = smoothstep(0, 1, far);
    hermite(way, Math.min(1, u + LOOK / way.T), ahead);
    hermite(way, u, at);
    at.turn = clamp(angleDiff(Math.atan2(at.dz, at.dx), Math.atan2(ahead.dz, ahead.dx)) / LOOK, -A.rate, A.rate) * smoothstep(0, A.roll, t);
    at.x += (now.x - door.x) * aboard; at.y += (now.y - door.y) * aboard; at.z += (now.z - door.z) * aboard;
    return aboard;
  }

  return (t, side, at) => {
    if (t < dur + turnOut.time) homeward = ship.jumps;
    const off = t < 0 ? -t : t - dur, sense = t < 0 ? -1 : 1, turn = t < 0 ? turnIn : turnOut;
    let apart = side; // they come out of the hangar one behind another and spread out on their way
    if (off <= 0) Object.assign(at, { x: x0 + vx * t, y, z: y0 + vz * t, dx: vx, dy: 0, dz: vz, turn: 0 });
    else if (off < turn.time) onTurn(turn, off, sense, at);
    else apart *= 1 - onWay(t < 0 ? wayIn : wayHome, off - turn.time, sense, at);
    const v = Math.hypot(at.dx, at.dz) || 1, k = 1 - (apart * at.turn) / v; // on the inside of a turn slower, on the outside faster
    at.x -= (at.dz / v) * apart;
    at.z += (at.dx / v) * apart;
    at.dx *= k;
    at.dz *= k;
    at.bank = (at.turn / A.rate) * A.maxBank;
    return at;
  };
}
