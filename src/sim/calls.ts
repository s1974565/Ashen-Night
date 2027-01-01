import type { Pair, Position, SalvoDef, FieldDef, Input, Player, ThrownBeacon, Enemy, Call, Delivery, Beacon, Field, Strike, World } from './types.ts';
import type { StrikeByKind } from '../config/index.ts';
import type { Point } from '../core/math.ts';
// Called-in support: direction-code entry, thrown beacons, salvos, areas and drop pods (what they bring lives in sentries.ts,
// supply.ts, wing.ts and allies.ts; where and when the rounds of a salvo land in salvo.ts).
import { ASHPALL, CONTROLS, OWN_FIRE, STRIKES, STRIKE_RULES, PLAYER, ENEMIES, EXPLOSION } from '../config/index.ts';
import { clamp, dist2, lerp, norm } from '../core/math.ts';
import { blowShell, burnOurs, explode, blastObstacles } from './combat.ts';
import { hitResidents } from './residents.ts';
import { isDeadly } from './marks.ts';
import { setPlatform } from './platforms.ts';
import { addStation } from './supply.ts';
import { isJet, isSalvo, jetLead, jetRun, landsAt, passStarts, planSalvo, salvoSpan } from './salvo.ts';
import { hullTop } from './hull.ts';
import { clearOfShields, shieldEntry, shieldOver, shieldTop, wearShields } from './shields.ts';
import { callWing } from './wing.ts';
import { bombard, untilFirstShell } from './fleet.ts';
import { planeTop } from './planes.ts';
import { aimsFrom, barrier } from './places.ts';
import { covered, forEnemiesIn, preyOf, seeksPrey, stillPrey } from './strikes/prey.ts';
import { barredTo, endOf, inPods, roundEnd } from './reach.ts';
import { burstOnRoof } from './roof.ts';
import { byGuns, comeClear, expectFire, orderDrop, orderFire, untilThere } from './gunnery.ts';
import { dropAsk, mayThrow, spare, spareAll } from './ward.ts';
import { blastPeople } from './people.ts';
import { dropPod, updatePods } from './strikes/pods.ts';
import { hasSpare, spendMech } from './mechcall.ts';
import { heightAt } from './terrain.ts';

const BEACON = PLAYER.beacon;

/** Fresh code-entry state for a night with the chosen loadout. */
export function createCallState(loadout: readonly string[]): Call {
  return { entered: [], entryT: 0, ready: null, loadout: [...loadout], cooldowns: {}, failFlash: 0, ask: null, spentT: 0 };
}

/** Is a pilot on foot with no mech on its way or waiting for them? */
export const mechLost = ({ player, mechPending }: World) => player.mode === 'pilot' && !mechPending;
/** May they call one? At once, as long as there are any in reserve. */
export const mechWanted = (world: World) => mechLost(world) && hasSpare(world);

/** Is the fleet in place and waits for the beacon that starts its bombardment? That is thrown once: then the fleet goes on by itself. */
const fleetWaits = ({ fleet }: World) => !!fleet?.firing && !fleet.called;

/** The strikes the player has with them, and what the battle offers beside these: a new mech for a pilot, and the fleet's bombardment. */
export function heldStrikes(world: World) {
  const ids = [...world.call.loadout];
  if (mechWanted(world)) ids.push('mechdrop');
  if (fleetWaits(world)) ids.push('armada');
  return ids;
}

/** Is a strike closed for now? While the fleet waits, all are but its own and a new mech: nobody is to hold out with their own strikes instead. */
export const isClosed = (world: World, id: string) => fleetWaits(world) && !STRIKES[id].special;

/** Strikes the player can enter right now. */
export const availableStrikes = (world: World) => heldStrikes(world).filter((id) => !isClosed(world, id));

/** Take a share off everything still cooling down; returns how many seconds that saved in all. */
export function quicken(world: World, share: number) {
  const cds = world.call.cooldowns;
  let saved = 0;
  for (const id in cds) {
    saved += cds[id] * share;
    cds[id] *= 1 - share;
  }
  return Math.round(saved);
}

/** Seconds until a strike can be called again. */
export function strikeCooldown(world: World, id: string) {
  return world.call.cooldowns[id] || 0;
}

