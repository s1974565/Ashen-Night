// The big ones: the charger, the hives that breed, the colossus and the giant.
import { ENEMIES, ENEMY_AI as AI, GIANT } from '../../config/index.js';
import { besideGate } from '../../core/gate.js';
import { TAU, angleDiff, dist2 } from '../../core/math.js';
import { addHazard, purseOf } from '../hazards.js';
import { drawKind, sharedOut } from '../kinds.js';
import { heightAt } from '../terrain.js';
import { lob, ram } from './attacks.js';
import { beamLine } from './beams.js';
import { handful, restState, roll, roomLeft, setState, spawnBeside, turnToward } from './body.js';
import { chase } from './fodder.js';
import { latch } from '../grip.js';
import { claimPlayer, drawMark, lookAt, topOf } from './marks.js';
import { keepTold, tellRun } from './runs.js';
import { seen, steer } from './senses.js';
import { goFor, leans } from './stands.js';

export function charger(world, e, def) {
  if (e.state === 'move') {
    chase(world, e, def);
    if (e.cd <= 0 && e.batters) startCharge(world, e, def, ...e.batters);
    else if (e.cd <= 0 && seen.ok && seen.d < def.triggerRange) {
      latch(world, e);
      startCharge(world, e, def, seen.ux, seen.uy);
    }
  } else if (e.state === 'windup') {
    steer.x = e.dirX;
    steer.y = e.dirY;
    steer.speed = 0;
    if (e.st > 0) keepTold(world, e, def);
    else {
      setState(e, 'dash', def.dashTime);
      e.facing = Math.atan2(e.dirY, e.dirX);
      e.vx = e.dirX * def.dashSpeed;
      e.vy = e.dirY * def.dashSpeed;
      e.hits.length = 0;
      e.blocked = null;
      world.events.emit('charge', { x: e.x, y: e.y, enemy: e.type, phase: 'dash' });
    }
  } else if (e.state === 'dash') {
    steer.x = e.dirX;
    steer.y = e.dirY;
    steer.speed = def.dashSpeed / def.speed;
    ram(world, e, def, def.dashDamage, def.knock);
    if (e.blocked) {
      setState(e, 'stagger', def.wallStun);
      world.events.emit('impact', { x: e.x, y: e.y, r: def.radius, source: 'charge' });
    } else if (e.st <= 0) setState(e, 'recover', def.recover);
  } else {
    steer.speed = def.recoverSpeed; // recover or stagger
    if (e.st <= 0) { setState(e, 'move'); e.cd = roll(world, def.cooldown); }
  }
}

function startCharge(world, e, def, ux, uy) {
  e.dirX = ux;
  e.dirY = uy;
  setState(e, 'windup', tellRun(world, e, def).total);
  world.events.emit('charge', { x: e.x, y: e.y, enemy: e.type, phase: 'windup' });
}

/** Machines breed and call for more only by night, while the field has room, and not once the canyon has fallen silent (world.signal, director/signals.js). */
const mayBreed = (world) => !world.dawn && roomLeft(world) > 0 && (world.signal?.state ?? 'calls') === 'calls';

export function spawner(world, e, def, dt) {
  if (!def.static) chase(world, e, def);
  if (e.state === 'spawn' && e.st <= 0) setState(e, restState(def));
  e.spawnT -= dt;
  if (e.spawnT > 0 || !mayBreed(world)) return;
  e.spawnT = (def.spawnEvery * e.breed) / (world.diff.count * world.swarm); // slower on easier difficulties and in a base's core
  spawnRing(world, e, def, def.spawnCount, e.brood ?? def.spawnMix, def.spawnType);
  setState(e, 'spawn', AI.pulseAnim);
}

