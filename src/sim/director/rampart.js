// The first night in the fortress of Reedwater (RAMPART): a wall without a way through, guns and a garrison on it, and more of the swarm than anybody has ever seen. What the swarm and the player
// do to the wall wears it down (wallwear.js, cutters.js); a piece without a hull falls and leaves a slope of rubble. With the first the garrison goes back to the inner wall, whose gates stand
// open; with enough of them to the shelter. The town is closed to strikes all night (ward.js).
// world.rampart: {pieces [{k, x, y, aim, wall, housing (of its large gun, and the step behind it; all obstacles), guns (sentries), harm (what wore it), down}], inner (the guns of the inner
// wall), flood (what is still to set off on the horizon: the mission's), broken (how many pieces have fallen), said (the night's events so far), brokeT (when the other towns report)}; its times are the night's (nightTime).
// It begins quietly (prelude.js).
// Events: surge, wallHolds, wallBreaks {x, y, aim, n (how many by now)}, otherPosts, yardFalls (the outer wall is given up), innerFalls {x, y} (so is the inner one, for the shelter at x, y).
import { RAMPART as R, STRUCTURES } from '../../config/index.js';
import { taken } from '../../core/heads.js';
import { NORTH, dist } from '../../core/math.js';
import { spawnAlly } from '../allies.js';
import { explode, wreckObstacle } from '../combat.js';
import { crowding } from '../crowd.js';
import { moveMechs } from '../mechcall.js';
import { loseNight } from '../outcome.js';
import { dropFeet } from '../player.js';
import { endSentry } from '../sentries.js';
import { addGroup } from '../squad/state.js';
import { wakeGreat } from '../siegeguns.js';
import { carveBreach, damageObstacle, heightAt, laySlabs } from '../terrain.js';
import { giveStation } from '../supply.js';
import { sendTide } from '../tide.js';
import { addSite } from '../sites.js';
import { setupWard } from '../ward.js';
import { takeCare, tend } from './care.js';
import { updateCutters } from './cutters.js';
import { nightTime } from './horde.js';
import { giveUpGuns, manGreat, manTurrets } from './mounts.js';
import { setupPrelude, updatePrelude } from './prelude.js';
import { siegeWall } from './wallwear.js';

const C = R.cannons, REFUGE = R.refuge;

/** The place `beside` the middle of a stretch facing `aim`, and `back` behind it. */
const spot = ({ x, y, aim }, beside, back) => [x - Math.sin(aim) * beside - Math.cos(aim) * back, y + Math.cos(aim) * beside - Math.sin(aim) * back];

export function setupRampart(world) {
  const { map } = world, at = (x, y) => map.obstacles.find((o) => dist(o.x, o.y, x, y) < 2), guns = [...manGreat(world, 0), ...manTurrets(world, 0)];
  const inner = [...manGreat(world, 1), ...manTurrets(world, 1)].map((g) => g.gun);
  world.heads = map.anchors.afield.map((p) => [...p]);
  const pieces = map.anchors.rampart.map((p) => {
    const housing = map.anchors.guns.find((g) => g.ring === 0 && g.k === p.k);
    const wall = at(...spot(p, 0, -R.crown.rail));
    wall.hp = wall.maxHp *= R.wear.hull[Math.abs(p.k) > R.hole ? 1 : 0];
    wall.scars = [0, 0, 0];
    wall.off = [0, 0, 0];
    wall.foot = R.outer.thick + R.outer.foot - R.crown.rail - R.outer.hh; // how far before it whoever comes from outside is held back
    wall.gnawed = false; // whoever stands at its foot does (wallwear.js)
    return { ...p, wall, harm: {}, down: false, housing: housing && [at(housing.x, housing.y), at(...spot(p, 0, C.back + R.barbette.hh + C.step.hh))], guns: guns.filter((g) => g.k === p.k).map((g) => g.gun) };
  });
  const { name, radius, hp } = STRUCTURES[REFUGE.kind], [x, y] = map.anchors.structures[REFUGE.kind];
  takeCare(addSite(world, { kind: REFUGE.kind, name, x, y, radius, hp }), REFUGE.care);
  const { r: town, back } = R.town, [mx, my] = [R.middle[0] * world.arena.w, R.middle[1] * world.arena.h];
  setupWard(world, { cores: [{ x: mx, y: my - back, r: town, why: 'homes', lasts: true, wary: true }, { x, y, r: REFUGE.closed, why: 'homes', lasts: true, wary: true }], inside: () => false });
  world.rampart = {
    pieces, inner, flood: [...world.mission.flood], broken: 0, said: new Set(), brokeT: Infinity,
  };
  setupPrelude(world, spot(pieces.find((p) => p.k === 0), 0, R.crash.near / 2));
}

/** The garrison takes its places on the wall. */
export function manRampart(world) {
  const posts = world.rampart.pieces.filter((p) => R.crew.pieces.includes(p.k)).flatMap((p) => {
    const group = addGroup(world, p.x, p.y);
    return R.crew.posts.map(([type, beside, back]) => ({ type, p, group, beside, back }));
  });
  for (const { type, p, group, beside, back } of taken(posts, world.swarm, (q) => q.type, (q) => ({ ...q, back: q.back + R.crew.ranks.deep }))) {
    spawnAlly(world, type, ...spot(p, beside, back), { mode: 'hold', group, face: p.aim, crew: true });
  }
}

