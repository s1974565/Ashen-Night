// Called-in support: direction-code entry, thrown beacons, salvos, areas and drop pods (what they bring lives in sentries.js,
// supply.js, wing.js and allies.js; where and when the rounds of a salvo land in salvo.js).
import { CONTROLS, OWN_FIRE, STRIKES, STRIKE_RULES, TURRETS, PLAYER, ENEMIES, EXPLOSION } from '../config/index.js';
import { TAU, clamp, dist2, lerp, norm } from '../core/math.js';
import { blowShell, burnOurs, explode, blastObstacles } from './combat.js';
import { hitResidents } from './residents.js';
import { isDeadly } from './marks.js';
import { spawnAlly } from './allies.js';
import { calledForce } from './squad/room.js';
import { addSentry, callSentry } from './sentries.js';
import { setPlatform } from './platforms.js';
import { addStation } from './supply.js';
import { jetRun, landsAt, passStarts, planSalvo, salvoCount, salvoSpan } from './salvo.js';
import { hullTop } from './hull.js';
import { clearOfShields, shieldEntry, shieldOver, shieldTop, wearShields } from './shields.js';
import { callWing } from './wing.js';
import { bombard } from './fleet.js';
import { planeTop } from './planes.js';
import { aimsFrom, barrier } from './places.js';
import { covered, forEnemiesIn, preyOf, stillPrey } from './prey.js';
import { barredTo, endOf, inPods, roundEnd, wayOf } from './reach.js';
import { burstOnRoof } from './roof.js';
import { byGuns, comeClear, expectFire, orderDrop, orderFire, untilThere } from './gunnery.js';
import { dropAsk, mayThrow, spare, spareAll } from './ward.js';
import { blastPeople } from './people.js';
import { podSite, turretSites } from './podsites.js';
import { hasSpare, spendMech } from './mechcall.js';
import { heightAt } from './terrain.js';

const B = PLAYER.beacon;

/** Fresh code-entry state for a night with the chosen loadout. */
export function createCallState(loadout) {
  return { entered: [], entryT: 0, ready: null, loadout: [...loadout], cooldowns: {}, failFlash: 0, ask: null, spentT: 0 };
}

/** Is a pilot on foot with no mech on its way or waiting for them? */
export const mechLost = ({ player: p, mechPending }) => p.mode === 'pilot' && !mechPending;
/** May they call one? At once, as long as there are any in reserve. */
export const mechWanted = (world) => mechLost(world) && hasSpare(world);

/** Is the fleet in place and waits for the beacon that starts its bombardment? That is thrown once: then the fleet goes on by itself. */
const fleetWaits = ({ fleet }) => !!fleet?.firing && !fleet.called;

/** The strikes the player has with them, and what the battle offers beside these: a new mech for a pilot, and the fleet's bombardment. */
export function heldStrikes(world) {
  const ids = [...world.call.loadout];
  if (mechWanted(world)) ids.push('mechdrop');
  if (fleetWaits(world)) ids.push('armada');
  return ids;
}

/** Is a strike closed for now? While the fleet waits, all are but its own and a new mech: nobody is to hold out with their own strikes instead. */
export const isClosed = (world, id) => fleetWaits(world) && !STRIKES[id].special;

/** Strikes the player can enter right now. */
export const availableStrikes = (world) => heldStrikes(world).filter((id) => !isClosed(world, id));

/** Take a share off everything still cooling down; returns how many seconds that saved in all. */
export function quicken(world, share) {
  const cds = world.call.cooldowns;
  let saved = 0;
  for (const id in cds) {
    saved += cds[id] * share;
    cds[id] *= 1 - share;
  }
  return Math.round(saved);
}

/** Seconds until a strike can be called again. */
export function strikeCooldown(world, id) {
  return world.call.cooldowns[id] || 0;
}

