import type { Pair, Triple, Mix, EnemyType, EnemyDef, Enemy, World } from '../types.ts';
import type { Obstacle } from '../terrain.ts';
import type { Point } from '../../core/math.ts';
// The big ones: the charger, the hives that breed, the colossus and the giant.
import { ENEMIES, ENEMY_AI as AI, GIANT } from '../../config/index.ts';
import { besideGate } from '../../core/world/gate.ts';
import { TAU, angleDiff, dist2 } from '../../core/math.ts';
import { addHazard, cancelHazards, purseOf } from '../hazards.ts';
import { drawKind, sharedOut } from '../kinds.ts';
import { heightAt } from '../terrain.ts';
import { lob, ram } from './attacks.ts';
import { beamLine } from './beams.ts';
import { handful, restState, roll, roomLeft, setState, spawnBeside, turnToward } from './body.ts';
import { chase } from './fodder.ts';
import { latch } from '../grip.ts';
import { claimPlayer, drawMark, lookAt, topOf } from './marks.ts';
import { keepTold, tellRun } from './runs.ts';
import { seen, steer } from './senses.ts';
import { goFor, leans } from './stands.ts';

export function charger(world: World, enemy: Enemy, def: EnemyDef<'charger'>) {
  if (enemy.state === 'move') {
    chase(world, enemy, def);
    if (enemy.cd <= 0 && enemy.batters) startCharge(world, enemy, def, ...enemy.batters);
    else if (enemy.cd <= 0 && seen.ok && seen.d < def.triggerRange) {
      latch(world, enemy);
      startCharge(world, enemy, def, seen.ux, seen.uy);
    }
  } else if (enemy.state === 'windup') {
    steer.x = enemy.dirX;
    steer.y = enemy.dirY;
    steer.speed = 0;
    if (enemy.st > 0) keepTold(world, enemy, def);
    else {
      setState(enemy, 'dash', def.dashTime);
      enemy.facing = Math.atan2(enemy.dirY, enemy.dirX);
      enemy.vx = enemy.dirX * def.dashSpeed;
      enemy.vy = enemy.dirY * def.dashSpeed;
      enemy.hits!.length = 0;
      enemy.blocked = null;
      world.events.emit('charge', { x: enemy.x, y: enemy.y, enemy: enemy.type, phase: 'dash' });
    }
  } else if (enemy.state === 'dash') {
    steer.x = enemy.dirX;
    steer.y = enemy.dirY;
    steer.speed = def.dashSpeed / def.speed;
    ram(world, enemy, def, def.dashDamage, def.knock);
    if (enemy.blocked) {
      setState(enemy, 'stagger', def.wallStun);
      world.events.emit('impact', { x: enemy.x, y: enemy.y, r: def.radius, source: 'charge' });
    } else if (enemy.st <= 0) setState(enemy, 'recover', def.recover);
  } else {
    steer.speed = def.recoverSpeed; // recover or stagger
    if (enemy.st <= 0) { setState(enemy, 'move'); enemy.cd = roll(world, def.cooldown); }
  }
}

function startCharge(world: World, enemy: Enemy, def: EnemyDef<'charger'>, ux: number, uy: number) {
  enemy.dirX = ux;
  enemy.dirY = uy;
  setState(enemy, 'windup', tellRun(world, enemy, def).total);
  world.events.emit('charge', { x: enemy.x, y: enemy.y, enemy: enemy.type, phase: 'windup' });
}

/** Machines breed and call for more only by night, while the field has room, and not once the canyon has fallen silent (world.signal, director/signals.ts). */
const mayBreed = (world: World) => !world.dawn && roomLeft(world) > 0 && (world.signal?.state ?? 'calls') === 'calls';

export function spawner(world: World, enemy: Enemy, def: EnemyDef<'brood'>, dt: number) {
  if (!def.static) chase(world, enemy, def);
  if (enemy.state === 'spawn' && enemy.st <= 0) setState(enemy, restState(def));
  enemy.spawnT -= dt;
  if (enemy.spawnT > 0 || !mayBreed(world)) return;
  enemy.spawnT = (def.spawnEvery * enemy.breed) / (world.diff.count * world.swarm); // slower on easier difficulties and in a base's core
  spawnRing(world, enemy, def, def.spawnCount, enemy.brood ?? def.spawnMix, def.spawnType);
  setState(enemy, 'spawn', AI.pulseAnim);
}

