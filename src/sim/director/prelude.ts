import type { Pair, World } from '../types.ts';
import type { Drill } from './types.ts';
// The quiet beginning of the first night (RAMPART.prelude): the player comes down in the village and goes up to the wall; only a few of the swarm are about, as on any other night, and there is time
// to look around and to call a first strike on some who stand on the slope. The night stands still meanwhile (nightTime): whatever is planned by its clock comes after that, all of a sudden.
// Whoever has lost this night starts it again on the wall, with a shorter wait and no strike to try.
// world.prelude, null on other nights: {stage 'way' (to the wall) | 'calm' | 'over', until (world.time at which the calm ends), next (when a few more set off), told (the radio has spoken of the few), drill: null | {x, y, band (the machines
// there, who do nothing until then), spared (true: everybody else leaves them to the player, and no stray round meets them), alarm (somebody shot at them), awake, called (since when the radio asks for the strike; null before), thrown, seen}}.
// Events: villageLanded, wallReached {x, y}, fewComing, tryStrafing {x, y}, strafingDone {x, y} (it has come down on them).
import { RAMPART } from '../../config/index.ts';
import { clamp } from '../../core/math.ts';
import { spawnEnemy } from '../enemies.ts';
import { sendTide } from '../tide.ts';
import { nightTime } from './horde.ts';

const PRELUDE = RAMPART.prelude;

export function setupPrelude(world: World, wall: Pair) {
  const again = world.again;
  world.prelude = { stage: again ? 'calm' : 'way', until: again ? PRELUDE.again : Infinity, next: 0, told: again, drill: null };
  if (again) return;
  world.rally = wall;
  world.events.emit('villageLanded', {});
}

/** How far the player is from the middle of the walls, and at which angle off the north. */
function whereabouts({ player: player, arena: { w: width, h: height } }: World) {
  const positionX = player.x - RAMPART.middle[0] * width, positionY = player.y - RAMPART.middle[1] * height;
  return { r: Math.hypot(positionX, positionY), a: Math.atan2(positionX, -positionY) };
}

/** Some who loiter on the slope, out of reach of the guns on the wall and within a throw of whoever stands on it. */
function bait(world: World) {
  const { n: count, r: radius, spread } = PRELUDE.drill, angle = clamp(whereabouts(world).a, -PRELUDE.drill.within, PRELUDE.drill.within), { rng } = world;
  const drill: Drill = {
    x: RAMPART.middle[0] * world.arena.w + Math.sin(angle) * radius,
    y: RAMPART.middle[1] * world.arena.h - Math.cos(angle) * radius, band: [], spared: true, alarm: false,
    awake: false, called: null, thrown: false, seen: false
  };
  for (let index = 0; index < count; index++) {
    const progress = rng.next() * Math.PI * 2, distance = spread * Math.sqrt(rng.next());
    drill.band.push(spawnEnemy(world, 'mite', drill.x + Math.cos(progress) * distance, drill.y + Math.sin(progress) * distance, { post: drill }));
  }
  return drill;
}

/** Whoever shoots at them wakes them all. */
function wake(drill: Drill) {
  for (const enemy of drill.band) enemy.post = null;
  drill.awake = true;
}

function tryStrike(world: World, site: NonNullable<World['prelude']>, since: number) {
  const { drill: drill } = site, { events, beacons, strikes } = world;
  if (drill!.alarm && !drill!.awake) wake(drill!);
  if (drill!.called === null) {
    if (since < PRELUDE.drill.after) return;
    drill!.called = world.time;
    events.emit('tryStrafing', { x: drill!.x, y: drill!.y });
  }
  const flies = beacons.some((beacon) => beacon.own) || strikes.some((strike) => strike.own);
  if (flies) {
    drill!.thrown = true;
    site.until = Math.max(site.until, world.time + PRELUDE.drill.look);
  } else if (drill!.thrown && !drill!.seen) {
    drill!.seen = true;
    if (drill!.band.some((enemy) => enemy.dead)) events.emit('strafingDone', { x: drill!.x, y: drill!.y });
  }
}

/** Suddenly they are all there: the strike of the drill is ready again, and who still stands about on the slope comes along. */
function end(world: World, site: NonNullable<World['prelude']>) {
  site.stage = 'over';
  world.call.cooldowns[PRELUDE.drill.strike] = 0;
  if (site.drill) wake(site.drill);
}

export function updatePrelude(world: World, deltaTime: number) {
  const prelude = world.prelude, { player: player, time } = world;
  if (!prelude || prelude.stage === 'over') return;
  if (nightTime(world) > PRELUDE.at) world.held += deltaTime;
  if (!prelude.drill && !world.again && world.call.loadout.includes(PRELUDE.drill.strike)) prelude.drill = bait(world);
  if (time >= prelude.next) {
    prelude.next = time + PRELUDE.strays.every;
    sendTide(world, { ...PRELUDE.strays.send });
  }
  if (prelude.stage === 'way') {
    const there = whereabouts(world).r > RAMPART.outer.r - PRELUDE.near;
    if (!there && time < PRELUDE.most) return;
    Object.assign(prelude, { stage: 'calm', until: Math.min(time, PRELUDE.most) + PRELUDE.calm });
    world.rally = null;
    if (there) world.events.emit('wallReached', { x: player.x, y: player.y });
  }
  const since = time - prelude.until + PRELUDE.calm;
  if (!prelude.told && since >= PRELUDE.few) {
    prelude.told = true;
    world.events.emit('fewComing', {});
  }
  if (prelude.drill) tryStrike(world, prelude, since);
  if (time >= prelude.until) end(world, prelude);
}

/** Where the radio wants the first strike, while it still waits for it: {x, y}, or null. */
export const strikeWanted = ({ prelude: prelude }: World) => (prelude?.stage === 'calm' && prelude.drill?.called != null && !prelude.drill.thrown && !prelude.drill.awake ? prelude.drill : null);
