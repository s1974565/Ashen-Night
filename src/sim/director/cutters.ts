import type { Enemy, World } from '../types.ts';
import type { Cutter, Cutters, Piece } from './types.ts';
// The colossi of the first night in Reedwater (RAMPART.cutters), like any other but for what they have come for: the wall. The `first` set off together; a while after one has fallen and fewer than `atOnce` are left
// another sets off on the horizon, until there have been enough of them or the night is nearly over. They walk in from the horizon with the crowd, plant
// themselves out of most people's reach before the piece they have picked and burn into it with a beam nobody has seen before, shot after shot. While that piece stands they walk after nothing
// else, and nobody can go out to draw them away; between two shots their other weapons are for whoever is in reach (enemies/marks.ts); once it is down they come in like any other, through the
// nearest hole (wallwear.ts). Whoever brings them down on the way has spared the wall that much.
// world.cutters, null before they set off: {list [{e, piece (of world.rampart), seen, marked (the radio has asked for a strike on it, the first of them), called (one has been called since), shots, fires, down}], next [night time at which one sets off for one that has fallen], glowAt (when somebody sees where they can be hurt)}. e.burns: what it has
// come to burn down (enemies/heavies.ts), null once that is down.
// Events: giantSeen {x, y} (the first), giantAims {x, y, t (s until it fires)}, wallCracks {x, y} (the first shot lies on the wall), giantMarked {x, y} (the radio asks for a strike on the first within reach), shellsBounce {x, y} (the first
// round that a hull throws back), weakSpotSeen {x, y} (somebody has seen where one gets through), and as each of the first falls one of giantFallsEarly
// (it never fired, and the wall stands), giantFallsToStrike, giantFallsToYou (to the player), giantFallsToGuns {x, y}.
import { RAMPART } from '../../config/index.ts';
import { scaled } from '../../core/battle/heads.ts';
import { angleDiff, dist } from '../../core/math.ts';
import { offPlateau } from '../../core/world/plateau.ts';
import { bringBosses } from './bosses.ts';
import { restOf } from '../enemies.ts';
import { nightTime } from './horde.ts';
import { isNextDue, justFallen, newLine } from './successors.ts';
import { wearWall } from './wallwear.ts';

const CUTTERS = RAMPART.cutters;

/** The pieces for `count` of them, from left to right: of the first of C.at with one that stands and that no other is at, those nearest to straight before `e`, then of the next. */
function pick(world: World, count: number, enemy: Enemy) {
  const mx = RAMPART.middle[0] * world.arena.w, my = RAMPART.middle[1] * world.arena.h, angle = Math.atan2(enemy.y - my, enemy.x - mx), off = (piece: Piece) => Math.abs(angleDiff(piece.aim, angle));
  const taken = world.cutters!.list.filter((cutter) => !cutter.e.dead).map((cutter) => cutter.piece), free = world.rampart!.pieces.filter((piece) => !piece.wall.dead && !taken.includes(piece));
  return CUTTERS.at.flatMap((ks) => free.filter((piece) => ks.includes(piece.k)).sort((piece, currentPiece) => off(piece) - off(currentPiece))).slice(0, count).sort((piece, currentPiece) => piece.k - currentPiece.k);
}

/** `count` of them set off on the horizon, and none crosses the way of another. */
function send(world: World, count: number) {
  bringBosses(world, CUTTERS.enemy, count, 'van');
  const row = world.bigEnemies.slice(-count).sort((enemy, otherEnemy) => enemy.x - otherEnemy.x), pieces = pick(world, count, row[count >> 1]);
  row.forEach((enemy, index) => {
    const piece = pieces[index] ?? null;
    if (piece) enemy.burns = { x: piece.x, y: piece.y, wall: piece.wall, wait: 0, ...CUTTERS.beam };
    world.cutters!.list.push({ e: enemy, piece, seen: false, marked: false, called: false, shots: 0, fires: false, down: false });
  });
}