/** A flank of it bursts open: n of a mix come tumbling out in a heap on one side of it. */
export function pour(world, e, def, n, mix) {
  const side = e.facing + (world.rng.chance(0.5) ? 1 : -1) * (Math.PI / 2), count = Math.min(n, roomLeft(world)), { arc, deep } = AI.pour;
  for (let k = 0; k < count; k++) {
    const a = side + world.rng.range(-arc, arc), r = def.radius + world.rng.range(AI.spawnRingGap, deep);
    spawnBeside(world, drawKind(world, mix), e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, { from: e });
  }
  world.events.emit('summon', { x: e.x, y: e.y, enemy: e.type, n: count });
}

function spawnRing(world, e, def, n, mix, type) {
  const r = def.radius + AI.spawnRingGap, count = Math.min(Math.max(1, Math.round(n * (mix ? sharedOut(world, mix).per : 1))), roomLeft(world));
  for (let k = 0; k < count; k++) {
    const a = (k / count + world.rng.next() * 0.2) * TAU;
    spawnBeside(world, mix ? drawKind(world, mix) : type, e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, { march: def.sendsPacks, from: e });
  }
  world.events.emit('summon', { x: e.x, y: e.y, enemy: e.type, n: count });
}

/** Where the slam comes down: around the body, or (slam.at) under the foot it rears up ahead and to its left. */
function slamSpot(e, { at: [ahead, left] = [0, 0] }) {
  const c = Math.cos(e.facing), s = Math.sin(e.facing);
  return [e.x + c * ahead + s * left, e.y + s * ahead - c * left];
}

const isEnraged = (e, def) => e.hp < e.maxHp * def.enrage.below;

/** What a gate that a beam lies on loses to it: less from one that does not stand before it. */
const batterOf = (e, a) => a.batter * (seen.kind === 'site' && !e.siege ? AI.marks.afar : 1);

/** The gate that its sweep runs along: the one it stands at, or the one it is for. */
const sweptGate = (e) => e.siege ?? (seen.kind === 'site' && seen.t.half ? seen.t : null);

/** The two ends of the line its beam runs along, the one farther from the player first. */
function sweepLine({ player: p }, s, { across, over, step }) {
  const half = s ? s.half + over : across / 2;
  const ends = [-half, half].map((u) => (s ? besideGate(s, u, step) : [seen.x - seen.uy * u, seen.y + seen.ux * u]));
  return dist2(...ends[0], p.x, p.y) > dist2(...ends[1], p.x, p.y) ? ends : ends.reverse();
}

/** Where a stamp at (x, y) strikes out from, for what covers those around it. */
const blowFrom = ({ map }, x, y) => [x, y, heightAt(map, x, y) + AI.cover.blow];

/** What a beam has to know of whom it is for: how high over the ground they are, how high it reaches, and what of a great gun it lies on or of a wall it was aimed at (`wall`) it breaks. */
const aimedAt = (world, e, { maul }) => ({ owner: e, at: seen.kind, up: seen.up, top: topOf(world, e), maul, ...(seen.kind === 'wall' && { wall: seen.t }) });

