import type { FlightShip } from './ship.ts';
import type { Curve, Motion } from '../curve.ts';

interface Turn { rate: number; lasts: number; time: number; pieces: Curve[] }
interface FlightPoint extends Motion { bank: number; turn: number }

// The way of the planes of a strike: out of the ship's hangar, round onto their lane, straight and level along it, round again and back into the
// hangar. The simulation knows only the lane (sim/salvo.ts); what draws the planes and what sounds them take the rest from here. Points as in core/flight/ship.ts.
import { SHIP } from '../../config/fleet/ship.ts';
import { hermite } from '../curve.ts';
import { angleDiff, clamp, lerp, smoothstep } from '../math.ts';
import { asOf, fromHangar, toHangar } from './ship.ts';

const aircraft = SHIP.aircraft;
const STEP = 1 / 40; // s between two points of a turn
const LOOK = 1 / 60; // s ahead at which a way's turning is measured

/** rad/s of a turn, t s after it begins: rolled into and out of over A.roll s. */
const turnRate = ({ rate, lasts }: Pick<Turn, 'rate' | 'lasts'>, elapsed: number) => rate * smoothstep(0, aircraft.roll, elapsed) * (1 - smoothstep(lasts, lasts + aircraft.roll, elapsed));

/**
 * The turn from an end of the lane, at (x, y, z) in the direction `heading` away from it, toward the hangar: faster and round, and up to the
 * slope at which the ship is seen, all of it gradually. { rate, lasts, time, pieces of STEP s, end (as a place on a way: core/flight/ship.ts) }.
 */
function turnToShip(ship: FlightShip, x: number, y: number, z: number, heading: number, speed: number) {
  const [door] = ship.ports.hangar, off = angleDiff(heading, Math.atan2(door.z - z, door.x - x)), lasts = Math.max(Math.abs(off) / aircraft.rate, aircraft.roll);
  const turn: Turn = { rate: off / lasts, lasts, time: Math.ceil((lasts + aircraft.roll) / STEP) * STEP, pieces: [] };
  const slope = (door.y - y) / Math.hypot(door.x - x, door.z - z), point = { x, y, z };
  const knot = (elapsed: number) => {
    const knotSpeed = speed * lerp(1, aircraft.haste, smoothstep(0, aircraft.gather, elapsed));
    return { ...point, dx: Math.cos(heading) * knotSpeed, dy: knotSpeed * slope * smoothstep(0, turn.time, elapsed), dz: Math.sin(heading) * knotSpeed };
  };
  let previous = knot(0);
  for (let elapsed = 0; elapsed < turn.time - STEP / 2; elapsed += STEP) {
    heading += turnRate(turn, elapsed + STEP / 2) * STEP;
    const next = knot(elapsed + STEP);
    for (const axis of ['x', 'y', 'z'] as const) point[axis] += ((previous[`d${axis}`] + next[`d${axis}`]) / 2) * STEP;
    const current = Object.assign(next, point);
    turn.pieces.push({
      x0: previous.x, y0: previous.y, z0: previous.z, vx0: previous.dx, vy0: previous.dy, vz0: previous.dz,
      x1: current.x, y1: current.y, z1: current.z, vx1: current.dx, vy1: current.dy, vz1: current.dz, T: STEP
    });
    previous = current;
  }
  return { ...turn, end: previous };
}

const ahead = {} as Motion; // scratch

/**
 * The way of the planes of one pass, whose middle flies `run` (jetRun of the sim) at the height `y`; they leave the hangar `out` s before the run
 * begins and are back in it SHIP.aircraft.home s after its end, wherever the ship has sailed by then; one that has jumped away meanwhile is only followed by those that
 * have not turned for home yet. Returns at(t, side, at): the place, t s after
 * the run began (< 0: before it), of the plane `side` to the right of the middle, with its velocity (dx, dy, dz), how fast it turns (turn, rad/s)
 * and its bank (radians, > 0 to the right).
 */
export function planFlight({ x0, y0, x1, y1, dur }: { x0: number; y0: number; x1: number; y1: number; dur: number }, ship: FlightShip, y: number, out: number) {
  const vx = (x1 - x0) / dur, vz = (y1 - y0) / dur, speed = Math.hypot(vx, vz), heading = Math.atan2(vz, vx), door = { ...ship.ports.hangar[0] };
  const turnIn = turnToShip(ship, x0, y, y0, heading + Math.PI, speed), turnOut = turnToShip(ship, x1, y, y1, heading, speed); // the one in is made from the lane backward
  const { end } = turnIn, wayIn = fromHangar(ship, { ...end, dx: -end.dx, dy: -end.dy, dz: -end.dz }, Math.max(out - turnIn.time, STEP), {});
  const wayHome = toHangar(ship, turnOut.end, aircraft.home - turnOut.time, {}), left = ship.jumps;
  let homeward = left; // jumps the ship had made as they turned for home

  /** On a turn, t s from the lane; sense: -1 on the way in, against its direction. */
  function onTurn(turn: Turn, elapsed: number, sense: number, at: FlightPoint) {
    const segment = Math.min(turn.pieces.length - 1, Math.floor(elapsed / STEP));
    hermite(turn.pieces[segment], Math.min(1, elapsed / STEP - segment), at);
    at.dx *= sense; at.dy *= sense; at.dz *= sense;
    at.turn = sense * turnRate(turn, elapsed);
  }

  /** On a way between a turn and the hangar, `t` s from the turn. Returns how far it is on it: 0 at the turn, 1 at the hangar. */
  function onWay(way: Curve, elapsed: number, sense: number, at: FlightPoint) {
    const far = clamp(elapsed / way.T, 0, 1), progress = sense > 0 ? far : 1 - far, [now] = asOf(ship, sense > 0 ? homeward : left).ports.hangar, aboard = smoothstep(0, 1, far);
    hermite(way, Math.min(1, progress + LOOK / way.T), ahead);
    hermite(way, progress, at);
    at.turn = clamp(angleDiff(Math.atan2(at.dz, at.dx), Math.atan2(ahead.dz, ahead.dx)) / LOOK, -aircraft.rate, aircraft.rate) * smoothstep(0, aircraft.roll, elapsed);
    at.x += (now.x - door.x) * aboard; at.y += (now.y - door.y) * aboard; at.z += (now.z - door.z) * aboard;
    return aboard;
  }

  return (elapsed: number, side: number, at: FlightPoint) => {
    if (elapsed < dur + turnOut.time) homeward = ship.jumps;
    const off = elapsed < 0 ? -elapsed : elapsed - dur, sense = elapsed < 0 ? -1 : 1, turn = elapsed < 0 ? turnIn : turnOut;
    let apart = side; // they come out of the hangar one behind another and spread out on their way
    if (off <= 0) Object.assign(at, { x: x0 + vx * elapsed, y, z: y0 + vz * elapsed, dx: vx, dy: 0, dz: vz, turn: 0 });
    else if (off < turn.time) onTurn(turn, off, sense, at);
    else apart *= 1 - onWay(elapsed < 0 ? wayIn : wayHome, off - turn.time, sense, at);
    const speedAtPoint = Math.hypot(at.dx, at.dz) || 1, speedScale = 1 - (apart * at.turn) / speedAtPoint; // on the inside of a turn slower, on the outside faster
    at.x -= (at.dz / speedAtPoint) * apart;
    at.z += (at.dx / speedAtPoint) * apart;
    at.dx *= speedScale;
    at.dz *= speedScale;
    at.bank = (at.turn / aircraft.rate) * aircraft.maxBank;
    return at;
  };
}