/** Nothing gets through their hulls, and somebody finds out where it does. */
function findGlow(world: World, cutters: Cutters) {
  if (cutters.glowAt === Infinity) return;
  const enemy = cutters.list.map((cutter) => cutter.e).find((enemy) => !enemy.dead && enemy.glanced);
  if (!enemy) return;
  if (cutters.glowAt === null) {
    cutters.glowAt = world.time + CUTTERS.glow;
    world.events.emit('shellsBounce', { x: enemy.x, y: enemy.y });
  } else if (world.time >= cutters.glowAt) {
    cutters.glowAt = Infinity;
    world.events.emit('weakSpotSeen', { x: enemy.x, y: enemy.y });
  }
}

/** What the radio has to say about one that stands. */
function speakOf(world: World, cutter: Cutter) {
  const { e: enemy } = cutter, { call, player: player } = world;
  if (!cutter.seen && offPlateau(world.map.plateau!, enemy.x, enemy.y) < CUTTERS.seen) {
    cutter.seen = true;
    if (world.cutters!.list.every((otherCutter) => otherCutter === cutter || !otherCutter.seen)) world.events.emit('giantSeen', { x: enemy.x, y: enemy.y });
  }
  if (world.cutters!.list.some((cutter) => cutter.marked) || !cutter.shots || !enemy.burns || dist(player.x, player.y, enemy.x, enemy.y) > CUTTERS.reach || !call.loadout.includes(CUTTERS.strike)) return;
  cutter.marked = true;
  call.cooldowns[CUTTERS.strike] = 0; // for the first one the ship has kept it ready
  world.events.emit('giantMarked', { x: enemy.x, y: enemy.y });
}

/** Its beam eats into the wall for as long as it lies on it, which it does not where a dome before the wall stops it. */
function burn(world: World, cutter: Cutter, deltaTime: number) {
  const { e: enemy, piece } = cutter, flame = enemy.burns;
  if (!flame) return;
  if (piece.wall.dead) {
    if (enemy.state === 'move') enemy.burns = null;
    return;
  }
  const fires = enemy.state === 'beam' && !enemy.turns && !!flame.shot!.rests && flame.shot!.active > 0;
  if (fires && !cutter.fires && ++cutter.shots === 1 && world.cutters!.list.every((otherCutter) => otherCutter === cutter || !otherCutter.shots)) world.events.emit('wallCracks', { x: piece.x, y: piece.y });
  cutter.fires = fires;
  if (fires) wearWall(world, piece, (CUTTERS.cut * deltaTime) / restOf(flame.shot!), piece.x, piece.y, 'beam');
}

export function updateCutters(world: World, deltaTime: number) {
  const { cutters, difficulty, swarm } = world, now = nightTime(world), atOnce = scaled(CUTTERS.atOnce[difficulty as keyof typeof CUTTERS.atOnce], swarm);
  if (!cutters) {
    if (now < CUTTERS.t) return;
    world.cutters = { ...newLine(), glowAt: null };
    return void send(world, scaled(CUTTERS.first[difficulty as keyof typeof CUTTERS.first], swarm));
  }
  if (isNextDue(cutters, now, scaled(CUTTERS.most[difficulty as keyof typeof CUTTERS.most], swarm)) && now < world.mission.duration - CUTTERS.last) send(world, 1); // not one that would come too late
  for (const cutter of cutters.list) {
    if (cutter.down) continue;
    if (cutter.marked && world.call.cooldowns[CUTTERS.strike] > 0) cutter.called = true;
    if (cutter.e.dead) continue;
    speakOf(world, cutter);
    burn(world, cutter, deltaTime);
  }
  for (const cutter of justFallen(cutters, now, CUTTERS.after, atOnce)) {
    const { e: enemy } = cutter;
    if (cutters.list.indexOf(cutter) < atOnce) world.events.emit(
      `giantFalls${!cutter.shots && !world.rampart!.broken ? 'Early' : ({ player: 'ToYou', strike: 'ToStrike' } as const)[enemy.felledBy as 'player' | 'strike'] ?? 'ToGuns'}`,
      { x: enemy.x, y: enemy.y }
    );
  }
  findGlow(world, cutters);
}

/** The night is over: colossi like any other. */
export function releaseCutters({ cutters }: World) {
  for (const { e: enemy } of cutters?.list ?? []) enemy.burns = null;
}

/** The colossus the radio wants a strike on, until that is called or it falls. */
export const markedGiant = ({ cutters }: World) => cutters?.list.find((cutter) => cutter.marked && !cutter.called && !cutter.e.dead && cutter.e.burns)?.e ?? null;
