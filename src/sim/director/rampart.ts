import type { Pair, World } from '../types.ts';
import type { Aim } from '../terrain.ts';
import type { Piece, Rampart } from './types.ts';
// On the first night a breach only costs the guns on that piece. The surviving garrison holds its posts.
// Multiple breaches expose the great guns and bring supplies to the shelter. The town remains closed to strikes.
import { RAMPART, STRUCTURES } from '../../config/index.ts';
import { taken } from '../../core/battle/heads.ts';
import { dist } from '../../core/math.ts';
import { spawnAlly } from '../allies.ts';
import { explode, wreckObstacle } from '../combat.ts';
import { planWave } from '../kinds.ts';
import { loseNight } from '../outcome.ts';
import { dropFeet } from '../player.ts';
import { endSentry } from '../sentries.ts';
import { addGroup } from '../squad/state.ts';
import { wakeGreat } from '../siegeguns.ts';
import { carveBreach, damageObstacle, heightAt, laySlabs } from '../terrain.ts';
import { giveStation } from '../supply.ts';
import { sendTide } from '../tide.ts';
import { addSite } from '../sites.ts';
import { setupWard } from '../ward.ts';
import { takeCare, tend } from './care.ts';
import { updateCutters } from './cutters.ts';
import { nightTime } from './horde.ts';
import { exposeGuns, manGreat, manTurrets } from './mounts.ts';
import { setupPrelude, updatePrelude } from './prelude.ts';
import { siegeWall } from './wallwear.ts';

const CANNONS = RAMPART.cannons, REFUGE = RAMPART.refuge;

/** The place `beside` the middle of a stretch facing `aim`, and `back` behind it. */
const spot = ({ x: positionX, y: positionY, aim }: Aim, beside: number, back: number): Pair => [
  positionX - Math.sin(aim) * beside - Math.cos(aim) * back,
  positionY + Math.cos(aim) * beside - Math.sin(aim) * back
];

export function setupRampart(world: World) {
  const { map } = world, at = (positionX: number, positionY: number) => map.obstacles.find((obstacle) => dist(obstacle.x, obstacle.y, positionX, positionY) < 2)!, guns = [...manGreat(world, 0), ...manTurrets(world, 0)];
  const inner = [...manGreat(world, 1), ...manTurrets(world, 1)].map((group) => group.gun);
  world.heads = map.anchors.afield!.map((coordinates) => [...coordinates]);
  const pieces = map.anchors.rampart!.map((wallPiece) => {
    const housing = map.anchors.guns!.find((mount) => mount.ring === 0 && mount.k === wallPiece.k);
    const wall = at(...spot(wallPiece, 0, -RAMPART.crown.rail));
    wall.hp = wall.maxHp *= RAMPART.wear.hull[Math.abs(wallPiece.k) > RAMPART.hole ? 1 : 0];
    wall.scars = [0, 0, 0];
    wall.off = [0, 0, 0];
    wall.foot = RAMPART.outer.thick + RAMPART.outer.foot - RAMPART.crown.rail - RAMPART.outer.hh; // how far before it whoever comes from outside is held back
    wall.gnawed = false; // whoever stands at its foot does (wallwear.ts)
    return {
      ...wallPiece, wall, harm: {}, down: false,
      housing: housing && [at(housing.x, housing.y), at(...spot(wallPiece, 0, CANNONS.back + RAMPART.barbette.hh + CANNONS.step.hh))],
      guns: guns.filter((group) => group.k === wallPiece.k).map((group) => group.gun)
    };
  });
  const { name, radius, hp } = STRUCTURES[REFUGE.kind], [positionX, positionY] = map.anchors.structures![REFUGE.kind];
  takeCare(addSite(world, { kind: REFUGE.kind, name, x: positionX, y: positionY, radius, hp }), REFUGE.care);
  const { r: town, back } = RAMPART.town, [mx, my] = [RAMPART.middle[0] * world.arena.w, RAMPART.middle[1] * world.arena.h];
  setupWard(world, {
    cores: [{ x: mx, y: my - back, r: town, why: 'homes', lasts: true, wary: true }, { x: positionX, y: positionY, r: REFUGE.closed, why: 'homes', lasts: true, wary: true }],
    inside: () => false
  });
  world.rampart = {
    pieces, inner, flood: [...world.mission.flood!], broken: 0, said: new Set(), brokeT: Infinity,
  };
  setupPrelude(world, spot(pieces.find((point) => point.k === 0)!, 0, RAMPART.crash.near / 2));
}

/** The garrison takes its places on the wall. */
export function manRampart(world: World) {
  const posts = world.rampart!.pieces.filter((piece) => RAMPART.crew.pieces.includes(piece.k)).flatMap((piece) => {
    const group = addGroup(world, piece.x, piece.y);
    return RAMPART.crew.posts.map(([type, beside, back]) => ({ type, p: piece, group, beside, back }));
  });
  for (const { type, p: piece, group, beside, back } of taken(
    posts, world.swarm, (candidate) => candidate.type,
    (candidate) => ({ ...candidate, back: candidate.back + RAMPART.crew.depth })
  )) {
    spawnAlly(world, type, ...spot(piece, beside, back), { mode: 'hold', group, face: piece.aim, crew: true });
  }
}

