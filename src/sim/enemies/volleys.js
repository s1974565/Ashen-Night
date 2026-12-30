// The swarm's strikes: what the giant lobs at the player or whoever else is in reach (marks.js), from wherever it is, while it walks and fights on (GIANT.volley). They come in
// bursts with a pause between two, every shot is shown on the ground from the moment it is fired, and every pattern leaves ways out.
import { ENEMIES, GIANT } from '../../config/index.js';
import { TAU, clamp, dist, dist2 } from '../../core/math.js';
import { purseOf } from '../hazards.js';
import { lob } from './attacks.js';
import { roll } from './body.js';
import { claimPlayer, drawMark } from './marks.js';

const V = GIANT.volley, KINDS = Object.keys(V.kinds);
const TRIES = 240; // for a rain's spots before it goes with fewer

const around = (a, r, { x, y }) => [x + Math.cos(a) * r, y + Math.sin(a) * r];

/** Spread evenly around the player, the ring turned at random. */
function ring(rng, at, n, [near, far]) {
  const a = rng.next() * TAU;
  return Array.from({ length: n }, (_, i) => around(a + (i / n) * TAU, rng.range(near, far), at));
}

/** Where a round of each kind comes down, in the order in which it lands. at: where it is aimed; a: the giant's heading to it. */
const PATTERNS = {
  spore(rng, at, a, { count, scatter, apart }) {
    const spots = [[at.x, at.y]];
    for (let i = 0; i < TRIES && spots.length < count; i++) {
      const [x, y] = around(rng.next() * TAU, Math.sqrt(rng.next()) * scatter, at);
      if (spots.every(([sx, sy]) => dist2(x, y, sx, sy) >= apart * apart)) spots.push([x, y]);
    }
    return spots;
  },
  trail(rng, at, a, { count, step, turn }, round) {
    const b = a + (round ? (round % 2 ? 1 : -1) * turn : 0);
    return Array.from({ length: count }, (_, i) => around(b, (i - (count - 1) / 2) * step, at));
  },
  resin: (rng, at, a, K) => [[at.x, at.y], ...ring(rng, at, K.count - 1, K.ring)],
  husk: (rng, at, a, K) => ring(rng, at, K.count, K.ring),
};

/** {next: s until something is fired, kind: what is under way ('' in a pause), round: how many of it are out, last: the kind before, at: whom it is for, purse: what all of its rounds may take from the player} */
export const createVolleys = () => ({ next: V.first, kind: '', round: 0, last: '', at: null, purse: null });

/** Where one who goes on as they go now is most of the way to by the time it lands. */
function aheadOf({ x, y, vx = 0, vy = 0 }, flight) {
  const far = Math.hypot(vx, vy) * flight * V.lead.share, k = far > V.lead.most ? V.lead.most / far : 1, t = flight * V.lead.share * k;
  return { x: x + vx * t, y: y + vy * t };
}

function fireRound(world, v, e) {
  const { at: p } = v, { rng } = world, K = V.kinds[v.kind], { speed, least, most } = V.flight;
  const flight = clamp(dist(e.x, e.y, p.x, p.y) / speed, least, most);
  const at = aheadOf(p, flight), spots = PATTERNS[v.kind](rng, at, Math.atan2(at.y - e.y, at.x - e.x), K, v.round);
  if (!v.round) world.events.emit('volley', { x: e.x, y: e.y, kind: v.kind, tx: at.x, ty: at.y, t: flight });
  spots.forEach(([x, y], i) => {
    if (world.inArena(x, y)) lob(world, e, x, y, K.r, flight + i * K.stagger, K.damage, v.kind, { active: K.burn?.time, dps: K.burn?.dps, brood: K.brood, purse: v.purse });
  });
}

/** A burst of another kind than the last, for whoever it draws; false, and it tries again in a moment, where nobody is a mark now. */
function begin(world, v, e) {
  const mark = drawMark(world, e, 0, V.reach);
  if (!mark) {
    v.next = V.retry;
    return false;
  }
  v.kind = v.last = world.rng.pick(KINDS.filter((k) => k !== v.last));
  const { rounds, gap } = V.kinds[v.kind];
  Object.assign(v, { round: 0, at: mark.t, purse: purseOf(e.type) });
  if (mark.kind === 'player') claimPlayer(world, rounds * gap + V.flight.most);
  return true;
}

/** One step of the giant's guns: they are silent while it reels or nobody is there to be shot at, and what was left of a burst is dropped. */
export function updateVolleys(world, v, e, dt) {
  if (e.state === 'stagger' || world.player.mode === 'dropping') {
    v.kind = '';
    v.next = Math.max(v.next, V.pause.near[0] / 2);
    return;
  }
  v.next -= dt;
  if (v.next > 0) return;
  if (!v.kind && !begin(world, v, e)) return;
  fireRound(world, v, e);
  const { rounds, gap } = V.kinds[v.kind], { below } = ENEMIES[e.type].enrage;
  if (++v.round < rounds) {
    v.next = gap;
    return;
  }
  v.kind = '';
  const p = world.player, near = dist2(e.x, e.y, p.x, p.y) < V.near ** 2;
  v.next = roll(world, V.pause[near ? 'near' : 'far']) * (e.hp < e.maxHp * below ? V.rage : 1);
}
