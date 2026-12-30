import type { Motion } from '../curve.ts';

export interface Flyover {
  n: number; back?: number; length: number; dur: number; lead: number; apart: number;
  dirX: number; dirY: number; x: number; y: number; top: number;
}
interface Plane extends Motion { seen: number; turns: number }

// How the planes of the ark fly (events wingRun and planeRun, sim/fleet/planes.ts): a function of the time since the event, for what draws and what sounds them. They come in from far off, sink to their height, go
// straight down their lanes, faster than anything else here, and away: those of the wing in a V, whose halves break away to the left and to the right, one plane after another from the middle outward, while the leader pulls up straight ahead. Points as in core/flight/ship.ts.
import { FLEET } from '../../config/fleet/fleet.ts';
import { clamp, smoothstep } from '../math.ts';

const { fly: flight, turn: turn } = FLEET.planes;

/** S by which plane i of the event `ev` is behind the leader. */
const behind = ({ n: count, back = 0, length, dur }: Flyover, planeIndex: number) => (Math.abs(planeIndex - (count - 1) / 2) * back * dur) / length;

/** S from the event `ev` until the last of its planes is out of sight. */
export const flightTime = (ev: Flyover) => ev.lead + ev.dur + (ev.n > 1 ? behind(ev, 0) + turn.after + (turn.each * (ev.n - 1)) / 2 + turn.away : flight.away);

/** Where plane i of the event `ev` is `since` s after it, written to out with its velocity (dx, dy, dz) how much of it shows (seen, 0..1) and whether it breaks away (turns: 0 before, 1 from half a second on). */
export function planeAt(ev: Flyover, planeIndex: number, since: number, out: Partial<Plane>) {
  out.turns = 0;
  const { n: count, apart, dirX, dirY, lead, dur, length, top } = ev, speed = length / dur, side = (planeIndex - (count - 1) / 2) * apart, end = lead + dur, elapsed = since - behind(ev, planeIndex);
  let along = speed * (elapsed - lead), off = side, angle = 0, climb = 0, rise = 0; // a: rad off the lane
  const sink = clamp(elapsed / (lead * flight.down), 0, 1), high = flight.from * (1 - smoothstep(0, 1, sink)), drop = -flight.from * 6 * sink * (1 - sink) / (lead * flight.down);
  if (count > 1) {
    const hand = Math.sign(side), left = elapsed - end - turn.after - turn.each * Math.abs(planeIndex - (count - 1) / 2), rate = speed / turn.radius;
    if (left > 0 && !hand) { climb = turn.lead * left ** 2 / 2; rise = turn.lead * left; out.turns = Math.min(1, left * 2); }
    else if (left > 0) {
      angle = Math.min(left * rate, turn.angle);
      const on = Math.max(0, left - turn.angle / rate) * speed; // straight on after the turn
      along = speed * (elapsed - lead - left) + Math.sin(angle) * turn.radius + Math.cos(angle) * on;
      off = side + hand * ((1 - Math.cos(angle)) * turn.radius + Math.sin(angle) * on);
      angle *= hand;
      out.turns = Math.min(1, left * 2);
      climb = turn.climb * left ** 2 / 2; rise = turn.climb * left;
    }
  } else if (elapsed > end) { climb = flight.climb * (elapsed - end) ** 2 / 2; rise = flight.climb * (elapsed - end); }
  out.x = ev.x + dirX * along - dirY * off;
  out.z = ev.y + dirY * along + dirX * off;
  out.y = top + high + climb;
  const forwardSpeed = Math.cos(angle) * speed, sideSpeed = Math.sin(angle) * speed;
  out.dx = dirX * forwardSpeed - dirY * sideSpeed;
  out.dz = dirY * forwardSpeed + dirX * sideSpeed;
  out.dy = drop + rise;
  const gone = flightTime(ev);
  out.seen = smoothstep(0, flight.shows, elapsed) * (1 - smoothstep(gone - flight.shows, gone, since));
  return out as Plane;
}
