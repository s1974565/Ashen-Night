import type { Enemy, Fleet, World, Squadron } from '../types.ts';
import type { Point } from '../../core/math.ts';
// The planes of the ark. First all of them at once, in a wide V over the player and on, and a second time right behind that: a carpet right across the front from close before the player on, from its middle outward (event wingRun), after which one half breaks away to
// the left and one to the right. From then on flights of three, each on a long straight lane of its own across the front, from the left or the right (event planeRun); now and then one of them far off, beyond where the shells of the ships come down. How they fly is
// core/flight/fleetplanes.ts. Both events: {x, y: where the first bomb of the middle one lands, dirX, dirY, length, lead (s until then), dur (s until the last one), top: absolute height they fly
// at, bombs [{at (s from the event), x, y, side: units beside the middle at which its plane flies}]}, wingRun also {n, apart, back: units each is behind the one before it, counted from the middle}. launch {n}: the wing leaves the hangars.
import { ARMADA, ENEMIES } from '../../config/index.ts';
import { clamp } from '../../core/math.ts';
import { explode } from '../combat.ts';
import { runTop } from '../planes.ts';
import { isOurs, placeIn } from './bands.ts';
import { heaviest, isShelled, weightOf } from './focus.ts';

const { wing: WING, pass: PASS, bomb: BOMB, beyond: BEYOND, bands: { planes: NEAR, beyond: FAR }, keep: KEEP } = ARMADA;
const SAFE = { clear: KEEP.bombs, allies: KEEP.over };

/** The spot where a bomb falls in `t` s, or the giant that walks so near it by then, across and along. */
function giantAt({ bigEnemies }: World, spot: Point, time: number, across: number, along: number) {
  for (const enemy of bigEnemies) {
    if (enemy.dead || !ENEMIES[enemy.type].boss) continue;
    const at = placeIn(enemy, time);
    if (Math.abs(at.x - spot.x) < across && Math.abs(at.y - spot.y) < along) return at;
  }
  return spot;
}

/** Send `n` planes down a lane beside one another; each drops `each` bombs along it, scattered, or along the `stick` in its middle. */
function send(
  world: World, name: 'planeRun' | 'wingRun',
  { n: count = 1, apart = 0, back = 0, each, scatter, length, speed, lead, stick = length, seeks = false }: Squadron,
  worldX: number, worldY: number, dirX: number, dirY: number
) {
  const { rng, fleet } = world, dur = length / speed, bombs = [];
  for (let index = 0; index < count; index++) {
    const side = (index - (count - 1) / 2) * apart, late = (Math.abs(index - (count - 1) / 2) * back) / speed;
    for (let stepIndex = 0; stepIndex < each; stepIndex++) {
      const progress = 0.5 + ((stepIndex + 0.5 + rng.range(-0.5, 0.5) * scatter[0]) / each - 0.5) * (stick / length), off = side + rng.range(-1, 1) * scatter[1], far = progress * length;
      const at = lead + late + progress * dur, spot = { x: worldX + dirX * far - dirY * off, y: worldY + dirY * far + dirX * off };
      const target = seeks ? giantAt(world, spot, at, apart / 2, length / each / 2) : spot;
      if (!isOurs(world, target.x, target.y, at, SAFE)) bombs.push({ at, ...target, side });
    }
  }
  for (const bomb of bombs) fleet!.rounds.push({ x: bomb.x, y: bomb.y, t: bomb.at, kind: 'bomb' });
  const top = runTop(world, { x0: worldX, y0: worldY, x1: worldX + dirX * length, y1: worldY + dirY * length, dur }, 'gunship');
  world.events.emit(name, { n: count, apart, back, x: worldX, y: worldY, dirX, dirY, length, lead, dur, top, bombs });
}

/** The close flights also cover enemies that have reached the sides of the town. */
function targetIn(world: World, north: number, south: number) {
  const { arena, fleet } = world;
  const ahead = PASS.lead + PASS.length / PASS.speed / 2;
  const available = (at: Point) => at.x >= 0 && at.x <= arena.w && at.y >= north && at.y <= south
    && !isShelled(fleet!, at) && !isOurs(world, at.x, at.y, ahead, SAFE);
  const field = heaviest(world, { x: 0, y: north }, PASS.crowd * 2, PASS.crowd * 2, enemy => available(enemy) ? weightOf(enemy) : 0);
  if (!field.most) return;
  let giant: Enemy | undefined;
  for (const enemy of world.bigEnemies) {
    if (enemy.dead || !ENEMIES[enemy.type].boss || Math.abs(enemy.x - field.x) > PASS.crowd || Math.abs(enemy.y - field.y) > PASS.crowd) continue;
    if (available(enemy) && (!giant || weightOf(enemy) > weightOf(giant))) giant = enemy;
  }
  if (giant) {
    const at = placeIn(giant, ahead);
    if (available(at)) return { ...at, stick: PASS.stick };
  }
  if (available(field)) return { x: field.x, y: field.y, stick: PASS.length };
}

function sendOne(world: World, north: number, south: number, beyond = false) {
  const { rng } = world;
  const at = targetIn(world, north, south) ?? (beyond ? { x: world.arena.w * rng.range(0.35, 0.65), y: rng.range(north, south), stick: PASS.length } : null);
  if (!at) return;
  const from = rng.chance(0.5) ? 1 : -1, angle = rng.range(-1, 1) * PASS.lean, dirX = Math.cos(angle) * from, dirY = Math.sin(angle);
  send(world, 'planeRun', { ...PASS, stick: at.stick }, at.x - dirX * PASS.length / 2, at.y - dirY * PASS.length / 2, dirX, dirY);
}

/** before: s since the ark came, a step ago. */
export function sendPlanes(world: World, fleet: Fleet, before: number, dt: number) {
  const { t: time, line } = fleet, comes = (at: number) => before < at && time >= at;
  if (comes(WING.leaves)) world.events.emit('launch', { n: WING.n });
  for (const { first, from } of WING.passes) if (comes(first - WING.lead)) send(
    world, 'wingRun', { ...WING, seeks: true },
    world.arena.w / 2 + clamp(world.player.x - world.arena.w / 2, -WING.stray, WING.stray),
    world.player.y - from, 0, -1
  );
  if (time < WING.passes.at(-1)!.first) return;
  if ((fleet.passT -= dt) <= 0) {
    fleet.passT = world.rng.range(...PASS.every);
    sendOne(world, line - NEAR, world.map.plateau?.y ?? line);
  }
  if ((fleet.beyondT -= dt) <= 0) {
    fleet.beyondT = world.rng.range(...BEYOND);
    sendOne(world, line - FAR[1], line - FAR[0], true);
  }
}

/** They hold it over the player's side. */
export function landBomb(world: World, worldX: number, worldY: number, lift: number) {
  if (!isOurs(world, worldX, worldY, 0, SAFE)) explode(
    world, worldX, worldY, BOMB.splash, BOMB.damage,
    { ap: BOMB.ap, blast: BOMB.blast, apBlast: BOMB.apBlast, friendly: true, noSelf: true, spares: true, knock: BOMB.knock, source: 'fleetBomb', lift }
  );
}