/** A flank of it bursts open: n of a mix come tumbling out in a heap on one side of it. */
export function pour(world: World, enemy: Enemy, def: EnemyDef, requested: number, mix: Mix) {
  const side = enemy.facing + (world.rng.chance(0.5) ? 1 : -1) * (Math.PI / 2), count = Math.min(requested, roomLeft(world)), { arc, deep } = AI.pour;
  for (let index = 0; index < count; index++) {
    const angle = side + world.rng.range(-arc, arc), radius = def.radius + world.rng.range(AI.spawnRingGap, deep);
    spawnBeside(world, drawKind(world, mix), enemy.x + Math.cos(angle) * radius, enemy.y + Math.sin(angle) * radius, { from: enemy });
  }
  world.events.emit('summon', { x: enemy.x, y: enemy.y, enemy: enemy.type, n: count });
}

function spawnRing(world: World, enemy: Enemy, def: EnemyDef, requested: number, mix: Mix | undefined, type: EnemyType | null | undefined) {
  const radius = def.radius + AI.spawnRingGap, count = Math.min(Math.max(1, Math.round(requested * (mix ? sharedOut(world, mix).per : 1))), roomLeft(world));
  for (let index = 0; index < count; index++) {
    const angle = (index / count + world.rng.next() * 0.2) * TAU;
    spawnBeside(world, mix ? drawKind(world, mix) : type!, enemy.x + Math.cos(angle) * radius, enemy.y + Math.sin(angle) * radius, { march: def.sendsPacks, from: enemy });
  }
  world.events.emit('summon', { x: enemy.x, y: enemy.y, enemy: enemy.type, n: count });
}

/** Where the slam comes down: around the body, or (slam.at) under the foot it rears up ahead and to its left. */
function slamSpot(enemy: Enemy, { at: [ahead, left] = [0, 0] }: { at?: readonly number[]; radius: number }) {
  const cosine = Math.cos(enemy.facing), sine = Math.sin(enemy.facing);
  return [enemy.x + cosine * ahead + sine * left, enemy.y + sine * ahead - cosine * left];
}

const isEnraged = (enemy: Enemy, def: EnemyDef) => enemy.hp < enemy.maxHp * def.enrage!.below;

/** What a gate that a beam lies on loses to it: less from one that does not stand before it. */
const batterOf = (enemy: Enemy, attack: { batter: number }) => attack.batter * (seen.kind === 'site' && !enemy.siege ? AI.marks.afar : 1);

/** The gate that its sweep runs along: the one it stands at, or the one it is for. */
const sweptGate = (enemy: Enemy) => enemy.siege ?? (seen.kind === 'site' && seen.t!.half ? seen.t : null);

/** The two ends of the line its beam runs along, the one farther from the player first. */
function sweepLine({ player }: World, gate: (Point & { half?: number; rot?: number }) | null, { across, over, step }: NonNullable<EnemyDef['sweep']>) {
  const half = gate ? gate.half! + over : across / 2;
  const ends = [-half, half].map<Pair>((otherAcross) => (gate ? besideGate(gate, otherAcross, step) : [seen.x - seen.uy * otherAcross, seen.y + seen.ux * otherAcross]));
  return dist2(...ends[0], player.x, player.y) > dist2(...ends[1], player.x, player.y) ? ends : ends.reverse();
}

/** Where a stamp at (x, y) strikes out from, for what covers those around it. */
const blowFrom = ({ map }: World, worldX: number, worldY: number): Triple => [worldX, worldY, heightAt(map, worldX, worldY) + AI.cover.blow];

/** What a beam has to know of whom it is for: how high over the ground they are, how high it reaches, and what of a great gun it lies on or of a wall it was aimed at (`wall`) it breaks. */
const aimedAt = (world: World, enemy: Enemy, { maul }: { maul: number }) => ({
  owner: enemy, at: seen.kind, up: seen.up, top: topOf(world, enemy), maul,
  ...(seen.kind === 'wall' && { wall: seen.t as Obstacle })
});