/** Feed direction presses; throw an armed strike, cancel it or a code that is part-entered. */
export function updateCallInput(world, input, dt) {
  const c = world.call;
  c.failFlash = Math.max(0, c.failFlash - dt);
  for (const id in c.cooldowns) c.cooldowns[id] = Math.max(0, c.cooldowns[id] - dt);
  c.entryT = Math.max(0, c.entryT - dt);
  if (!c.entryT) c.entered.length = 0;
  if (c.ready && isClosed(world, c.ready)) putAway(world, c);
  c.spentT = input.fire && !input.firePressed ? Math.max(0, c.spentT - dt) : 0;
  if (!c.ready) enterCodes(world, c, input.codes);
  if (c.ready) {
    const ax = input.tx ?? input.ax, ay = input.ty ?? input.ay, spot = beaconSpot(world, ax, ay);
    expectFire(world, world.arsenal[c.ready], spot.x, spot.y);
    if (input.throwPressed) throwBeacon(world, ax, ay);
  }
  if (input.cancel && (c.ready || c.entered.length)) putAway(world, c);
}

/** Nothing is in hand any more, neither a strike nor the begin of a code, and none has to wait for it. */
function putAway(world, c) {
  dropAsk(world, true);
  c.ready = null;
  c.entered.length = 0;
  world.events.emit('codeCancel', {});
}

/** Strikes ready to be called whose code begins with the entered arrows. */
function matchingStrikes(world) {
  return availableStrikes(world).filter((id) => strikeCooldown(world, id) <= 0 && world.call.entered.every((d, i) => STRIKES[id].code[i] === d));
}

function enterCodes(world, c, codes) {
  const { patience, retry, failFlash } = STRIKE_RULES.entry;
  for (const dir of codes) {
    c.entered.push(dir);
    c.entryT = patience;
    const matches = matchingStrikes(world);
    if (!matches.length) {
      c.failFlash = failFlash;
      world.events.emit('codeFail', {});
      // the wrong arrow may already be the first one of the next try
      c.entered = [dir];
      c.entryT = retry;
      if (!matchingStrikes(world).length) c.entered.length = 0;
      continue;
    }
    const done = matches.find((id) => STRIKES[id].code.length === c.entered.length);
    world.events.emit('codeKey', { dir, step: c.entered.length });
    if (done) {
      c.ready = done;
      c.entered.length = 0;
      world.events.emit('codeOk', { id: done });
      return;
    }
  }
}

/** The point a beacon is thrown at: `hit`, the ground under the crosshair, or where it meets none as far out along `angle` as a beacon flies. */
export const throwPoint = ({ x, y }, angle, hit) => hit ?? { x: x + Math.cos(angle) * CONTROLS.throwFallback, y: y + Math.sin(angle) * CONTROLS.throwFallback };

/** Where a throw from p by (dx, dy) ends when nothing may land in a shield: before the one it would end in. */
function besideShields(world, p, dx, dy) {
  const at = shieldEntry(world, p.x, p.y, -Infinity, dx, dy, 0)?.at ?? 1;
  return clearOfShields(world, p.x + dx * at, p.y + dy * at);
}

/** Where the armed beacon thrown at (ax, ay) comes down, within reach and inside the arena, and how far that is: {x, y, d}. */
export function beaconSpot(world, ax, ay) {
  const p = world.player, m = STRIKE_RULES.edgeMargin, [nx, ny] = norm(ax - p.x, ay - p.y);
  const far = Math.min(B.range, Math.hypot(ax - p.x, ay - p.y));
  const def = STRIKES[world.call.ready], north = world.frontier !== null && def && inPods(def) ? world.frontier + m : m; // nobody sets anything down behind a wall that the swarm still holds
  const [tx, ty] = isDeadly(world.call.ready) ? [p.x + nx * far, p.y + ny * far] : besideShields(world, p, nx * far, ny * far); // what kills may fall on the shield of a base, the others land beside it
  const x = clamp(tx, m, world.arena.w - m), y = clamp(ty, north, world.arena.h - m);
  return { x, y, d: Math.hypot(x - p.x, y - p.y) };
}