/** The attacks of a boss, in the order it prefers them. Each: may it (world, e, attack) and what it does -> how long. far: of what goes for a mark of its own (marks.js), how near and how far that may be; until: s until the last of it has come down, where that is later; straight: it needs a clear line. */
const BOSS_ATTACKS = {
  sweep: {
    far: (a) => [a.width, a.range],
    straight: true,
    may: (world, e) => !!e.siege,
    go(world, e, a, def) {
      const gate = sweptGate(e), [from, to] = sweepLine(world, gate, a);
      const hz = addHazard(world, { kind: 'line', x: from[0], y: from[1], x2: to[0], y2: to[1], w: a.width, runs: true, t: a.windup, active: a.time, dps: a.dps, batter: batterOf(e, a), gate: !!gate, ...aimedAt(world, e, a), source: 'sweep' });
      return hz.total + (isEnraged(e, def) ? 0 : a.time); // near its end it does not wait for the beam to have run its course: something else comes on top of it
    },
  },
  quake: {
    may: (world, e, a) => !!e.siege || seen.d < a.range,
    go(world, e, a) {
      const [x, y] = slamSpot(e, a);
      return addHazard(world, { kind: 'circle', x, y, r: a.radius, t: a.windup, damage: a.damage, batter: a.batter, ring: a.ring, owner: e, top: topOf(world, e), from: blowFrom(world, x, y), low: true, source: 'quake', big: true }).total;
    },
  },
  slam: {
    may: (world, e, a) => !!e.siege || seen.d < a.range || leans(world, e),
    go(world, e, a) {
      const [x, y] = slamSpot(e, a);
      return addHazard(world, { kind: 'circle', x, y, r: a.radius, t: a.windup, damage: a.damage, batter: a.batter, owner: e, top: topOf(world, e), from: blowFrom(world, x, y), low: true, source: 'slam', big: true }).total;
    },
  },
  beam: {
    far: (a) => [a.minRange, a.range],
    straight: true,
    go(world, e, a) {
      const { follow } = seen.kind === 'player' ? a : {}, past = follow ? a.width : a.range - seen.d;
      const hz = addHazard(world, { ...aimedAt(world, e, a), ...beamLine(e, seen.x, seen.y, seen.kind, past, a.mouth), w: a.width, t: a.windup * (world.mission.warns ?? 1), active: a.time, dps: a.dps, batter: batterOf(e, a), source: 'beam',
        ...(follow ? { follow } : { runs: true, once: true }) });
      return hz.total + a.time;
    },
  },
  barrage: {
    far: (a) => [0, a.range],
    until: (a) => a.delay + a.count * a.stagger,
    go(world, e, a) {
      const purse = purseOf(e.type);
      for (let k = 0; k < a.count; k++) {
        const ang = world.rng.next() * TAU, r = k === 0 ? 0 : world.rng.next() * a.scatter;
        lob(world, e, seen.x + Math.cos(ang) * r, seen.y + Math.sin(ang) * r, a.splash, a.delay + k * a.stagger, a.damage, 'barrage', { purse });
      }
      return a.cast;
    },
  },
  summon: {
    may: mayBreed,
    go(world, e, a, def) {
      spawnRing(world, e, def, a.count * world.swarm, a.mix, null);
      return a.cast;
    },
  },
};

/** What it has for those down there while it is on the mountain. */
const fromAbove = ({ beam, enrage }) => ({ beam: { ...beam, range: beam.above }, enrage });

/** The first of its attacks `ids` that is ready and fits; its long arm goes for a mark of its own, not `but`, unless it sweeps the gate it stands at. True when it has begun one. */
function strikeOut(world, e, def, ids, but) {
  for (const id of ids) {
    const attack = BOSS_ATTACKS[id], a = def[id];
    if (!a || e.cds[id] > 0 || world.time < (world.bossNext[id] ?? 0)) continue;
    const atGate = attack.may && (!attack.far || e.siege), mark = atGate ? null : drawMark(world, e, ...attack.far(a), attack.straight, but);
    if (mark) lookAt(world, e, mark);
    else if (!atGate) e.cds[id] = AI.cover.again;
    if (!mark && (!atGate || but || !seen.ok || !attack.may(world, e, a))) continue;
    e.cds[id] = a.cooldown * (isEnraged(e, def) ? def.enrage.cooldownMult : 1);
    world.bossNext[id] = world.time + (AI.bossGap[id] ?? 0);
    const takes = attack.go(world, e, a, def);
    setState(e, id, takes);
    if (mark?.kind === 'player') claimPlayer(world, attack.until?.(a) ?? takes);
    e.turns = attack.far ? seen.t : null;
    return true;
  }
  return false;
}

/** It stands while it strikes, and turns to its mark. */
function stand(e) {
  steer.speed = 0;
  if (!e.turns) return;
  steer.x = e.turns.x - e.x;
  steer.y = e.turns.y - e.y;
}

/** Beyond the border, on along its way. */
function marchIn(e) {
  steer.speed = GIANT.way.pace * e.gait;
}