/** The attacks of a boss, in the order it prefers them. Each: may it (world, e, attack) and what it does -> how long. far: of what goes for a mark of its own (marks.ts), how near and how far that may be; until: s until the last of it has come down, where that is later; straight: it needs a clear line. */
type AttackId = 'sweep' | 'quake' | 'slam' | 'beam' | 'barrage' | 'summon';
interface BossAttack<Action> {
  far?: (action: Action) => Pair;
  may?: (world: World, enemy: Enemy, action: Action) => boolean;
  until?: (action: Action) => number;
  straight?: boolean;
  go(world: World, enemy: Enemy, action: Action, def: EnemyDef): number;
}

const BOSS_ATTACKS: { [Key in AttackId]: BossAttack<NonNullable<EnemyDef[Key]>> } = {
  sweep: {
    far: (attack) => [attack.width, attack.range],
    straight: true,
    may: (world: World, enemy: Enemy) => !!enemy.siege,
    go(world: World, enemy: Enemy, attack, def: EnemyDef) {
      const gate = sweptGate(enemy), [from, to] = sweepLine(world, gate, attack);
      const hz = addHazard(
        world,
        { kind: 'line', x: from[0], y: from[1], x2: to[0], y2: to[1], w: attack.width, runs: true, t: attack.windup, active: attack.time, dps: attack.dps, batter: batterOf(enemy, attack), gate: !!gate, ...aimedAt(world, enemy, attack), source: 'sweep' }
      );
      return hz.total + (isEnraged(enemy, def) ? 0 : attack.time); // near its end it does not wait for the beam to have run its course: something else comes on top of it
    },
  },
  quake: {
    may: (world: World, enemy: Enemy, attack) => !!enemy.siege || seen.d < attack.range,
    go(world: World, enemy: Enemy, attack) {
      const [worldX, worldY] = slamSpot(enemy, attack);
      return addHazard(
        world,
        { kind: 'circle', x: worldX, y: worldY, r: attack.radius, t: attack.windup, damage: attack.damage, batter: attack.batter, ring: attack.ring, owner: enemy, top: topOf(world, enemy), from: blowFrom(world, worldX, worldY), low: true, source: 'quake', big: true }
      ).total;
    },
  },
  slam: {
    may: (world: World, enemy: Enemy, attack) => !!enemy.siege || seen.d < attack.range || leans(world, enemy),
    go(world: World, enemy: Enemy, attack) {
      const [worldX, worldY] = slamSpot(enemy, attack);
      return addHazard(
        world,
        { kind: 'circle', x: worldX, y: worldY, r: attack.radius, t: attack.windup, damage: attack.damage, batter: attack.batter, owner: enemy, top: topOf(world, enemy), from: blowFrom(world, worldX, worldY), low: true, source: 'slam', big: true }
      ).total;
    },
  },
  beam: {
    far: (attack) => [attack.minRange, attack.range],
    straight: true,
    go(world: World, enemy: Enemy, attack) {
      const { follow } = seen.kind === 'player' ? attack as { follow?: number } : {}, past = follow ? attack.width : attack.range - seen.d;
      const hz = addHazard(world, { ...aimedAt(world, enemy, attack), ...beamLine(enemy, seen.x, seen.y, seen.kind, past, attack.mouth), w: attack.width, t: attack.windup * (world.mission.warns ?? 1), active: attack.time, dps: attack.dps, batter: batterOf(enemy, attack), source: 'beam',
        ...(follow ? { follow } : { runs: true, once: true }) });
      return hz.total + attack.time;
    },
  },
  barrage: {
    far: (attack) => [0, attack.range],
    until: (attack) => attack.delay + attack.count * attack.stagger,
    go(world: World, enemy: Enemy, attack) {
      const purse = purseOf(enemy.type);
      for (let index = 0; index < attack.count; index++) {
        const ang = world.rng.next() * TAU, radius = index === 0 ? 0 : world.rng.next() * attack.scatter;
        lob(world, enemy, seen.x + Math.cos(ang) * radius, seen.y + Math.sin(ang) * radius, attack.splash, attack.delay + index * attack.stagger, attack.damage, 'barrage', { purse });
      }
      return attack.cast;
    },
  },
  summon: {
    may: mayBreed,
    go(world: World, enemy: Enemy, attack, def: EnemyDef) {
      spawnRing(world, enemy, def, attack.count * world.swarm, attack.mix, null);
      return attack.cast;
    },
  },
};