/** A beacon in the air: one step along its arc. */
function flyBeacon(world, b) {
  const s = Math.min(1, b.t / b.flight), { map } = world;
  b.x = lerp(b.sx, b.tx, s);
  b.y = lerp(b.sy, b.ty, s);
  b.z = Math.max(0, lerp(b.from, heightAt(map, b.tx, b.ty) + shieldTop(world, b.tx, b.ty), s) + 4 * b.apex * s * (1 - s) - heightAt(map, b.x, b.y));
  expectFire(world, world.arsenal[b.id], b.tx, b.ty);
  if (s >= 1) landBeacon(world, b);
}

/** Seconds that a strike comes later than usual, since the ship has to bear on its place, or to go where the way there is free. */
function fromShip(world, b, def) {
  if (def.jet || def.kind === 'wing' || def.kind === 'armada') return b.late ?? 0;
  comeClear(world, def, b, b.dirX, b.dirY);
  return (byGuns(def) ? orderFire : orderDrop)(world, def, b.x, b.y, def.delay);
}

/** A beacon is down and counts from now on; b.delay: the seconds from here to its strike, with those that the ship's guns need to bear on it or its hangar to open. */
function landBeacon(world, b) {
  const def = world.arsenal[b.id];
  b.landed = true;
  if (def.jet) b.top ??= planeTop(world, def, b, b.dirX, b.dirY);
  b.timer = b.delay = def.delay + fromShip(world, b, def);
  world.events.emit('beacon', { id: b.id, x: b.x, y: b.y, dirX: b.dirX, dirY: b.dirY, top: b.top, delay: b.delay, flight: b.flight ?? 0, ...(b.free && { free: true }) });
}

/** How much later than usual the craft of a strike can set out, thrown now: only from a ship that is there. Planes leave at once, escorts when it begins. */
const hangarWait = (world, def, flight) => (def.jet || def.kind === 'wing' ? untilThere(world, def.jet ? 0 : flight + def.delay) : 0);

function throwBeacon(world, ax, ay) {
  const p = world.player;
  const id = world.call.ready;
  const def = world.arsenal[id];
  const [nx, ny] = norm(ax - p.x, ay - p.y), { x: tx, y: ty, d } = beaconSpot(world, ax, ay);
  if (!mayThrow(world, id, { x: tx, y: ty }, nx || 1, ny)) return; // it stays armed (ward.js)
  const way = { tx, ty, dirX: nx || 1, dirY: ny, flight: Math.max(B.minFlight, d / B.speed) };
  if (def.jet) way.top = planeTop(world, def, { x: tx, y: ty }, way.dirX, way.dirY);
  else if (def.kind !== 'armada') comeClear(world, def, { x: tx, y: ty }, way.dirX, way.dirY); // it is on its way while the beacon still flies
  way.late = hangarWait(world, def, way.flight);
  world.call.ready = null;
  world.call.spentT = STRIKE_RULES.spent;
  world.call.cooldowns[id] = def.cooldown * world.cooldownMult;
  world.stats.strikesCalled++;
  world.beacons.push({ id, x: p.x, y: p.y, z: p.z + PLAYER.muzzle[p.mode], ...way, own: true, landed: false, timer: def.delay, delay: def.delay, t: 0,
    sx: p.x, sy: p.y, from: heightAt(world.map, p.x, p.y) + p.z + PLAYER.muzzle[p.mode], apex: clamp(d * B.rise, ...B.apex) });
  if (id === 'mechdrop') {
    spendMech(world);
    world.mechPending = true;
  }
  if (id === 'armada') world.fleet.called = true;
  world.events.emit('throw', { id, x: p.x, y: p.y, ...way });
}

/**
 * A strike the player did not pay for (a side objective's reward): its beacon is already down at (x, y) and counts down
 * as usual; no cooldown, no code, and it does not hurt the player's side in full (OWN_FIRE). brings: of a squad that is not the
 * player's own {force, pods, mode (how its machines behave), returned, guard (sim/allies.js), ship: which of the fleet drops it (1, 2)}; of turrets {guns: [which of TURRETS]}: they never run dry and do not count among those called. Emits `beacon` with `free: true`.
 */