/** Feed direction presses; throw an armed strike, cancel it or a code that is part-entered. */
export function updateCallInput(world: World, input: Input, dt: number) {
  const call = world.call;
  call.failFlash = Math.max(0, call.failFlash - dt);
  for (const id in call.cooldowns) call.cooldowns[id] = Math.max(0, call.cooldowns[id] - dt);
  call.entryT = Math.max(0, call.entryT - dt);
  if (!call.entryT) call.entered.length = 0;
  if (call.ready && isClosed(world, call.ready)) putAway(world, call);
  call.spentT = input.fire && !input.firePressed ? Math.max(0, call.spentT - dt) : 0;
  if (!call.ready) enterCodes(world, call, input.codes);
  if (call.ready) {
    const ax = input.tx ?? input.ax, ay = input.ty ?? input.ay, spot = beaconSpot(world, ax, ay);
    expectFire(world, world.arsenal[call.ready], spot.x, spot.y);
    if (input.throwPressed) throwBeacon(world, ax, ay);
  }
  if (input.cancel && (call.ready || call.entered.length)) putAway(world, call);
}

/** Nothing is in hand any more, neither a strike nor the begin of a code, and none has to wait for it. */
function putAway(world: World, call: Call) {
  dropAsk(world, true);
  call.ready = null;
  call.entered.length = 0;
  world.events.emit('codeCancel', {});
}

/** Strikes ready to be called whose code begins with the entered arrows. */
function matchingStrikes(world: World) {
  return availableStrikes(world).filter((id) => strikeCooldown(world, id) <= 0 && world.call.entered.every((distance, index) => STRIKES[id].code[index] === distance));
}

function enterCodes(world: World, call: Call, codes: string[]) {
  const { patience, retry, failFlash } = STRIKE_RULES.entry;
  for (const dir of codes) {
    call.entered.push(dir);
    call.entryT = patience;
    const matches = matchingStrikes(world);
    if (!matches.length) {
      call.failFlash = failFlash;
      world.events.emit('codeFail', {});
      // the wrong arrow may already be the first one of the next try
      call.entered = [dir];
      call.entryT = retry;
      if (!matchingStrikes(world).length) call.entered.length = 0;
      continue;
    }
    const done = matches.find((id) => STRIKES[id].code.length === call.entered.length);
    world.events.emit('codeKey', { dir, step: call.entered.length });
    if (done) {
      call.ready = done;
      call.entered.length = 0;
      world.events.emit('codeOk', { id: done });
      return;
    }
  }
}

/** The point a beacon is thrown at: `hit`, the ground under the crosshair, or where it meets none as far out along `angle` as a beacon flies. */
export const throwPoint = ({ x, y }: Point, angle: number, hit: Point | null) => hit ?? { x: x + Math.cos(angle) * CONTROLS.throwFallback, y: y + Math.sin(angle) * CONTROLS.throwFallback };

/** Where a throw from p by (dx, dy) ends when nothing may land in a shield: before the one it would end in. */
function besideShields(world: World, player: Player, dx: number, dy: number) {
  const at = shieldEntry(world, player.x, player.y, -Infinity, dx, dy, 0)?.at ?? 1;
  return clearOfShields(world, player.x + dx * at, player.y + dy * at);
}

/** Where the armed beacon thrown at (ax, ay) comes down, within reach and inside the arena, and how far that is: {x, y, d}. */
export function beaconSpot(world: World, ax: number, ay: number) {
  const player = world.player, margin = STRIKE_RULES.edgeMargin, [nx, ny] = norm(ax - player.x, ay - player.y);
  const far = Math.min(BEACON.range, Math.hypot(ax - player.x, ay - player.y));
  const ready = world.call.ready, def = ready && STRIKES[ready], north = world.frontier !== null && def && inPods(def) ? world.frontier + margin : margin; // nobody sets anything down behind a wall that the swarm still holds
  const [tx, ty] = ready && isDeadly(ready) ? [player.x + nx * far, player.y + ny * far] : besideShields(world, player, nx * far, ny * far); // what kills may fall on the shield of a base, the others land beside it
  const x = clamp(tx, margin, world.arena.w - margin), y = clamp(ty, north, world.arena.h - margin);
  return { x, y, d: Math.hypot(x - player.x, y - player.y) };
}

