import type { Enemy, World, Volley, VolleyKind } from '../types.ts';
import type { Point } from '../../core/math.ts';
import type { Rng } from '../../core/rng.ts';
// The swarm's strikes: what the giant lobs at the player or whoever else is in reach (marks.ts), from wherever it is, while it walks and fights on (GIANT.volley). They come in
// bursts with a pause between two, every shot is shown on the ground from the moment it is fired, and every pattern leaves ways out.
import { ENEMIES, GIANT } from '../../config/index.ts';
import { TAU, clamp, dist, dist2 } from '../../core/math.ts';
import { purseOf } from '../hazards.ts';
import { lob } from './attacks.ts';
import { roll } from './body.ts';
import { claimPlayer, drawMark } from './marks.ts';

const VOLLEY = GIANT.volley, KINDS = Object.keys(VOLLEY.kinds);
const TRIES = 240; // for a rain's spots before it goes with fewer

const around = (angle: number, radius: number, { x: worldX, y: worldY }: Point) => [worldX + Math.cos(angle) * radius, worldY + Math.sin(angle) * radius];

/** Spread evenly around the player, the ring turned at random. */
function ring(rng: Rng, at: Point, count: number, [near, far]: readonly number[]) {
  const angle = rng.next() * TAU;
  return Array.from({ length: count }, (_, index) => around(angle + (index / count) * TAU, rng.range(near, far), at));
}

/** Where a round of each kind comes down, in the order in which it lands. at: where it is aimed; a: the giant's heading to it. */
const PATTERNS: Record<string, (rng: Rng, at: Point, angle: number, kind: VolleyKind, round: number) => number[][]> = {
  spore(rng: Rng, at: Point, angle: number, { count, scatter, apart }: VolleyKind) {
    const spots = [[at.x, at.y]];
    for (let index = 0; index < TRIES && spots.length < count; index++) {
      const [worldX, worldY] = around(rng.next() * TAU, Math.sqrt(rng.next()) * scatter!, at);
      if (spots.every(([sx, sy]) => dist2(worldX, worldY, sx, sy) >= apart! * apart!)) spots.push([worldX, worldY]);
    }
    return spots;
  },
  trail(rng: Rng, at: Point, angle: number, { count, step, turn }: VolleyKind, round: number) {
    const bearing = angle + (round ? (round % 2 ? 1 : -1) * turn! : 0);
    return Array.from({ length: count }, (_, index) => around(bearing, (index - (count - 1) / 2) * step!, at));
  },
  resin: (rng: Rng, at: Point, angle: number, volleyType: VolleyKind) => [[at.x, at.y], ...ring(rng, at, volleyType.count - 1, volleyType.ring!)],
  husk: (rng: Rng, at: Point, angle: number, volleyType: VolleyKind) => ring(rng, at, volleyType.count, volleyType.ring!),
};

/** {next: s until something is fired, kind: what is under way ('' in a pause), round: how many of it are out, last: the kind before, at: whom it is for, purse: what all of its rounds may take from the player} */
export const createVolleys = (): Volley => ({ next: VOLLEY.first, kind: '', round: 0, last: '', at: null, purse: null });

/** Where one who goes on as they go now is most of the way to by the time it lands. */
function aheadOf({ x: worldX, y: worldY, vx = 0, vy = 0 }: Point & { vx?: number; vy?: number }, flight: number) {
  const far = Math.hypot(vx, vy) * flight * VOLLEY.lead.share, factor = far > VOLLEY.lead.most ? VOLLEY.lead.most / far : 1, time = flight * VOLLEY.lead.share * factor;
  return { x: worldX + vx * time, y: worldY + vy * time };
}

function fireRound(world: World, volley: Volley, enemy: Enemy) {
  const { at: target } = volley, { rng } = world, volleyType = (VOLLEY.kinds as Record<string, VolleyKind>)[volley.kind], { speed, least, most } = VOLLEY.flight;
  const flight = clamp(dist(enemy.x, enemy.y, target!.x, target!.y) / speed, least, most);
  const at = aheadOf(target!, flight), spots = PATTERNS[volley.kind](rng, at, Math.atan2(at.y - enemy.y, at.x - enemy.x), volleyType, volley.round);
  if (!volley.round) world.events.emit('volley', { x: enemy.x, y: enemy.y, kind: volley.kind, tx: at.x, ty: at.y, t: flight });
  spots.forEach(([worldX, worldY], index) => {
    if (world.inArena(worldX, worldY)) lob(
      world, enemy, worldX, worldY, volleyType.r, flight + index * volleyType.stagger, volleyType.damage,
      volley.kind,
      { active: volleyType.burn?.time, dps: volleyType.burn?.dps, brood: volleyType.brood, purse: volley.purse! }
    );
  });
}

/** A burst of another kind than the last, for whoever it draws; false, and it tries again in a moment, where nobody is a mark now. */
function begin(world: World, volley: Volley, enemy: Enemy) {
  const mark = drawMark(world, enemy, 0, VOLLEY.reach);
  if (!mark) {
    volley.next = VOLLEY.retry;
    return false;
  }
  volley.kind = volley.last = world.rng.pick(KINDS.filter((key) => key !== volley.last));
  const { rounds, gap } = (VOLLEY.kinds as Record<string, VolleyKind>)[volley.kind];
  Object.assign(volley, { round: 0, at: mark.t, purse: purseOf(enemy.type) });
  if (mark.kind === 'player') claimPlayer(world, rounds * gap + VOLLEY.flight.most);
  return true;
}

/** One step of the giant's guns: they are silent while it reels or nobody is there to be shot at, and what was left of a burst is dropped. */
export function updateVolleys(world: World, volley: Volley, enemy: Enemy, dt: number) {
  if (enemy.state === 'stagger' || world.player.mode === 'dropping') {
    volley.kind = '';
    volley.next = Math.max(volley.next, VOLLEY.pause.near[0] / 2);
    return;
  }
  volley.next -= dt;
  if (volley.next > 0) return;
  if (!volley.kind && !begin(world, volley, enemy)) return;
  fireRound(world, volley, enemy);
  const { rounds, gap } = (VOLLEY.kinds as Record<string, VolleyKind>)[volley.kind], { below } = ENEMIES[enemy.type].enrage!;
  if (++volley.round < rounds) {
    volley.next = gap;
    return;
  }
  volley.kind = '';
  const player = world.player, near = dist2(enemy.x, enemy.y, player.x, player.y) < VOLLEY.near ** 2;
  volley.next = roll(world, VOLLEY.pause[near ? 'near' : 'far']) * (enemy.hp < enemy.maxHp * below ? VOLLEY.rage : 1);
}