export function launchStrike(world, id, x, y, dirX = 1, dirY = 0, brings = null) {
  const b = { id, x, y, tx: x, ty: y, dirX, dirY, landed: false, t: 0, free: true, brings };
  world.beacons.push(b);
  landBeacon(world, b);
}

/** Beacons fly, land, count down, then become strikes. */
export function updateBeacons(world, dt) {
  const keep = [];
  for (const b of world.beacons) {
    if (b.id === 'mechdrop' && world.player.mode === 'dropping') continue; // a reinforcement is on its way instead
    b.t += dt;
    if (!b.landed) {
      flyBeacon(world, b);
      keep.push(b);
      continue;
    }
    const def = world.arsenal[b.id];
    if (PODS[def.kind]) b.pods ??= PODS[def.kind](world, b, def);
    if (salvoCount(def) && !b.points) b.points = spareAll(world, planSalvo(world.rng, b, def));
    if (def.seek) lookOut(world, b, def, aimsFrom(world, def, b));
    b.timer -= dt;
    if (b.timer <= 0 && wayOf(def) === 'canister' && stoppedOnWay(world, b, def)) continue;
    if (b.timer > 0 || START[def.kind](world, b, def) === WAIT) keep.push(b);
  }
  world.beacons = keep;
}

/** It stays on its prey for as long as a beam from there gets at it, and looks for another one near its beacon after that. */
const lookOut = (world, b, def, from) => { b.prey = stillPrey(world, b.prey, from) ?? preyOf(world, b, def, from); };

/** Nothing is left that it could hit: whoever threw it can call it again at once, unless a part of it has come. */
function callOff(world, b) {
  if (!b.own || b.fired) return;
  world.call.cooldowns[b.id] = 0;
  world.stats.strikesCalled--;
  world.events.emit('strikeDenied', { id: b.id, x: b.x, y: b.y, share: 1, why: barrier(world) });
}

/** A canister that meets the roof bursts there, and nothing comes of it below. */
function stoppedOnWay(world, b, def) {
  const { x, y, stopped } = endOf(world, world.ship, 'canister', b.x, b.y);
  if (stopped) burstOnRoof(world, b.id, x, y, def.radius * 0.5);
  return stopped;
}

/** pools: the places [x, y] that each round sets alight as it lands, where the strike leaves fires. */
function startSalvo(world, b, def, pools = null) {
  const t = def.jet ? -jetRun(b, def).lead : 0; // drops start when the first plane is overhead
  world.strikes.push({ id: b.id, own: b.own, def, x: b.x, y: b.y, dirX: b.dirX, dirY: b.dirY, top: b.top, points: b.points, pools, t, n: 0,
    jets: 0, passes: passStarts(def).map((after) => t + after) }); // jets: passes that have begun, passes: when each does
}

function startField(world, b, def) {
  const field = { id: b.id, own: b.own, def, x: b.x, y: b.y, t: 0 };
  world.fields.push(field);
  world.events.emit('field', { id: b.id, x: b.x, y: b.y });
  return field;
}

/** The beam comes down on what its beacon has picked, on the beacon itself without that. */
function startLance(world, b, def) {
  const at = b.prey ?? b, [x, y] = spare(world, at.x, at.y, def.radius);
  startField(world, { id: b.id, own: b.own, x, y }, def).prey = b.prey;
}

/** Canisters rain down, and the field they leave burns only where one has landed. */
function startFire(world, b, def) {
  startSalvo(world, b, def, startField(world, b, def).pools = []);
}

function landPod(world, id, def, x, y, big = false) {
  explode(world, x, y, def.dropRadius, def.dropDamage, {
    ap: STRIKE_RULES.podAp, friendly: true, friendlyFrac: def.friendlyFrac, knock: big ? STRIKE_RULES.bigPodKnock : STRIKE_RULES.podKnock, source: 'pod',
  });
  world.events.emit('pod', { id, x, y, big });
}

/** One pod by the beacon; returns where it stands: [x, y]. */
function dropPod(world, b, def, big) {
  const site = podSite(world, b.x, b.y);
  landPod(world, b.id, def, ...site, big);
  return site;
}