/** A beacon in the air: one step along its arc. */
function flyBeacon(world: World, beacon: ThrownBeacon) {
  const progress = Math.min(1, beacon.t / beacon.flight), { map } = world;
  beacon.x = lerp(beacon.sx, beacon.tx, progress);
  beacon.y = lerp(beacon.sy, beacon.ty, progress);
  beacon.z = Math.max(0, lerp(
    beacon.from, heightAt(map, beacon.tx, beacon.ty) + shieldTop(world, beacon.tx, beacon.ty), progress
  ) + 4 * beacon.apex * progress * (1 - progress) - heightAt(map, beacon.x, beacon.y));
  expectFire(world, world.arsenal[beacon.id], beacon.tx, beacon.ty);
  if (progress >= 1) landBeacon(world, beacon);
}

/** The countdown includes the wait known at the throw, then any time the ship still needs to bear or move clear. */
function fromShip(world: World, beacon: Pick<Beacon, 'x' | 'y' | 'dirX' | 'dirY' | 'late'>, def: World['arsenal'][string]) {
  const delay = def.delay + (beacon.late ?? 0);
  if (def.jet || def.kind === 'wing' || def.kind === 'armada') return delay;
  comeClear(world, def, beacon, beacon.dirX, beacon.dirY);
  if (byGuns(def)) return delay + orderFire(world, def, beacon.x, beacon.y, delay);
  return delay + orderDrop(world, def, beacon.x, beacon.y, delay);
}

/** A beacon is down and counts from now on; b.delay: the seconds from here to its strike, with those that the ship's guns need to bear on it or its hangar to open. */
type RewardBeacon = Omit<Extract<Beacon, { free: true }>, 'timer' | 'delay'>;

function landBeacon(world: World, beacon: ThrownBeacon | RewardBeacon) {
  const def = world.arsenal[beacon.id];
  beacon.landed = true;
  if (isJet(def)) beacon.top ??= planeTop(world, def, beacon, beacon.dirX, beacon.dirY);
  const delay = fromShip(world, beacon, def);
  if (beacon.free) world.beacons.push(Object.assign(beacon, { delay, timer: delay }));
  else beacon.timer = beacon.delay = delay;
  world.events.emit(
    'beacon',
    { id: beacon.id, x: beacon.x, y: beacon.y, dirX: beacon.dirX, dirY: beacon.dirY, top: beacon.top, delay, flight: beacon.flight ?? 0, ...(beacon.free && { free: true }) }
  );
}

function throwBeacon(world: World, ax: number, ay: number) {
  const player = world.player;
  const id = world.call.ready;
  if (!id || player.mode === 'dropping') return;
  const def = world.arsenal[id];
  const [nx, ny] = norm(ax - player.x, ay - player.y), { x: tx, y: ty, d: distance } = beaconSpot(world, ax, ay);
  if (!mayThrow(world, id, { x: tx, y: ty }, nx || 1, ny)) return; // it stays armed (ward.ts)
  const way: {
    tx: number; ty: number; flight: number; dirX: number; dirY: number; late?: number; top?: number
  } = { tx, ty, dirX: nx || 1, dirY: ny, flight: Math.max(BEACON.minFlight, distance / BEACON.speed) };
  const target = { x: tx, y: ty, dirX: way.dirX, dirY: way.dirY };
  if (isJet(def)) way.top = planeTop(world, def, target, way.dirX, way.dirY);
  else if (def.kind !== 'armada') comeClear(world, def, target, way.dirX, way.dirY); // it is on its way while the beacon still flies
  // The ash holds the order, leaving the throw and every pass at normal speed.
  way.late = world.map.pall ? ASHPALL.callExtra * (way.flight + def.delay) : 0;
  // Planes need the hangar at launch, escorts only when the countdown ends.
  if (def.jet) way.late += untilThere(world, way.late);
  else if (def.kind === 'wing') way.late += untilThere(world, way.late + way.flight + def.delay);
  world.call.ready = null;
  world.call.spentT = STRIKE_RULES.spent;
  world.call.cooldowns[id] = def.cooldown * world.cooldownMult;
  world.stats.strikesCalled++;
  const muzzle = PLAYER.muzzle[player.mode];
  world.beacons.push({ id, x: player.x, y: player.y, z: player.z + muzzle, ...way, own: true, landed: false, timer: def.delay, delay: def.delay, t: 0,
    sx: player.x, sy: player.y, from: heightAt(world.map, player.x, player.y) + player.z + muzzle, apex: clamp(distance * BEACON.rise, ...BEACON.apex) });
  if (id === 'mechdrop') {
    spendMech(world);
    world.mechPending = true;
  }
  if (id === 'armada' && world.fleet) world.fleet.called = true;
  world.events.emit('throw', { id, x: player.x, y: player.y, ...way });
}