/** A piece goes down with its guns, outward onto whoever stands there, and throws back who stands behind it; what it held back comes after it. */
function fall(world: World, rampart: Rampart, { k: slot, x: positionX, y: positionY, aim, wall, housing, guns }: Piece) {
  const { near, shove, r: radius, damage, others, out } = RAMPART.crash, { player: player, map, arena } = world, stood = heightAt(map, player.x, player.y);
  for (const obstacle of housing ?? []) if (damageObstacle(map, obstacle, obstacle.hp, { source: 'raw', by: 'swarm', dir: aim })) wreckObstacle(world, obstacle, 'swarm');
  for (const sentry of guns) endSentry(sentry, 'felled');
  const middle: Pair = [RAMPART.middle[0] * arena.w, RAMPART.middle[1] * arena.h], box = carveBreach(map.height, ...middle, slot, slot);
  (map.breaches ??= []).push(laySlabs(map.height, ...middle, slot, wall.style === 'gatehouse'));
  (map.regraded ??= []).push(box);
  map.crown!.outer[slot + RAMPART.outer.reach] = false;
  map.crown!.free.outer = true;
  dropFeet(player, stood - heightAt(map, player.x, player.y));
  if (dist(player.x, player.y, positionX, positionY) < near) {
    player.vx -= Math.cos(aim) * shove;
    player.vy -= Math.sin(aim) * shove;
  }
  explode(world, positionX + Math.cos(aim) * out, positionY + Math.sin(aim) * out, radius, damage, { ap: 1, knock: 0, source: 'rampart', friendly: false, owner: 'env' });
  rampart.broken++;
  world.events.emit('wallBreaks', { x: positionX, y: positionY, aim, n: rampart.broken });
  if (world.after) return;
  if (rampart.broken === 1) rampart.brokeT = nightTime(world) + others;
  if (rampart.broken === REFUGE.exposed.outer) {
    exposeGuns(rampart.pieces.flatMap((piece) => piece.guns));
    speak(world, rampart, 'yardFalls', true);
  }
  if (rampart.broken === REFUGE.exposed.inner) {
    const [{ x, y }] = world.structures;
    exposeGuns(rampart.inner);
    giveStation(world, REFUGE.station, x, y - REFUGE.stand);
    speak(world, rampart, 'innerFalls', true, { x, y });
  }
}

/** Once in the night, when it is time for it. */
function speak(
  world: World, rampart: Rampart,
  type: 'massSeen' | 'peopleFlee' | 'surge' | 'manGuns' | 'wallHolds' | 'otherPosts' | 'yardFalls' | 'innerFalls',
  due: boolean, at: Partial<Aim> = {}
) {
  if (!due || rampart.said.has(type)) return;
  rampart.said.add(type);
  world.events.emit(type, at);
}

/** The mass is on the horizon: one call after the other, the sirens between them, and then the great guns fire into it. Events: massSeen, peopleFlee, surge, manGuns {x, y}. */
function soundAlarm(world: World, rampart: Rampart, time: number) {
  const { calls } = RAMPART, out = { x: RAMPART.middle[0] * world.arena.w, y: RAMPART.middle[1] * world.arena.h - RAMPART.heads.r };
  speak(world, rampart, 'massSeen', time >= calls.seen, out);
  speak(world, rampart, 'peopleFlee', time >= calls.flee);
  speak(world, rampart, 'surge', time >= calls.surge);
  speak(world, rampart, 'manGuns', time >= calls.guns, out);
  if (time >= calls.fire) wakeGreat(world, out);
}

/** The wall is there as long as the field is: half of the swarm still comes after the first light, and a strike of the player's can bring a piece down even once the night is won. */
export function keepWall(world: World, deltaTime: number) {
  const rampart = world.rampart!;
  siegeWall(world, rampart, deltaTime);
  for (const piece of rampart.pieces) {
    if (piece.down || !piece.wall.dead) continue;
    piece.down = true;
    fall(world, rampart, piece);
  }
}

/** The night is lost with the shelter, after the first light as well. */
export function keepRefuge(world: World, deltaTime: number) {
  const [refuge] = world.structures;
  if (refuge.hp <= 0) {
    loseNight(world, 'refuge');
    return;
  }
  tend(world, refuge, deltaTime);
  const { player: player } = world, dx = player.x - refuge.x, dy = player.y - refuge.y, distance = Math.hypot(dx, dy) || 1, near = refuge.radius * 0.8 + player.radius;
  if (distance >= near || player.z > REFUGE.height) return; // one stands before it, not in it
  player.x = refuge.x + (dx / distance) * near;
  player.y = refuge.y + (dy / distance) * near;
}

export function updateRampart(world: World, deltaTime: number) {
  const rampart = world.rampart!;
  updatePrelude(world, deltaTime);
  const time = nightTime(world);
  updateCutters(world, deltaTime);
  while (rampart.flood[0]?.t <= time) {
    const { budget, formation, over, from, to, r } = rampart.flood.shift()!;
    sendTide(world, { ...planWave(world, budget, formation), over, from, to, r });
  }
  soundAlarm(world, rampart, time);
  speak(world, rampart, 'wallHolds', time >= RAMPART.calls.holds);
  speak(world, rampart, 'otherPosts', time >= rampart.brokeT);
}