/** Where and when each pod of a strike that sends several comes down (`after` s past the beacon's timer), and what it holds; by the strike's kind. */
const PODS = {
  /** A turret each. */
  sentry(world, b, def) {
    const guns = b.brings?.guns ?? def.guns, sites = b.brings ? [podSite(world, b.x, b.y)] : turretSites(world, b, guns.length);
    return sites.map(([x, y], i) => ({ x, y, after: i * def.podGap, gun: guns[i] }));
  },
  /** Some machines of a squad each. */
  squad(world, b, def) {
    const { force, pods: n } = b.brings ?? { force: calledForce(world), pods: def.pods }, pods = Array.from({ length: n }, (_, i) => {
      const a = Math.atan2(b.dirY, b.dirX) + (i / n) * TAU;
      const [x, y] = podSite(world, b.x + Math.cos(a) * def.podSpread, b.y + Math.sin(a) * def.podSpread);
      return { x, y, after: i * def.podGap, crew: [] };
    });
    const crew = Object.entries(force).flatMap(([type, count]) => Array(count).fill(type));
    crew.forEach((type, i) => pods[i % pods.length].crew.push(type));
    return pods;
  },
};

const WAIT = Symbol('beacon stays'); // a START handler whose strike has pods still to come

/** Each of b.pods lands as its time comes; bring(pod) sets down what it holds. */
function landPods(world, b, def, bring) {
  for (const pod of b.pods) {
    if (pod.landed || b.timer + pod.after > 0) continue;
    pod.landed = true;
    landPod(world, b.id, def, pod.x, pod.y);
    bring(pod);
  }
  return b.pods.every((pod) => pod.landed) ? undefined : WAIT;
}

const START = {
  barrage: startSalvo,
  carpet: startSalvo,
  strafe: startSalvo,
  airstrike: startSalvo,
  fire: startFire,
  lance: startLance,
  /** One shot after another, each at the machine it follows; with none left the rest goes where the last one stood. What the roof bars by then is not fired at. */
  rail(world, b, def) {
    const n = b.fired ?? 0;
    if (b.timer + n * def.gap > 0) return WAIT;
    lookOut(world, b, def, world.ship);
    if (b.prey) b.spot = { x: b.prey.x, y: b.prey.y, h: ENEMIES[b.prey.type].height, r: ENEMIES[b.prey.type].radius };
    const at = [b.spot, b].find((spot) => spot && !barredTo(world, spot.x, spot.y));
    if (!at) return callOff(world, b);
    const { h = 0, r = 0 } = at, [x, y] = spare(world, at.x, at.y), lift = hullTop(world, x, y);
    b.fired = n + 1;
    world.events.emit('rail', { id: b.id, x, y, n, h, r });
    explode(world, x, y, def.radius, def.damage, { ap: def.ap, blast: def.blast, apBlast: def.apBlast, own: b.own, friendly: true, knock: STRIKE_RULES.railKnock, fall: def.fall, size: def.size, source: b.id, wear: 1, lift });
    return b.fired < def.shots ? WAIT : undefined;
  },
  emp(world, b, def) {
    startField(world, b, def);
    world.events.emit('emp', { id: b.id, x: b.x, y: b.y, r: def.radius });
  },
  sentry(world, b, def) {
    const aim = Math.atan2(b.dirY, b.dirX);
    return landPods(world, b, def, ({ gun, x, y }) => {
      if (b.brings) addSentry(world, { ...TURRETS[gun], ammo: undefined }, x, y, { aim, given: true });
      else callSentry(world, TURRETS[gun], x, y, aim);
    });
  },
  wing(world, b, def) {
    callWing(world, def);
  },
  resupply(world, b, def) {
    addStation(world, def, ...dropPod(world, b, def));
  },
  squad: (world, b, def) => landPods(world, b, def, ({ crew, x, y }) => crew.forEach((type, i) => {
    const a = (i / crew.length) * TAU;
    spawnAlly(world, type, x + Math.cos(a) * def.ring, y + Math.sin(a) * def.ring, { mode: b.brings?.mode ?? 'follow', returned: b.brings?.returned, guard: b.brings?.guard, called: !b.brings });
  })),
  armada(world, b) {
    bombard(world, b.x, b.y, b.dirX, b.dirY);
  },
  mechdrop(world, b, def) {
    const [x, y] = dropPod(world, b, def, true);
    setPlatform(world, x, y, world.player.aim);
    if (world.player.mode !== 'dropping') world.pickups.push({ kind: 'mech', x, y, life: Infinity, def });
  },
};