/**
 * A strike the player did not pay for (a side objective's reward): its beacon is already down at (x, y) and counts down
 * as usual; no cooldown, no code, and it does not hurt the player's side in full (OWN_FIRE). brings: of a squad that is not the
 * player's own {force, pods, mode (how its machines behave), returned, guard (sim/allies.ts), ship: which of the fleet drops it (1, 2)}; of turrets {guns: [which of TURRETS]}: they carry the usual ammunition and do not count among those called. Emits `beacon` with `free: true`.
 */
export function launchStrike(world: World, id: string, x: number, y: number, dirX = 1, dirY = 0, brings: Delivery | null = null) {
  landBeacon(world, { id, x, y, tx: x, ty: y, dirX, dirY, landed: true, t: 0, free: true, brings });
}

/** Beacons fly, land, count down, then become strikes. */
export function updateBeacons(world: World, dt: number) {
  const keep = [];
  for (const beacon of world.beacons) {
    if (beacon.id === 'mechdrop' && world.player.mode === 'dropping') continue; // a reinforcement is on its way instead
    beacon.t += dt;
    if (!beacon.landed) {
      flyBeacon(world, beacon);
      keep.push(beacon);
      continue;
    }
    const def = world.arsenal[beacon.id], remaining = beacon.timer - dt;
    beacon.timer = Math.abs(remaining) < 1e-9 ? 0 : remaining;
    if (def.kind === 'sentry' || def.kind === 'squad') {
      if (updatePods(world, beacon, def)) keep.push(beacon);
      continue;
    }
    if (isSalvo(def)) {
      const salvo = beacon.salvo ??= prepareSalvo(world, beacon, def);
      salvo.t = -beacon.timer;
      if (beacon.timer > 0) {
        sendJets(world, salvo);
        keep.push(beacon);
      } else {
        if (def.kind === 'fire') salvo.pools = startField(world, beacon, def).pools = [];
        world.strikes.push(salvo);
      }
      continue;
    }
    if (seeksPrey(def)) lookOut(world, beacon, def, aimsFrom(world, def, beacon));
    if (beacon.timer > 0 || beginStrike(world, beacon, def)) keep.push(beacon);
  }
  world.beacons = keep;
}

/** It stays on its prey for as long as a beam from there gets at it, and looks for another one near its beacon after that. */
const lookOut = (world: World, beacon: Beacon, def: StrikeByKind['lance' | 'rail'], from?: Position) => { beacon.prey = stillPrey(world, beacon.prey, from) ?? preyOf(world, beacon, def, from); };

/** Nothing is left that it could hit: whoever threw it can call it again at once, unless a part of it has come. */
function callOff(world: World, beacon: Beacon) {
  if (!beacon.own || beacon.fired) return;
  world.call.cooldowns[beacon.id] = 0;
  world.stats.strikesCalled--;
  world.events.emit('strikeDenied', { id: beacon.id, x: beacon.x, y: beacon.y, share: 1, why: barrier(world) });
}

/** A canister that meets the roof bursts there, and nothing comes of it below. */
function stoppedOnWay(world: World, beacon: Beacon, def: StrikeByKind['emp']) {
  const { x, y, stopped } = endOf(world, world.ship, 'canister', beacon.x, beacon.y);
  if (stopped) burstOnRoof(world, beacon.id, x, y, def.radius * 0.5);
  return stopped;
}

