// The quiet beginning of the first night (RAMPART.prelude): the player comes down in the village and goes up to the wall; only a few of the swarm are about, as on any other night, and there is time
// to look around and to call a first strike on some who stand on the slope. The night stands still meanwhile (nightTime): whatever is planned by its clock comes after that, all of a sudden.
// Whoever has lost this night starts it again on the wall, with a shorter wait and no strike to try.
// world.prelude, null on other nights: {stage 'way' (to the wall) | 'calm' | 'over', until (world.time at which the calm ends), next (when a few more set off), told (the radio has spoken of the few), drill: null | {x, y, band (the machines
// there, who do nothing until then), spared (true: everybody else leaves them to the player, and no stray round meets them), alarm (somebody shot at them), awake, called (since when the radio asks for the strike; null before), thrown, seen}}.
// Events: villageLanded, wallReached {x, y}, fewComing, tryStrafing {x, y}, strafingDone {x, y} (it has come down on them).
import { RAMPART as R } from '../../config/index.js';
import { clamp, dist } from '../../core/math.js';
import { spawnEnemy } from '../enemies.js';
import { sendTide } from '../tide.js';
import { nightTime } from './horde.js';

const P = R.prelude;

export function setupPrelude(world, wall) {
  const again = world.again;
  world.prelude = { stage: again ? 'calm' : 'way', until: again ? P.again : Infinity, next: 0, told: again, drill: null };
  if (again) return;
  world.rally = wall;
  world.events.emit('villageLanded', {});
}

/** How far the player is from the middle of the walls, and at which angle off the north. */
function whereabouts({ player: p, arena: { w, h } }) {
  const x = p.x - R.middle[0] * w, y = p.y - R.middle[1] * h;
  return { r: Math.hypot(x, y), a: Math.atan2(x, -y) };
}

/** Some who loiter on the slope, out of reach of the guns on the wall and within a throw of whoever stands on it. */
function bait(world) {
  const { n, r, spread } = P.drill, a = clamp(whereabouts(world).a, -P.drill.within, P.drill.within), { rng } = world;
  const drill = { x: R.middle[0] * world.arena.w + Math.sin(a) * r, y: R.middle[1] * world.arena.h - Math.cos(a) * r, band: [], spared: true, alarm: false, awake: false, called: null, thrown: false, seen: false };
  for (let i = 0; i < n; i++) {
    const t = rng.next() * Math.PI * 2, d = spread * Math.sqrt(rng.next());
    drill.band.push(spawnEnemy(world, 'mite', drill.x + Math.cos(t) * d, drill.y + Math.sin(t) * d, { post: drill }));
  }
  return drill;
}

/** Whoever shoots at them wakes them all. */
function wake(drill) {
  for (const e of drill.band) e.post = null;
  drill.awake = true;
}

function tryStrike(world, s, since) {
  const { drill: d } = s, { events, beacons, strikes } = world;
  if (d.alarm && !d.awake) wake(d);
  if (d.called === null) {
    if (since < P.drill.after) return;
    d.called = world.time;
    events.emit('tryStrafing', { x: d.x, y: d.y });
  }
  const flies = beacons.some((b) => b.own) || strikes.some((b) => b.own);
  if (flies) {
    d.thrown = true;
    s.until = Math.max(s.until, world.time + P.drill.look);
  } else if (d.thrown && !d.seen) {
    d.seen = true;
    if (d.band.some((e) => e.dead)) events.emit('strafingDone', { x: d.x, y: d.y });
  }
}

/** Suddenly they are all there: the strike of the drill is ready again, and who still stands about on the slope comes along. */
function end(world, s) {
  s.stage = 'over';
  world.call.cooldowns[P.drill.strike] = 0;
  if (s.drill) wake(s.drill);
}

export function updatePrelude(world, dt) {
  const s = world.prelude, { player: p, time } = world;
  if (!s || s.stage === 'over') return;
  if (nightTime(world) > P.at) world.held += dt;
  if (!s.drill && !world.again && world.call.loadout.includes(P.drill.strike)) s.drill = bait(world);
  if (time >= s.next) {
    s.next = time + P.strays.every;
    sendTide(world, { ...P.strays.send });
  }
  if (s.stage === 'way') {
    const there = whereabouts(world).r > R.outer.r - P.near;
    if (!there && time < P.most) return;
    Object.assign(s, { stage: 'calm', until: Math.min(time, P.most) + P.calm });
    world.rally = null;
    if (there) world.events.emit('wallReached', { x: p.x, y: p.y });
  }
  const since = time - s.until + P.calm;
  if (!s.told && since >= P.few) {
    s.told = true;
    world.events.emit('fewComing', {});
  }
  if (s.drill) tryStrike(world, s, since);
  if (time >= s.until) end(world, s);
}

/** Where the radio wants the first strike, while it still waits for it: {x, y}, or null. */
export const strikeWanted = ({ prelude: s }) => (s?.stage === 'calm' && s.drill?.called != null && !s.drill.thrown && !s.drill.awake ? s.drill : null);