/** The garrison goes back to `posts` [{x, y, aim}], whoever falls or waits for a mech comes in at `rally`. */
function withdraw(world, posts, rally) {
  const groups = posts.map((at) => addGroup(world, at.x, at.y)), { abreast, apart, deep } = R.crew.ranks;
  world.allies.filter((a) => !a.dead && a.crew).forEach((a, i) => {
    const k = i % posts.length, n = Math.floor(i / posts.length), [postX, postY] = spot(posts[k], (n % abreast - (abreast - 1) / 2) * apart, deep * (1 + Math.floor(n / abreast)));
    Object.assign(a.ai, { group: groups[k], postX, postY });
  });
  world.rally = rally;
  moveMechs(world, rally);
}

const giveUpWall = (world) => withdraw(world, world.map.anchors.bulwark.filter((p) => !p.gate && Math.abs(p.k) <= 3), spot(world.map.anchors.bulwark.find((p) => p.k === 0), 0, R.crash.back));

/** Too many holes: what still stands of the outer wall is no use to anybody now. */
function giveUpYard(world, r) {
  giveUpGuns(r.pieces.flatMap((p) => p.guns));
  speak(world, r, 'yardFalls', true);
}

/** The inner wall goes as well: the last stand is before the shelter. */
function giveUpInner(world, r) {
  const [{ x, y }] = world.structures, { beside, back, turn } = REFUGE.posts, posts = [-1, 0, 1].map((side) => ({ x: x + side * beside, y: y - REFUGE.stand + Math.abs(side) * back, aim: NORTH + side * turn }));
  giveUpGuns(r.inner);
  giveStation(world, REFUGE.station, x, y - REFUGE.stand);
  withdraw(world, posts, [x, y - REFUGE.stand / 2 - 40]);
  speak(world, r, 'innerFalls', true, { x, y });
}

/** A piece goes down with its guns, outward onto whoever stands there, and throws back who stands behind it; what it held back comes after it. */
function fall(world, r, { k, x, y, aim, wall, housing, guns }) {
  const { near, shove, r: radius, damage, others, out } = R.crash, { player: p, map, arena } = world, stood = heightAt(map, p.x, p.y);
  for (const o of housing ?? []) if (damageObstacle(map, o, o.hp, { source: 'raw', by: 'swarm', dir: aim })) wreckObstacle(world, o, 'swarm');
  for (const s of guns) endSentry(s, 'felled');
  const middle = [R.middle[0] * arena.w, R.middle[1] * arena.h], box = carveBreach(map.height, ...middle, k, k);
  (map.breaches ??= []).push(laySlabs(map.height, ...middle, k, wall.style === 'gatehouse'));
  (map.regraded ??= []).push(box);
  map.crown.outer[k + R.outer.reach] = false;
  map.crown.free.outer = true;
  dropFeet(p, stood - heightAt(map, p.x, p.y));
  if (dist(p.x, p.y, x, y) < near) {
    p.vx -= Math.cos(aim) * shove;
    p.vy -= Math.sin(aim) * shove;
  }
  explode(world, x + Math.cos(aim) * out, y + Math.sin(aim) * out, radius, damage, { ap: 1, knock: 0, source: 'rampart', friendly: false, owner: 'env' });
  r.broken++;
  world.events.emit('wallBreaks', { x, y, aim, n: r.broken });
  if (world.after) return; // nobody has to fall back any more
  if (r.broken === REFUGE.yields.yard) giveUpYard(world, r);
  if (r.broken === REFUGE.yields.inner) giveUpInner(world, r);
  if (r.broken > 1) return;
  r.brokeT = nightTime(world) + others;
  giveUpWall(world);
}

/** Once in the night, when it is time for it. */
function speak(world, r, type, due, at = {}) {
  if (!due || r.said.has(type)) return;
  r.said.add(type);
  world.events.emit(type, at);
}

/** The mass is on the horizon: one call after the other, the sirens between them, and then the great guns fire into it. Events: massSeen, peopleFlee, surge, manGuns {x, y}. */
function soundAlarm(world, r, t) {
  const { calls } = R, out = { x: R.middle[0] * world.arena.w, y: R.middle[1] * world.arena.h - R.heads.r };
  speak(world, r, 'massSeen', t >= calls.seen, out);
  speak(world, r, 'peopleFlee', t >= calls.flee);
  speak(world, r, 'surge', t >= calls.surge);
  speak(world, r, 'manGuns', t >= calls.guns, out);
  if (t >= calls.fire) wakeGreat(world, out);
}

/** The wall is there as long as the field is: half of the swarm still comes after the first light, and a strike of the player's can bring a piece down even once the night is won. */
export function keepWall(world, dt) {
  const r = world.rampart;
  siegeWall(world, r, dt);
  for (const p of r.pieces) {
    if (p.down || !p.wall.dead) continue;
    p.down = true;
    fall(world, r, p);
  }
}

/** The night is lost with the shelter, after the first light as well. */
export function keepRefuge(world, dt) {
  const [refuge] = world.structures;
  if (refuge.hp <= 0) {
    loseNight(world, 'refuge');
    return;
  }
  tend(world, refuge, dt);
  const { player: p } = world, dx = p.x - refuge.x, dy = p.y - refuge.y, d = Math.hypot(dx, dy) || 1, near = refuge.radius * 0.8 + p.radius;
  if (d >= near || p.z > REFUGE.height) return; // one stands before it, not in it
  p.x = refuge.x + (dx / d) * near;
  p.y = refuge.y + (dy / d) * near;
}

export function updateRampart(world, dt) {
  const r = world.rampart;
  updatePrelude(world, dt);
  const t = nightTime(world);
  updateCutters(world, dt);
  while (r.flood[0]?.t <= t) {
    const send = r.flood.shift();
    sendTide(world, { ...send, n: send.n * crowding(world, send.mix) });
  }
  soundAlarm(world, r, t);
  speak(world, r, 'wallHolds', t >= R.calls.holds);
  speak(world, r, 'otherPosts', t >= r.brokeT);
}
