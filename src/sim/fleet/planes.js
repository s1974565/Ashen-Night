// The planes of the ark. First all of them at once, in a wide V over the player and on, and a second time right behind that: a carpet right across the front from close before the player on, from its middle outward (event wingRun), after which one half breaks away to
// the left and one to the right. From then on flights of three, each on a long straight lane of its own across the front, from the left or the right (event planeRun); now and then one of them far off, beyond where the shells of the ships come down. How they fly is
// core/fleetplanes.js. Both events: {x, y: where the first bomb of the middle one lands, dirX, dirY, length, lead (s until then), dur (s until the last one), top: absolute height they fly
// at, bombs [{at (s from the event), x, y, side: units beside the middle at which its plane flies}]}, wingRun also {n, apart, back: units each is behind the one before it, counted from the middle}. launch {n}: the wing leaves the hangars.
import { ARMADA, ENEMIES } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { explode } from '../combat.js';
import { runTop } from '../planes.js';
import { isOurs, placeIn } from './bands.js';
import { beforeFocus, isShelled, pastFocus } from './focus.js';

const { wing: WING, pass: PASS, bomb: BOMB, beyond: BEYOND, bands: { planes: NEAR, beyond: FAR }, keep: KEEP } = ARMADA;

/** The spot where a bomb falls in `t` s, or the giant that walks so near it by then, across and along. */
function giantAt({ bigEnemies }, spot, t, across, along) {
  for (const e of bigEnemies) {
    if (e.dead || !ENEMIES[e.type].boss) continue;
    const at = placeIn(e, t);
    if (Math.abs(at.x - spot.x) < across && Math.abs(at.y - spot.y) < along) return at;
  }
  return spot;
}

/** Send `n` planes down a lane beside one another; each drops `each` bombs along it, scattered, or along the `stick` in its middle. */
function send(world, name, { n = 1, apart = 0, back = 0, each, scatter, length, speed, lead, stick = length, seeks = false }, x, y, dirX, dirY) {
  const { rng, fleet } = world, dur = length / speed, bombs = [];
  for (let i = 0; i < n; i++) {
    const side = (i - (n - 1) / 2) * apart, late = (Math.abs(i - (n - 1) / 2) * back) / speed;
    for (let k = 0; k < each; k++) {
      const u = 0.5 + ((k + 0.5 + rng.range(-0.5, 0.5) * scatter[0]) / each - 0.5) * (stick / length), off = side + rng.range(-1, 1) * scatter[1], far = u * length;
      const at = lead + late + u * dur, spot = { x: x + dirX * far - dirY * off, y: y + dirY * far + dirX * off };
      bombs.push({ at, ...(seeks ? giantAt(world, spot, at, apart / 2, length / each / 2) : spot), side });
    }
  }
  for (const b of bombs) fleet.rounds.push({ x: b.x, y: b.y, t: b.at, kind: 'bomb' });
  const top = runTop(world, { x0: x, y0: y, x1: x + dirX * length, y1: y + dirY * length, dur }, 'gunship');
  world.events.emit(name, { n, apart, back, x, y, dirX, dirY, length, lead, dur, top, bombs });
}

/** The middle of the thickest crowd in a band, in a few looks; without anybody there somewhere in it. */
function thickestIn(world, line, [near, far]) {
  const { rng, enemies, arena: { w } } = world;
  let best = null, most = 0;
  for (let i = 0; i < PASS.looks && enemies.length; i++) {
    const e = rng.pick(enemies);
    if (e.dead || line - e.y < near || line - e.y > far || isShelled(world.fleet, e.y, PASS.slip)) continue;
    let n = 0;
    world.grid.query(e.x, e.y, PASS.crowd, () => { n++; });
    if (n > most) { best = e; most = n; }
  }
  return best ?? { x: w * rng.range(0.3, 0.7), y: line - rng.range(near, far) };
}

/** Where a giant that walks in the band will be, as the plane is over it, or undefined. */
function giantIn(world, line, [near, far]) {
  const { rng, bigEnemies, arena: { w } } = world, all = bigEnemies.filter((e) => !e.dead && ENEMIES[e.type].boss && line - e.y > near + PASS.slip && line - e.y < far - PASS.slip && e.x > 0 && e.x < w && !isShelled(world.fleet, e.y, PASS.slip));
  return all.length && rng.chance(PASS.hunts) ? placeIn(rng.pick(all), PASS.lead + PASS.length / PASS.speed / 2) : undefined;
}

/** One flight, from the left or the right, never quite as the one before, down a lane within its band, or, where the shells fall on that, on this side of them if there is room and else beyond them. */
function sendOne(world, line, band) {
  const { rng, arena: { w } } = world, giant = giantIn(world, line, band), at = giant ?? thickestIn(world, line, band), from = rng.chance(0.5) ? 1 : -1, a = rng.range(-1, 1) * PASS.lean, dirX = Math.cos(a) * from, dirY = Math.sin(a);
  const slip = PASS.slip, own = clamp(line - at.y, band[0] + slip, band[1] - slip), before = line - beforeFocus(world.fleet, slip), middle = !isShelled(world.fleet, line - own, slip) ? own : before >= band[0] + slip ? before : line - pastFocus(world.fleet, slip), x = giant?.x ?? clamp(at.x, w * 0.35, w * 0.65);
  send(world, 'planeRun', { ...PASS, stick: giant ? PASS.stick : PASS.length }, x - (dirX * PASS.length) / 2, line - middle - (dirY * PASS.length) / 2, dirX, dirY);
}

/** before: s since the ark came, a step ago. */
export function sendPlanes(world, fleet, before, dt) {
  const { t, line } = fleet, comes = (at) => before < at && t >= at;
  if (comes(WING.leaves)) world.events.emit('launch', { n: WING.n });
  for (const { first, from } of WING.passes) if (comes(first - WING.lead)) send(world, 'wingRun', { ...WING, seeks: true }, world.arena.w / 2 + clamp(world.player.x - world.arena.w / 2, -WING.stray, WING.stray), world.player.y - from, 0, -1);
  if (t < WING.passes.at(-1).first) return;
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
export function landBomb(world, x, y, lift) {
  if (!isOurs(world, x, y, 0, { clear: KEEP.bombs, allies: KEEP.over })) explode(world, x, y, BOMB.splash, BOMB.damage, { ap: BOMB.ap, blast: BOMB.blast, apBlast: BOMB.apBlast, friendly: true, noSelf: true, spares: true, knock: BOMB.knock, source: 'fleetBomb', lift });
}