/** A single timeline relative to first impact. The beacon hands it to updateStrikes on the impact tick. */
function prepareSalvo(world: World, beacon: Beacon, def: SalvoDef): Strike {
  const points = spareAll(world, planSalvo(world.rng, beacon, def));
  const passes = isJet(def) ? passStarts(def).map(after => after - jetLead(def)) : [];
  return {
    id: beacon.id, own: beacon.own, def, x: beacon.x, y: beacon.y, dirX: beacon.dirX, dirY: beacon.dirY,
    top: beacon.top, points, t: 0, n: 0, jets: 0, passes,
  };
}

function startField(world: World, beacon: Pick<Beacon, 'id' | 'own' | 'x' | 'y'>, def: FieldDef) {
  const field: Field = { id: beacon.id, own: beacon.own, def, x: beacon.x, y: beacon.y, t: 0 };
  world.fields.push(field);
  world.events.emit('field', { id: beacon.id, x: beacon.x, y: beacon.y });
  return field;
}

/** The beam comes down on what its beacon has picked, on the beacon itself without that. */
function startLance(world: World, beacon: Beacon, def: StrikeByKind['lance']) {
  const at = beacon.prey ?? beacon, [x, y] = spare(world, at.x, at.y, def.radius);
  startField(world, { id: beacon.id, own: beacon.own, x, y }, def).prey = beacon.prey;
}

type InstantStrike = Exclude<World['arsenal'][string], SalvoDef | StrikeByKind['squad' | 'sentry']>;

/** Only the rail gun keeps its beacon between shots. */
function beginStrike(world: World, beacon: Beacon, def: InstantStrike) {
  switch (def.kind) {
    case 'rail':
      return fireRail(world, beacon, def);
    case 'lance':
      return startLance(world, beacon, def);
    case 'emp':
      if (stoppedOnWay(world, beacon, def)) return;
      startField(world, beacon, def);
      world.events.emit('emp', { id: beacon.id, x: beacon.x, y: beacon.y, r: def.radius });
      return;
    case 'wing':
      callWing(world, def, beacon);
      return;
    case 'resupply':
      addStation(world, def, ...dropPod(world, beacon, def));
      return;
    case 'armada':
      bombard(world, beacon.x, beacon.y, beacon.dirX, beacon.dirY);
      return;
    case 'mechdrop': {
      const [x, y] = dropPod(world, beacon, def, true);
      setPlatform(world, x, y, world.player.aim);
      if (world.player.mode !== 'dropping') world.pickups.push({ kind: 'mech', x, y, life: Infinity, def });
    }
  }
}

/** Follow the target, then its last known position. Never fire through the roof. */
function fireRail(world: World, beacon: Beacon, def: StrikeByKind['rail']) {
  const shotIndex = beacon.fired ?? 0;
  if (beacon.timer + shotIndex * def.gap > 0) return true;
  lookOut(world, beacon, def, world.ship);
  if (beacon.prey) beacon.spot = { x: beacon.prey.x, y: beacon.prey.y, h: ENEMIES[beacon.prey.type].height, r: ENEMIES[beacon.prey.type].radius };
  const at = [beacon.spot, beacon].find((spot) => spot && !barredTo(world, spot.x, spot.y));
  if (!at) return callOff(world, beacon);
  const { h: targetHeight = 0, r: targetRadius = 0 } = at, [x, y] = spare(world, at.x, at.y), lift = hullTop(world, x, y);
  beacon.fired = shotIndex + 1;
  world.events.emit('rail', { id: beacon.id, x, y, n: shotIndex, h: targetHeight, r: targetRadius });
  explode(
    world, x, y, def.radius, def.damage,
    { ap: def.ap, blast: def.blast, apBlast: def.apBlast, own: beacon.own, friendly: true, knock: STRIKE_RULES.railKnock, fall: def.fall, size: def.size, source: beacon.id, wear: 1, lift }
  );
  return beacon.fired < def.shots;
}

/** The planes of a strike set out on their passes one after another. */
function sendJets(world: World, strike: Strike) {
  const { def, top, passes } = strike;
  if (!isJet(def) || top === undefined) return;
  while (strike.jets < passes.length && strike.t >= passes[strike.jets]) {
    world.events.emit('jet', { id: strike.id, pass: strike.jets, top, ...jetRun(strike, def) });
    strike.jets++;
  }
}

