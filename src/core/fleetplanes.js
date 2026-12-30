// How the planes of the ark fly (events wingRun and planeRun, sim/fleet/planes.js): a function of the time since the event, for what draws and what sounds them. They come in from far off, sink to their height, go
// straight down their lanes, faster than anything else here, and away: those of the wing in a V, whose halves break away to the left and to the right, one plane after another from the middle outward, while the leader pulls up straight ahead. Points as in core/ship.js.
import { FLEET } from '../config/fleet.js';
import { clamp, smoothstep } from './math.js';

const { fly: F, turn: T } = FLEET.planes;

/** S by which plane i of the event `ev` is behind the leader. */
const behind = ({ n, back = 0, length, dur }, i) => (Math.abs(i - (n - 1) / 2) * back * dur) / length;

/** S from the event `ev` until the last of its planes is out of sight. */
export const flightTime = (ev) => ev.lead + ev.dur + (ev.n > 1 ? behind(ev, 0) + T.after + (T.each * (ev.n - 1)) / 2 + T.away : F.away);

/** Where plane i of the event `ev` is `since` s after it, written to out with its velocity (dx, dy, dz) how much of it shows (seen, 0..1) and whether it breaks away (turns: 0 before, 1 from half a second on). */
export function planeAt(ev, i, since, out) {
  out.turns = 0;
  const { n, apart, dirX, dirY, lead, dur, length, top } = ev, speed = length / dur, side = (i - (n - 1) / 2) * apart, end = lead + dur, t = since - behind(ev, i);
  let along = speed * (t - lead), off = side, a = 0, climb = 0, rise = 0; // a: rad off the lane
  const sink = clamp(t / (lead * F.down), 0, 1), high = F.from * (1 - smoothstep(0, 1, sink)), drop = -F.from * 6 * sink * (1 - sink) / (lead * F.down);
  if (n > 1) {
    const hand = Math.sign(side), left = t - end - T.after - T.each * Math.abs(i - (n - 1) / 2), rate = speed / T.radius;
    if (left > 0 && !hand) { climb = T.lead * left ** 2 / 2; rise = T.lead * left; out.turns = Math.min(1, left * 2); }
    else if (left > 0) {
      a = Math.min(left * rate, T.angle);
      const on = Math.max(0, left - T.angle / rate) * speed; // straight on after the turn
      along = speed * (t - lead - left) + Math.sin(a) * T.radius + Math.cos(a) * on;
      off = side + hand * ((1 - Math.cos(a)) * T.radius + Math.sin(a) * on);
      a *= hand;
      out.turns = Math.min(1, left * 2);
      climb = T.climb * left ** 2 / 2; rise = T.climb * left;
    }
  } else if (t > end) { climb = F.climb * (t - end) ** 2 / 2; rise = F.climb * (t - end); }
  out.x = ev.x + dirX * along - dirY * off;
  out.z = ev.y + dirY * along + dirX * off;
  out.y = top + high + climb;
  const c = Math.cos(a) * speed, s = Math.sin(a) * speed;
  out.dx = dirX * c - dirY * s;
  out.dz = dirY * c + dirX * s;
  out.dy = drop + rise;
  const gone = flightTime(ev);
  out.seen = smoothstep(0, F.shows, t) * (1 - smoothstep(gone - F.shows, gone, since));
  return out;
}