/** What it has for those down there while it is on the mountain. */
const fromAbove = ({ beam, enrage }: EnemyDef<'massif'>) => ({ beam: { ...beam, range: beam.above }, enrage });

/** The first of its attacks `ids` that is ready and fits; its long arm goes for a mark of its own, not `but`, unless it sweeps the gate it stands at. True when it has begun one. */
function strikeOut(world: World, enemy: Enemy, def: EnemyDef, ids: string[], but?: Obstacle) {
  const cooldowns = enemy.cds!;
  for (const id of ids as AttackId[]) {
    const attack = BOSS_ATTACKS[id] as BossAttack<NonNullable<EnemyDef[AttackId]>>, otherAttack = def[id];
    if (!otherAttack || cooldowns[id] > 0 || world.time < (world.bossNext[id] ?? 0)) continue;
    const atGate = attack.may && (!attack.far || enemy.siege), mark = atGate ? null : drawMark(world, enemy, ...attack.far!(otherAttack), attack.straight, but);
    if (mark) lookAt(world, enemy, mark);
    else if (!atGate) cooldowns[id] = AI.cover.again;
    if (!mark && (!atGate || but || !seen.ok || !attack.may!(world, enemy, otherAttack))) continue;
    cooldowns[id] = otherAttack.cooldown * (isEnraged(enemy, def) ? def.enrage!.cooldownMult : 1);
    world.bossNext[id] = world.time + (AI.bossGap[id as keyof typeof AI.bossGap] ?? 0);
    const takes = attack.go(world, enemy, otherAttack, def);
    setState(enemy, id, takes);
    if (mark?.kind === 'player') claimPlayer(world, attack.until?.(otherAttack) ?? takes);
    enemy.turns = attack.far ? seen.t : null;
    return true;
  }
  return false;
}

/** It stands while it strikes, and turns to its mark. */
function stand(enemy: Enemy) {
  steer.speed = 0;
  if (!enemy.turns) return;
  steer.x = enemy.turns.x - enemy.x;
  steer.y = enemy.turns.y - enemy.y;
}

/** Beyond the border, on along its way. */
function marchIn(enemy: Enemy) {
  steer.speed = GIANT.way.pace * enemy.gait;
}

/** It has seen nobody yet and goes its way, over rock as over the ground. Moves the body itself: true. */
function stroll(enemy: Enemy, def: EnemyDef, dt: number) {
  const { way, pace } = enemy.prowl!, [[worldX, worldY]] = way, dx = worldX - enemy.x, dy = worldY - enemy.y, distance = Math.hypot(dx, dy) || 1, speed = def.speed * pace;
  turnToward(enemy, Math.atan2(dy, dx), def.turnRate! * dt);
  enemy.vx = (dx / distance) * speed;
  enemy.vy = (dy / distance) * speed;
  enemy.x += enemy.vx * dt;
  enemy.y += enemy.vy * dt;
  if (distance < 60) way.shift();
  return true;
}

/**
 * What it has come to burn down (e.burns: {x, y} and a beam) goes before everybody: it walks until the beam reaches, plants itself and fires at that again and again, `rest` s apart (`wait`: left of them; `shot`: the hazard of the last one),
 * for as long as it has e.burns. Between two of these shots its other weapons are for whoever else is in reach (marks.ts).
 */