/** Time to the first arrival, then time left in a staggered drop or volley. */
function beaconTime(beacon: Beacon, def: World['arsenal'][string]) {
  const { timer } = beacon;
  if (def.kind === 'wing') return timer + STRIKE_RULES.wing.arrive;
  if (def.kind === 'armada') return timer + untilFirstShell();
  if (timer > 0) return timer;
  if (def.kind === 'rail') return timer + (def.shots - 1) * def.gap;
  return timer + (beacon.pods?.at(-1)?.after ?? 0);
}

export function callsUnderWay(world: World) {
  const list = [];
  for (const beacon of world.beacons) if (beacon.landed && !beacon.brings) {
    const { id, x, y } = beacon, def = world.arsenal[id];
    list.push({ id, def, x, y, left: beaconTime(beacon, def), coming: beacon.timer > 0 });
  }
  for (const wing of world.wings) if (!wing.up && !wing.gone) {
    const left = STRIKE_RULES.wing.arrive - wing.craft[0].t;
    list.push({ id: 'wing', def: wing.def, ...wing.beacon, left, coming: true });
  }
  const call = world.fleet?.call;
  if (call) {
    const left = untilFirstShell(call);
    if (left > 0) list.push({ id: 'armada', def: world.arsenal.armada, x: call.x, y: call.y, left, coming: true });
  }
  for (const { id, def, x, y, dirX, dirY, t: elapsed, pools } of world.strikes) {
    if (pools) continue; // its field stands for it
    const half = (def.length ?? 0) / 2; // the middle of what it covers
    list.push({ id, def, x: x + dirX * half, y: y + dirY * half, left: Math.max(0, salvoSpan(def) - elapsed), coming: false });
  }
  for (const { id, def, x, y, t: elapsed } of world.fields) list.push({ id, def, x, y, left: Math.max(0, def.life - elapsed), coming: false });
  return list;
}

/** Ongoing salvos: shells, bombs and gun runs landing over time. */
export function updateStrikes(world: World, dt: number) {
  const keep = [];
  for (const strike of world.strikes) {
    const { def, points } = strike;
    if (strike.n > 0) strike.t += dt; // the beacon advanced the impact tick
    sendJets(world, strike);
    while (strike.n < points.length && strike.t >= landsAt(def, strike.n)) {
      const [px, py] = points[strike.n], { x, y, lift, stopped } = roundEnd(world, strike, px, py);
      strike.n++;
      if (def.kind === 'strafe') world.events.emit('strafe', { id: strike.id, x, y, lift });
      if (stopped === 'roof') {
        burstOnRoof(world, strike.id, x, y, def.size ?? def.splash);
        continue;
      }
      explode(
        world, x, y, def.splash, def.damage,
        { ap: def.ap, blast: def.blast, apBlast: def.apBlast, own: strike.own, friendly: true, friendlyFrac: def.friendlyFrac, knock: STRIKE_RULES.salvoKnock, fall: def.fall, size: def.size, source: strike.id, lift }
      );
      strike.pools?.push([x, y]);
    }
    if (strike.n < points.length) keep.push(strike);
  }
  world.strikes = keep;
}

function affectEnemy(world: World, enemy: Enemy, def: FieldDef, dt: number, pools?: Pair[]) {
  if (enemy.sheltered) return;
  if (def.kind === 'emp') {
    // Everything slows down and its shell gives. What is rooted stands dead, what flies falls.
    const { static: rooted, flying } = ENEMIES[enemy.type];
    if (flying) blowShell(world, enemy, def.ap, def.damage);
    else if (rooted) enemy.stun = Math.max(enemy.stun, STRIKE_RULES.stunRefresh);
    enemy.slow = Math.min(enemy.slow, def.slow);
    enemy.bare = STRIKE_RULES.bare.time;
    return;
  }
  if (def.kind === 'fire' && pools) {
    const reach = def.splash + ENEMIES[enemy.type].radius * EXPLOSION.body;
    if (!pools.some(([x, y]) => dist2(x, y, enemy.x, enemy.y) < reach ** 2)) return;
  }
  blowShell(world, enemy, def.apBlast ?? def.ap, def.dps * dt);
}

const crossed = (elapsed: number, dt: number, period: number) => Math.floor(elapsed / period) !== Math.floor((elapsed - dt) / period);

