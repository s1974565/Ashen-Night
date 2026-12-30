import type { Pair, Fleet, World, Squadron } from '../types.ts';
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
import { beforeFocus, isShelled, pastFocus } from './focus.ts';

const { wing: WING, pass: PASS, bomb: BOMB, beyond: BEYOND, bands: { planes: NEAR, beyond: FAR }, keep: KEEP } = ARMADA;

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
      bombs.push({ at, ...(seeks ? giantAt(world, spot, at, apart / 2, length / each / 2) : spot), side });
    }
  }
  for (const bomb of bombs) fleet!.rounds.push({ x: bomb.x, y: bomb.y, t: bomb.at, kind: 'bomb' });
  const top = runTop(world, { x0: worldX, y0: worldY, x1: worldX + dirX * length, y1: worldY + dirY * length, dur }, 'gunship');
  world.events.emit(name, { n: count, apart, back, x: worldX, y: worldY, dirX, dirY, length, lead, dur, top, bombs });
}

/** The middle of the thickest crowd in a band, in a few looks; without anybody there somewhere in it. */
function thickestIn(world: World, line: number, [near, far]: readonly number[]) {
  const { rng, enemies, arena: { w: width } } = world;
  let best = null, most = 0;
  for (let index = 0; index < PASS.looks && enemies.length; index++) {
    const enemy = rng.pick(enemies);
    if (enemy.dead || line - enemy.y < near || line - enemy.y > far || isShelled(world.fleet!, enemy.y, PASS.slip)) continue;
    let count = 0;
    world.grid.query(enemy.x, enemy.y, PASS.crowd, () => { count++; });
    if (count > most) { best = enemy; most = count; }
  }
  return best ?? { x: width * rng.range(0.3, 0.7), y: line - rng.range(near, far) };
}

/** Where a giant that walks in the band will be, as the plane is over it, or undefined. */
function giantIn(world: World, line: number, [near, far]: readonly number[]) {
  const { rng, bigEnemies, arena: { w: width } } = world, all = bigEnemies.filter((enemy) => !enemy.dead && ENEMIES[enemy.type].boss && line - enemy.y > near + PASS.slip && line - enemy.y < far - PASS.slip && enemy.x > 0 && enemy.x < width && !isShelled(world.fleet!, enemy.y, PASS.slip));
  return all.length && rng.chance(PASS.hunts) ? placeIn(rng.pick(all), PASS.lead + PASS.length / PASS.speed / 2) : undefined;
}

/** One flight, from the left or the right, never quite as the one before, down a lane within its band, or, where the shells fall on that, on this side of them if there is room and else beyond them. */
function sendOne(world: World, line: number, band: Readonly<Pair>) {
  const { rng, arena: { w: width } } = world, giant = giantIn(world, line, band), at = giant ?? thickestIn(world, line, band), from = rng.chance(0.5) ? 1 : -1, angle = rng.range(-1, 1) * PASS.lean, dirX = Math.cos(angle) * from, dirY = Math.sin(angle);
  const slip = PASS.slip, own = clamp(line - at.y, band[0] + slip, band[1] - slip), before = line - beforeFocus(world.fleet!, slip), middle = !isShelled(world.fleet!, line - own, slip) ? own : before >= band[0] + slip ? before : line - pastFocus(world.fleet!, slip), worldX = giant?.x ?? clamp(at.x, width * 0.35, width * 0.65);
  send(world, 'planeRun', { ...PASS, stick: giant ? PASS.stick : PASS.length }, worldX - (dirX * PASS.length) / 2, line - middle - (dirY * PASS.length) / 2, dirX, dirY);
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
    sendOne(world, line, NEAR);
  }
  if ((fleet.beyondT -= dt) <= 0) {
    fleet.beyondT = world.rng.range(...BEYOND);
    sendOne(world, line, FAR);
  }
}

/** They hold it over the player's side. */
export function landBomb(world: World, worldX: number, worldY: number, lift: number) {
  if (!isOurs(world, worldX, worldY, 0, { clear: KEEP.bombs, allies: KEEP.over })) explode(
    world, worldX, worldY, BOMB.splash, BOMB.damage,
    { ap: BOMB.ap, blast: BOMB.blast, apBlast: BOMB.apBlast, friendly: true, noSelf: true, spares: true, knock: BOMB.knock, source: 'fleetBomb', lift }
  );
}