/** It has seen nobody yet and goes its way, over rock as over the ground. Moves the body itself: true. */
function stroll(e, def, dt) {
  const { way, pace } = e.prowl, [[x, y]] = way, dx = x - e.x, dy = y - e.y, d = Math.hypot(dx, dy) || 1, v = def.speed * pace;
  turnToward(e, Math.atan2(dy, dx), def.turnRate * dt);
  e.vx = (dx / d) * v;
  e.vy = (dy / d) * v;
  e.x += e.vx * dt;
  e.y += e.vy * dt;
  if (d < 60) way.shift();
  return true;
}

/**
 * What it has come to burn down (e.burns: {x, y} and a beam) goes before everybody: it walks until the beam reaches, plants itself and fires at that again and again, `rest` s apart (`wait`: left of them; `shot`: the hazard of the last one),
 * for as long as it has e.burns. Between two of these shots its other weapons are for whoever else is in reach (marks.js).
 */
function burnDown(world, e, def, dt) {
  const b = e.burns, { x, y, range, w, windup, time, rest, dps } = b, dx = x - e.x, dy = y - e.y, d = Math.hypot(dx, dy);
  steer.x = dx / d;
  steer.y = dy / d;
  steer.speed = e.state === 'move' && d > range ? GIANT.way.pace * e.gait : 0;
  b.wait -= dt;
  coolDown(e, dt);
  if (e.state !== 'move' && e.turns) stand(e);
  if (e.state === 'move' && b.wait <= 0 && d <= range && Math.abs(angleDiff(e.facing, Math.atan2(dy, dx))) < 0.08) {
    const { total } = b.shot = addHazard(world, { ...beamLine(e, x, y, 'wall', 0, def.beam.mouth), w, t: windup, active: time, dps, maul: def.beam.maul, owner: e, up: 0, top: topOf(world, e), runs: true, once: true, source: 'beam' });
    e.turns = null;
    setState(e, 'beam', total + time);
    world.events.emit('giantAims', { x, y, t: total });
  } else if (e.state !== 'move' && e.st <= 0) {
    if (!e.turns) b.wait = rest;
    e.turns = null;
    setState(e, 'move');
  } else if (e.state === 'move' && b.wait > AI.marks.spare && d <= range) strikeOut(world, e, def, AI.marks.between, b.wall);
}

/** Down the mountain it lay on and in through its valley: whatever of the player's side its beam reaches from up there it stands still for and fires at. */
function comeDown(world, e, def, dt) {
  coolDown(e, dt);
  if (e.state === 'move') return strikeOut(world, e, fromAbove(def), ['beam']) ? undefined : stroll(e, def, dt);
  stand(e);
  if (e.st <= 0) setState(e, 'move');
}

/** Through the hole in the wall it has been shown, whomever it is after, and without a stop: it holds up nobody behind it (director/holdout.js). */
function takeHole({ x: ex, y: ey, through: { x, y } }) {
  const d = Math.hypot(x - ex, y - ey) || 1;
  steer.x = (x - ex) / d;
  steer.y = (y - ey) / d;
  steer.speed = 1;
}

function coolDown(e, dt) {
  for (const k in e.cds) e.cds[k] -= dt * e.slow;
}

/** The colossus and the giant: they go for a gate that is held or the player, and use whichever attack is ready and fits. */
export function boss(world, e, def, dt) {
  if (e.abroad && e.prowl) return comeDown(world, e, def, dt);
  if (e.abroad && e.state === 'move') return marchIn(e);
  if (e.burns) return burnDown(world, e, def, dt);
  if (e.prowl && !e.abroad) return stroll(e, def, dt);
  coolDown(e, dt);
  if (e.state !== 'move') {
    e.headway = null;
    stand(e);
    if (e.st <= 0) setState(e, 'move');
    return;
  }
  if (e.through) return takeHole(e);
  goFor(world, e, def);
  strikeOut(world, e, def, Object.keys(BOSS_ATTACKS));
}