/** The planes of a strike set out on their passes one after another. */
function sendJets(world, s) {
  for (; s.jets < s.passes.length && s.t >= s.passes[s.jets]; s.jets++) world.events.emit('jet', { id: s.id, pass: s.jets, top: s.top, ...jetRun(s, s.def) });
}

/** What the player's calls are doing: [{id, def, x, y, left (s), coming (it has not begun yet)}], the drops of others left out. */
export function callsUnderWay(world) {
  const list = [];
  for (const b of world.beacons) if (b.landed && !b.brings) list.push({ id: b.id, def: world.arsenal[b.id], x: b.x, y: b.y, left: Math.max(0, b.timer), coming: true });
  for (const { id, def, x, y, dirX, dirY, t, pools } of world.strikes) {
    if (pools) continue; // its field stands for it
    const half = (def.length ?? 0) / 2; // the middle of what it covers
    list.push({ id, def, x: x + dirX * half, y: y + dirY * half, left: Math.max(0, salvoSpan(def) - t), coming: false });
  }
  for (const { id, def, x, y, t } of world.fields) list.push({ id, def, x, y, left: Math.max(0, def.life - t), coming: false });
  return list;
}

/** Ongoing salvos: shells, bombs and gun runs landing over time. */
export function updateStrikes(world, dt) {
  const keep = [];
  for (const s of world.strikes) {
    const { def, points } = s;
    if (def.jet) sendJets(world, s);
    s.t += dt;
    while (s.n < points.length && s.t >= landsAt(def, s.n)) {
      const [px, py] = points[s.n], { x, y, lift, stopped } = roundEnd(world, s, px, py);
      s.n++;
      if (def.kind === 'strafe') world.events.emit('strafe', { id: s.id, x, y, lift });
      if (stopped === 'roof') {
        burstOnRoof(world, s.id, x, y, def.size ?? def.splash);
        continue;
      }
      explode(world, x, y, def.splash, def.damage, { ap: def.ap, blast: def.blast, apBlast: def.apBlast, own: s.own, friendly: true, friendlyFrac: def.friendlyFrac, knock: STRIKE_RULES.salvoKnock, fall: def.fall, size: def.size, source: s.id, lift });
      s.pools?.push([x, y]);
    }
    if (s.n < points.length) keep.push(s);
  }
  world.strikes = keep;
}

const burn = (world, e, def, dt) => blowShell(world, e, def.apBlast ?? def.ap, def.dps * dt);
/** Does a field burn at (x, y), or within r of it? One of several fires only around each of them. */
const burns = ({ pools, def }, x, y, r) => !pools || pools.some(([px, py]) => dist2(px, py, x, y) < (def.splash + r) ** 2);

/** What each area kind does to an enemy inside it, per step: (world, e, def, dt, the field). */
const FIELD_EFFECT = {
  fire: (world, e, def, dt, f) => { if (burns(f, e.x, e.y, ENEMIES[e.type].radius * EXPLOSION.body)) burn(world, e, def, dt); },
  lance: burn,
  /** Everything slows down and its shell gives; what is rooted stands dead, what flies falls. */
  emp(world, e, def) {
    const { static: rooted, flying } = ENEMIES[e.type];
    if (flying) blowShell(world, e, def.ap, def.damage);
    else if (rooted) e.stun = Math.max(e.stun, STRIKE_RULES.stunRefresh);
    e.slow = Math.min(e.slow, def.slow);
    e.bare = STRIKE_RULES.bare.time;
  },
};

const crossed = (t, dt, period) => Math.floor(t / period) !== Math.floor((t - dt) / period);

