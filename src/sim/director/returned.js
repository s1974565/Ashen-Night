// The machines that lived through the breakthrough fight again on the last night (FINALE.returned). They come down in the village as it begins with what the ship adds to them (core/reserve.js): squads in pods, the big ones first, and the tanks by carrier,
// and go to their places from there (stands.js). It is all there is: nobody comes for one that falls.
// world.returning {crew: [type] still in the ship, those that come in pods, tanks: how many wait there for their carriers, at: s of the night at which the next drop goes, n: drops so far, told: what allyReturn says} | null.
// Events: allyReturn {x, y, n: how many came back, reserve: how many the ship adds, short: fewer came back than two squads} as the first go.
import { FINALE } from '../../config/index.js';
import { NORTH } from '../../core/math.js';
import { scaledForce } from '../../core/heads.js';
import { isShort, reserveFor } from '../../core/reserve.js';
import { launchStrike } from '../calls.js';
import { sendCarrier } from '../carriers.js';
import { strengthOf } from '../squad/room.js';

const R = FINALE.returned;

/** How many of each kind live, on the field or fetched from it by now (ferry.js): {type: n}. */
export function standing(world) {
  const n = Object.fromEntries(R.order.map((type) => [type, world.fetched[type] ?? 0]));
  for (const a of world.allies) if (!a.dead && a.type in n) n[a.type]++;
  return n;
}

/** Those that live, as so many as they would be at the usual number of machines: so the story keeps them, and the last night makes of them what the player has set by then. */
export const survivors = (world) => Object.fromEntries(Object.entries(standing(world)).map(([type, n]) => [type, Math.round((n / world.swarm) * 100) / 100]));

/** Those that `came` back {type: n} (survivors) wait in the ship, and its reserve with them. */
export function setupReturn(world, came = {}) {
  const [back, reserve] = [came, reserveFor(came)].map((force) => scaledForce(force, world.swarm));
  const of = (type) => (back[type] ?? 0) + (reserve[type] ?? 0);
  world.returning = {
    crew: R.order.filter((type) => type !== R.carried).flatMap((type) => Array(of(type)).fill(type)), tanks: of(R.carried), at: R.first, n: 0,
    told: { n: strengthOf(back), reserve: strengthOf(reserve), short: isShort(came) },
  };
}

/** The village's square, where nobody of the swarm gets to. */
const squareOf = ({ arena: { w, h } }) => ({ x: R.square[0] * w, y: R.square[1] * h });

function sendTanks(world, n) {
  const { x, y } = squareOf(world);
  for (let i = 0; i < n; i++) {
    const [east, north] = R.tanks.at[i % R.tanks.at.length];
    sendCarrier(world, R.carried, x + east, y - north, NORTH, 'stand', true);
  }
}

function sendPods(world, r) {
  const { x, y } = squareOf(world);
  if (!r.n) world.events.emit('allyReturn', { x, y, ...r.told });
  const [east, north] = R.at[r.n++ % R.at.length], force = {};
  for (const type of r.crew.splice(0, R.each)) force[type] = (force[type] ?? 0) + 1;
  if (strengthOf(force)) launchStrike(world, 'squad', x + east, y - north, 0, -1, { force, pods: Math.min(R.pods, strengthOf(force)), mode: 'stand', returned: true });
  r.at += R.every;
}

export function updateReturn(world) {
  const r = world.returning;
  if (!r) return;
  if (world.time >= r.at && (r.crew.length || !r.n)) sendPods(world, r);
  if (r.tanks && world.time >= R.tanks.first) {
    sendTanks(world, r.tanks);
    r.tanks = 0;
  }
  if (r.n && !r.crew.length && !r.tanks) world.returning = null;
}
