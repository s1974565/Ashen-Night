// The colossi of the first night in Reedwater (RAMPART.cutters), like any other but for what they have come for: the wall. The `first` set off together; a while after one has fallen and fewer than `atOnce` are left
// another sets off on the horizon, until there have been enough of them or the night is nearly over. They walk in from the horizon with the crowd, plant
// themselves out of most people's reach before the piece they have picked and burn into it with a beam nobody has seen before, shot after shot. While that piece stands they walk after nothing
// else, and nobody can go out to draw them away; between two shots their other weapons are for whoever is in reach (enemies/marks.js); once it is down they come in like any other, through the
// nearest hole (wallwear.js). Whoever brings them down on the way has spared the wall that much.
// world.cutters, null before they set off: {list [{e, piece (of world.rampart), seen, marked (the radio has asked for a strike on it, the first of them), called (one has been called since), shots, fires, down}], next [night time at which one sets off for one that has fallen], glowAt (when somebody sees where they can be hurt)}. e.burns: what it has
// come to burn down (enemies/heavies.js), null once that is down.
// Events: giantSeen {x, y} (the first), giantAims {x, y, t (s until it fires)}, wallCracks {x, y} (the first shot lies on the wall), giantMarked {x, y} (the radio asks for a strike on the first within reach), shellsBounce {x, y} (the first
// round that a hull throws back), weakSpotSeen {x, y} (somebody has seen where one gets through), and as each of the first falls one of giantFallsEarly
// (it never fired, and the wall stands), giantFallsToStrike, giantFallsToYou (to the player), giantFallsToGuns {x, y}.
import { RAMPART as R } from '../../config/index.js';
import { scaled } from '../../core/heads.js';
import { angleDiff, dist } from '../../core/math.js';
import { offPlateau } from '../../core/plateau.js';
import { bringBosses } from './bosses.js';
import { restOf } from '../enemies.js';
import { nightTime } from './horde.js';
import { isNextDue, justFallen, newLine } from './successors.js';
import { wearWall } from './wallwear.js';

const C = R.cutters;

/** The pieces for `count` of them, from left to right: of the first of C.at with one that stands and that no other is at, those nearest to straight before `e`, then of the next. */
function pick(world, count, e) {
  const mx = R.middle[0] * world.arena.w, my = R.middle[1] * world.arena.h, a = Math.atan2(e.y - my, e.x - mx), off = (p) => Math.abs(angleDiff(p.aim, a));
  const taken = world.cutters.list.filter((c) => !c.e.dead).map((c) => c.piece), free = world.rampart.pieces.filter((p) => !p.wall.dead && !taken.includes(p));
  return C.at.flatMap((ks) => free.filter((p) => ks.includes(p.k)).sort((p, q) => off(p) - off(q))).slice(0, count).sort((p, q) => p.k - q.k);
}

/** `count` of them set off on the horizon, and none crosses the way of another. */
function send(world, count) {
  bringBosses(world, C.enemy, count, 'van');
  const row = world.bigEnemies.slice(-count).sort((p, q) => p.x - q.x), pieces = pick(world, count, row[count >> 1]);
  row.forEach((e, i) => {
    const piece = pieces[i] ?? null;
    if (piece) e.burns = { x: piece.x, y: piece.y, wall: piece.wall, wait: 0, ...C.beam };
    world.cutters.list.push({ e, piece, seen: false, marked: false, called: false, shots: 0, fires: false, down: false });
  });
}

/** Nothing gets through their hulls, and somebody finds out where it does. */
function findGlow(world, cutters) {
  if (cutters.glowAt === Infinity) return;
  const e = cutters.list.map((c) => c.e).find((o) => !o.dead && o.glanced);
  if (!e) return;
  if (cutters.glowAt === null) {
    cutters.glowAt = world.time + C.glow;
    world.events.emit('shellsBounce', { x: e.x, y: e.y });
  } else if (world.time >= cutters.glowAt) {
    cutters.glowAt = Infinity;
    world.events.emit('weakSpotSeen', { x: e.x, y: e.y });
  }
}

/** What the radio has to say about one that stands. */
function speakOf(world, c) {
  const { e } = c, { call, player: p } = world;
  if (!c.seen && offPlateau(world.map.plateau, e.x, e.y) < C.seen) {
    c.seen = true;
    if (world.cutters.list.every((o) => o === c || !o.seen)) world.events.emit('giantSeen', { x: e.x, y: e.y });
  }
  if (world.cutters.list.some((o) => o.marked) || !c.shots || !e.burns || dist(p.x, p.y, e.x, e.y) > C.reach || !call.loadout.includes(C.strike)) return;
  c.marked = true;
  call.cooldowns[C.strike] = 0; // for the first one the ship has kept it ready
  world.events.emit('giantMarked', { x: e.x, y: e.y });
}

/** Its beam eats into the wall for as long as it lies on it, which it does not where a dome before the wall stops it. */
function burn(world, c, dt) {
  const { e, piece } = c, b = e.burns;
  if (!b) return;
  if (piece.wall.dead) {
    if (e.state === 'move') e.burns = null;
    return;
  }
  const fires = e.state === 'beam' && !e.turns && !!b.shot.rests && b.shot.active > 0;
  if (fires && !c.fires && ++c.shots === 1 && world.cutters.list.every((o) => o === c || !o.shots)) world.events.emit('wallCracks', { x: piece.x, y: piece.y });
  c.fires = fires;
  if (fires) wearWall(world, piece, (C.cut * dt) / restOf(b.shot), piece.x, piece.y, 'beam');
}

export function updateCutters(world, dt) {
  const { cutters, difficulty, swarm } = world, now = nightTime(world), atOnce = scaled(C.atOnce[difficulty], swarm);
  if (!cutters) {
    if (now < C.t) return;
    world.cutters = { ...newLine(), glowAt: null };
    return void send(world, scaled(C.first[difficulty], swarm));
  }
  if (isNextDue(cutters, now, scaled(C.most[difficulty], swarm)) && now < world.mission.duration - C.last) send(world, 1); // not one that would come too late
  for (const c of cutters.list) {
    if (c.down) continue;
    if (c.marked && world.call.cooldowns[C.strike] > 0) c.called = true;
    if (c.e.dead) continue;
    speakOf(world, c);
    burn(world, c, dt);
  }
  for (const c of justFallen(cutters, now, C.after, atOnce)) {
    const { e } = c;
    if (cutters.list.indexOf(c) < atOnce) world.events.emit(`giantFalls${!c.shots && !world.rampart.broken ? 'Early' : { player: 'ToYou', strike: 'ToStrike' }[e.felledBy] ?? 'ToGuns'}`, { x: e.x, y: e.y });
  }
  findGlow(world, cutters);
}

/** The night is over: colossi like any other. */
export function releaseCutters({ cutters }) {
  for (const { e } of cutters?.list ?? []) e.burns = null;
}

/** The colossus the radio wants a strike on, until that is called or it falls. */
export const markedGiant = ({ cutters }) => cutters?.list.find((c) => c.marked && !c.called && !c.e.dead && c.e.burns)?.e ?? null;