/** Persistent areas: fire, EMP, the orbital lance. */
export function updateFields(world, dt, input) {
  const keep = [];
  for (const f of world.fields) {
    f.t += dt;
    const def = f.def;
    if (def.kind === 'lance') moveLance(world, f, def, dt, input);
    if (def.kind === 'lance' && barredTo(world, f.x, f.y)) { // it burns on what is in its way, and nothing behind that
      const { x, y, stopped } = endOf(world, world.ship, 'beam', f.x, f.y);
      if (stopped === 'roof' && crossed(f.t, dt, STRIKE_RULES.allyTick)) burstOnRoof(world, f.id, x, y, def.radius);
      if (f.t < def.life) keep.push(f);
      else world.events.emit('fieldEnd', { id: f.id, x: f.x, y: f.y });
      continue;
    }
    const effect = FIELD_EFFECT[def.kind];
    if (effect) forEnemiesIn(world, f.x, f.y, def.radius, (e) => { if (!e.sheltered) effect(world, e, def, dt, f); });
    const places = f.pools ?? [[f.x, f.y]], wide = f.pools ? def.splash : def.radius;
    if (def.dps) wearShields(world, places, wide, def.dps * dt * (def.wear ?? 1));
    if (def.dps && crossed(f.t, dt, STRIKE_RULES.allyTick)) {
      if (f.own) burnOurs(world, places, wide, def.dps * STRIKE_RULES.allyTick);
      for (const [x, y] of places) {
        blastPeople(world, x, y, wide, true);
        hitResidents(world, x, y, wide, 'strike');
      }
      if (def.wreck && places.length) blastObstacles(world, f.x, f.y, def.radius, def.dps * STRIKE_RULES.allyTick * def.wreck, f.id, { own: f.own, spareFuel: !f.own });
    }
    if (f.t < def.life) keep.push(f);
    else world.events.emit('fieldEnd', { id: f.id, x: f.x, y: f.y });
  }
  world.fields = keep;
}

/** Going after a machine by itself, the lance turns aside before the player and passes round them; they have to walk into it, or lay it on themselves, to be burnt. */
function roundPlayer({ player: p }, f, { radius }, x, y) {
  const least = radius + p.radius + OWN_FIRE.round, dx = f.x - p.x, dy = f.y - p.y, d = Math.hypot(dx, dy) || 1;
  if (Math.hypot(x - p.x, y - p.y) >= Math.min(least, d)) return [x, y];
  const step = Math.hypot(x - f.x, y - f.y), side = dx * (y - f.y) - dy * (x - f.x) < 0 ? -1 : 1;
  return [f.x - (dy / d) * side * step, f.y + (dx / d) * side * step];
}

/**
 * The lance sweeps over the ground at a fixed speed and scorches it: it stays on the machine it has picked until that falls or is covered,
 * then goes for the biggest within reach of where it stands; with none there it follows the crosshair.
 */
function moveLance(world, f, def, dt, input) {
  if (!f.prey || f.prey.dead || covered(world, f.prey, world.ship)) f.prey = preyOf(world, f, def, world.ship);
  if (f.prey || input) {
    const { x: ax, y: ay } = f.prey ?? { x: input.tx ?? input.ax, y: input.ty ?? input.ay };
    const d = Math.hypot(ax - f.x, ay - f.y);
    if (d > 1e-6) {
      const step = Math.min(d, def.follow * dt) / d, on = [f.x + (ax - f.x) * step, f.y + (ay - f.y) * step];
      const next = spare(world, ...(f.prey ? roundPlayer(world, f, def, ...on) : on), def.radius);
      if (!barredTo(world, ...next) || !barredTo(world, ax, ay)) [f.x, f.y] = next; // where the roof or a slope begins it halts, unless what it is after lies in the open beyond
    }
  }
  if (crossed(f.t, dt, STRIKE_RULES.scorchEvery) && !shieldOver(world, f.x, f.y) && !barredTo(world, f.x, f.y)) world.decals.push({ x: f.x, y: f.y, r: def.radius * 0.6 });
}

