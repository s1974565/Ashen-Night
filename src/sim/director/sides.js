// Side objectives (world.sides, SIDES): optional jobs that open on the map while the player fights. Stand in the circle to get
// one done; it pays in kind.
import { SIDES, SIDE_RULES } from '../../config/index.js';
import { dist2, norm } from '../../core/math.js';
import { extents } from '../../core/geom.js';
import { T } from '../../text/index.js';
import { scaledForce } from '../../core/heads.js';
import { joinSquad } from '../allies.js';
import { launchStrike } from '../calls.js';
import { handful, spawnEnemy } from '../enemies.js';
import { gainReinforcement } from '../perks.js';
import { earn } from '../salvage.js';
import { shieldOver } from '../shields.js';
import { findSpot } from '../spawn.js';
import { wakePosition } from './positions.js';

/** What finishing a job gives, by reward.kind. Returns the reward as it turned out when that is not what was promised. */
const PAY = {
  squad(world, s, r) {
    let wanted = 0, joined = 0, { ring } = r;
    for (const [type, n] of Object.entries(scaledForce(r.force, world.swarm))) { // each kind within the one before
      joined += joinSquad(world, type, n, s.x, s.y, ring, { woken: true });
      wanted += n;
      ring /= 2;
    }
    if (joined === wanted) return r;
    gainReinforcement(world);
    return { ...r, amount: joined, name: joined ? r.some.replace('{n}', joined) : r.none };
  },
  strike(world, s, r) {
    const cds = world.call.cooldowns;
    for (const id in cds) cds[id] *= 1 - r.cut;
    const spot = strikeSpot(world, s, strikeSpan(world.arsenal[r.strike]) + SIDE_RULES.strikeMargin);
    if (!spot) return { ...r, name: r.none };
    launchStrike(world, r.strike, ...spot);
  },
  salvage(world, s, r) {
    if (world.endless) return { ...r, amount: 0, name: T.hud.events.points(SIDES[s.kind].score) }; // parts are of no use there: the job's points are its reward
    if (world.replay) return { ...r, amount: 0, name: '' }; // nor there, and it has no points either
    earn(world, 'sides', r.amount);
  },
  reinforce(world, s, r) { gainReinforcement(world, r.amount); },
  position(world, s) { wakePosition(world, s.kind); },
};

/** How far from its middle a strike still hurts. */
const strikeSpan = ({ spread = 0, radius = 0, splash = 0 }) => spread + radius + splash;

/** On the machine nearest the site that is `safe` away from the player; if all are closer, that far out toward the nearest. Null: nobody in reach. */
function strikeSpot(world, s, safe) {
  const p = world.player, reach = SIDE_RULES.strikeReach ** 2, from = (o) => (e) => dist2(e.x, e.y, o.x, o.y);
  const toSite = from(s), toPlayer = from(p), nearest = (list) => list.reduce((a, b) => (toSite(b) < toSite(a) ? b : a));
  const near = world.enemies.filter((e) => !e.dead && toSite(e) < reach), clear = near.filter((e) => toPlayer(e) >= safe * safe);
  if (clear.length) { const { x, y } = nearest(clear); return [x, y]; }
  if (!near.length) return null;
  const out = (x, y) => { const [ux, uy] = norm(x - p.x, y - p.y); return [p.x + ux * safe, p.y + uy * safe]; };
  const { x, y } = nearest(near), spot = out(x, y);
  return world.inArena(...spot) ? spot : out(world.arena.w / 2, world.arena.h / 2);
}

/** A building where stalled machines were left, in the distance band from the player; null if none fits. */
function sideBuilding(world) {
  const p = world.player, R = SIDE_RULES, [lo, hi] = R.dist;
  const picks = world.map.obstacles.filter((o) => R.buildings.includes(o.kind) && world.inArena(o.x, o.y, -R.edge) && !shieldOver(world, o.x, o.y)
    && dist2(o.x, o.y, p.x, p.y) > lo * lo && dist2(o.x, o.y, p.x, p.y) < hi * hi);
  return picks.length ? world.rng.pick(picks) : null;
}

/** Where a job goes and how wide its circle is: [x, y, r] or null. */
function sidePlace(world, def, kind) {
  if (def.near === 'position') { const pos = world.positions?.find((q) => q.kind === kind); return pos ? [pos.box.x, pos.box.y, def.r] : null; }
  const p = world.player, b = def.near === 'building' && sideBuilding(world);
  if (b) return [b.x, b.y, Math.max(...extents(b)) + def.r];
  const spot = findSpot(world, p.x, p.y, SIDE_RULES.dist, SIDE_RULES.clear, SIDE_RULES.edge, 24);
  return spot && !shieldOver(world, ...spot) ? [...spot, def.r] : null;
}

/** Open a side objective of `kind` (SIDES); returns it, or null when no place fits. Emits sideStart. */
export function startSide(world, kind) {
  const def = SIDES[kind], place = sidePlace(world, def, kind);
  if (!place) return null;
  const [x, y, r] = place;
  const s = { id: world.nextId++, kind, name: def.name, x, y, r, state: 'active', progress: 0, t: def.limit, total: def.limit,
    reward: def.reward, holding: false, linger: SIDE_RULES.linger };
  for (const type in def.guard) {
    for (let i = handful(world, def.guard[type]); i > 0; i--) {
      const spot = findSpot(world, x, y, SIDE_RULES.guardRing, 14, 20, 6);
      if (spot) spawnEnemy(world, type, ...spot);
    }
  }
  world.sides.push(s);
  world.events.emit('sideStart', { id: s.id, kind, name: s.name, x, y, r, t: s.total, reward: s.reward });
  return s;
}

/** Progress fills while the player stands in the circle, and keeps what it has when they leave. */
function hold(world, s, dt) {
  const p = world.player;
  s.holding = p.mode !== 'dropping' && dist2(p.x, p.y, s.x, s.y) < s.r * s.r;
  if (s.holding) s.progress = Math.min(1, s.progress + dt / SIDE_RULES.hold);
}

function endSide(world, s, state) {
  s.state = state;
  s.linger = SIDE_RULES.linger;
  const { id, kind, name, x, y, reward } = s;
  if (state === 'failed') {
    world.events.emit('sideFail', { id, kind, name, x, y });
    return;
  }
  world.stats.sides++;
  world.stats.sideScore += SIDES[kind].score;
  const given = PAY[reward.kind](world, s, reward) ?? reward;
  world.events.emit('sideDone', { id, kind, name, x, y, reward: given });
}

/** Campaign nights list their jobs (mission.sides); free play opens its own (director/endless.js). */
export function openSides(world) {
  for (const sd of world.mission.sides) {
    if (sd.done || world.time < sd.t) continue;
    sd.done = true;
    startSide(world, sd.kind);
  }
}

export function updateSides(world, dt) {
  for (const s of world.sides) {
    if (s.state !== 'active') { s.linger -= dt; continue; }
    hold(world, s, dt);
    s.t -= dt;
    if (s.progress >= 1) endSide(world, s, 'done');
    else if (s.total > 0 && s.t <= 0) endSide(world, s, 'failed');
  }
  world.sides = world.sides.filter((s) => s.state === 'active' || s.linger > 0);
}