/** Persistent areas: fire, EMP, the orbital lance. */
export function updateFields(world: World, dt: number, input: Input) {
  const keep = [];
  for (const field of world.fields) {
    field.t += dt;
    const def = field.def;
    if (def.kind === 'lance') moveLance(world, field, def, dt, input);
    if (def.kind === 'lance' && barredTo(world, field.x, field.y)) { // it burns on what is in its way, and nothing behind that
      const { x, y, stopped } = endOf(world, world.ship, 'beam', field.x, field.y);
      if (stopped === 'roof' && crossed(field.t, dt, STRIKE_RULES.allyTick)) burstOnRoof(world, field.id, x, y, def.radius);
      if (field.t < def.life) keep.push(field);
      else world.events.emit('fieldEnd', { id: field.id, x: field.x, y: field.y });
      continue;
    }
    forEnemiesIn(world, field.x, field.y, def.radius, (enemy) => affectEnemy(world, enemy, def, dt, field.pools));
    const places: Pair[] = field.pools ?? [[field.x, field.y]];
    const wide = def.kind === 'fire' && field.pools ? def.splash : def.radius;
    if (def.dps) wearShields(world, places, wide, def.dps * dt * (def.wear ?? 1));
    if (def.dps && crossed(field.t, dt, STRIKE_RULES.allyTick)) {
      if (field.own) burnOurs(world, places, wide, def.dps * STRIKE_RULES.allyTick);
      for (const [x, y] of places) {
        blastPeople(world, x, y, wide, true);
        hitResidents(world, x, y, wide, 'strike');
      }
      if (def.wreck && places.length) blastObstacles(world, field.x, field.y, def.radius, def.dps * STRIKE_RULES.allyTick * def.wreck, field.id, { own: field.own, spareFuel: !field.own });
    }
    if (field.t < def.life) keep.push(field);
    else world.events.emit('fieldEnd', { id: field.id, x: field.x, y: field.y });
  }
  world.fields = keep;
}

/** Going after a machine by itself, the lance turns aside before the player and passes round them; they have to walk into it, or lay it on themselves, to be burnt. */
function roundPlayer({ player }: World, field: Field, { radius }: FieldDef, x: number, y: number): Pair {
  const least = radius + player.radius + OWN_FIRE.round, dx = field.x - player.x, dy = field.y - player.y, distance = Math.hypot(dx, dy) || 1;
  if (Math.hypot(x - player.x, y - player.y) >= Math.min(least, distance)) return [x, y];
  const step = Math.hypot(x - field.x, y - field.y), side = dx * (y - field.y) - dy * (x - field.x) < 0 ? -1 : 1;
  return [field.x - (dy / distance) * side * step, field.y + (dx / distance) * side * step];
}

/**
 * The lance sweeps over the ground at a fixed speed and scorches it: it stays on the machine it has picked until that falls or is covered,
 * then goes for the biggest within reach of where it stands; with none there it follows the crosshair.
 */
function moveLance(world: World, field: Field, def: StrikeByKind['lance'], dt: number, input: Input) {
  if (!field.prey || field.prey.dead || covered(world, field.prey, world.ship)) field.prey = preyOf(world, field, def, world.ship);
  if (field.prey || input) {
    const { x: ax, y: ay } = field.prey ?? { x: input.tx ?? input.ax, y: input.ty ?? input.ay };
    const distance = Math.hypot(ax - field.x, ay - field.y);
    if (distance > 1e-6) {
      const step = Math.min(distance, def.follow * dt) / distance, on: Pair = [field.x + (ax - field.x) * step, field.y + (ay - field.y) * step];
      const next = spare(world, ...(field.prey ? roundPlayer(world, field, def, ...on) : on), def.radius);
      if (!barredTo(world, ...next) || !barredTo(world, ax, ay)) [field.x, field.y] = next; // where the roof or a slope begins it halts, unless what it is after lies in the open beyond
    }
  }
  if (crossed(field.t, dt, STRIKE_RULES.scorchEvery) && !shieldOver(world, field.x, field.y) && !barredTo(world, field.x, field.y)) world.decals.push({ x: field.x, y: field.y, r: def.radius * 0.6 });
}