function burnDown(world: World, enemy: Enemy, def: EnemyDef, dt: number) {
  const flame = enemy.burns!, { x: worldX, y: worldY, range, w: beamWidth, windup, time, rest, dps } = flame, dx = worldX - enemy.x, dy = worldY - enemy.y, distance = Math.hypot(dx, dy);
  steer.x = dx / distance;
  steer.y = dy / distance;
  steer.speed = enemy.state === 'move' && distance > range ? GIANT.way.pace * enemy.gait : 0;
  flame.wait -= dt;
  coolDown(enemy, dt);
  if (enemy.state !== 'move' && enemy.turns) stand(enemy);
  if (enemy.state === 'move' && flame.wait <= 0 && distance <= range && Math.abs(angleDiff(enemy.facing, Math.atan2(dy, dx))) < 0.08) {
    const { total } = flame.shot = addHazard(
      world,
      { ...beamLine(enemy, worldX, worldY, 'wall', 0, def.beam!.mouth), w: beamWidth, t: windup, active: time, dps, maul: def.beam!.maul, owner: enemy, up: 0, top: topOf(world, enemy), runs: true, once: true, source: 'beam' }
    );
    enemy.turns = null;
    setState(enemy, 'beam', total + time);
    world.events.emit('giantAims', { x: worldX, y: worldY, t: total });
  } else if (enemy.state !== 'move' && enemy.st <= 0) {
    if (!enemy.turns) flame.wait = rest;
    enemy.turns = null;
    setState(enemy, 'move');
  } else if (enemy.state === 'move' && flame.wait > AI.marks.spare && distance <= range) strikeOut(world, enemy, def, AI.marks.between, flame.wall);
}

/** Down the mountain it lay on and in through its valley: whatever of the player's side its beam reaches from up there it stands still for and fires at. */
function comeDown(world: World, enemy: Enemy, def: EnemyDef, dt: number) {
  coolDown(enemy, dt);
  if (enemy.state === 'move') return strikeOut(world, enemy, fromAbove(def as EnemyDef<'massif'>) as EnemyDef, ['beam']) ? undefined : stroll(enemy, def, dt);
  stand(enemy);
  if (enemy.st <= 0) setState(enemy, 'move');
}

/** Through the hole in the wall it has been shown, whomever it is after, and without a stop: it holds up nobody behind it (director/holdout.ts). */
function takeHole({ x: ex, y: ey, through }: Enemy) {
  const { x: worldX, y: worldY } = through!;
  const distance = Math.hypot(worldX - ex, worldY - ey) || 1;
  steer.x = (worldX - ex) / distance;
  steer.y = (worldY - ey) / distance;
  steer.speed = 1;
}

function coolDown(enemy: Enemy, dt: number) {
  for (const key in enemy.cds) enemy.cds[key] -= dt * enemy.slow;
}

/** The colossus and the giant: they go for a gate that is held or the player, and use whichever attack is ready and fits. */
export function boss(world: World, enemy: Enemy, def: EnemyDef, dt: number) {
  if (enemy.abroad && enemy.prowl) return comeDown(world, enemy, def, dt);
  if (enemy.abroad && enemy.state === 'move') return marchIn(enemy);
  if (enemy.burns) return burnDown(world, enemy, def, dt);
  if (enemy.prowl && !enemy.abroad) return stroll(enemy, def, dt);
  coolDown(enemy, dt);
  if (enemy.state !== 'move') {
    enemy.headway = null;
    stand(enemy);
    if (enemy.st <= 0) setState(enemy, 'move');
    return;
  }
  if (enemy.through) return takeHole(enemy);
  goFor(world, enemy, def);
  strikeOut(world, enemy, def, Object.keys(BOSS_ATTACKS));
}

// 산괴: strides in from beyond the border, takes on the gate of a line that is held and otherwise the player, and reels each time a slab of
// its hull breaks away. Its strikes from afar are fired apart from its body (volleys.ts).

const { slabs: SLABS } = GIANT;

/** Slabs it has lost at this share of its hull. */
const lostAt = (share: number) => SLABS.at.filter((otherShare) => share <= otherShare).length;

/** A slab breaks away: whatever it was about to do ends there, and a pack pours out of its flank. Emits `giantHurt {x, y, enemy, slabs (lost so far), left}`. */
function reel(world: World, enemy: Enemy, lost: number) {
  enemy.slabs = lost;
  cancelHazards(world, enemy);
  setState(enemy, 'stagger', SLABS.stagger);
  world.events.emit('giantHurt', { x: enemy.x, y: enemy.y, enemy: enemy.type, slabs: lost, left: SLABS.at.length - lost });
  pour(world, enemy, ENEMIES[enemy.type], handful(world, SLABS.pack.n[lost - 1], SLABS.pack.mix), SLABS.pack.mix);
}

export function giant(world: World, enemy: Enemy, def: EnemyDef, dt: number) {
  const lost = lostAt(enemy.hp / enemy.maxHp);
  if (lost > enemy.slabs) reel(world, enemy, lost);
  boss(world, enemy, def, dt);
}
