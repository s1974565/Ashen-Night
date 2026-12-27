// Called-in support: direction-code entry, thrown beacons, salvos, areas and drop pods (what they bring lives in sentries.js,
// supply.js, wing.js and allies.js; where and when the rounds of a salvo land in salvo.js).
import { BASES, CONTROLS, STRIKES, STRIKE_RULES, PLAYER, ENEMIES, EXPLOSION } from '../config/index.js';
import { TAU, clamp, dist2, lerp, norm } from '../core/math.js';
import { blowShell, explode, damageAlly, blastObstacles } from './combat.js';
import { spawnAlly } from './allies.js';
import { callSentry } from './sentries.js';
import { addStation } from './supply.js';
import { jetRun, landsAt, passStarts, planSalvo, salvoCount, salvoSpan } from './salvo.js';
import { fallsOn, hullTop } from './hull.js';
import { clearOfShields, shieldEntry, shieldMark, shieldOver, shieldTop, wearShields } from './shields.js';
import { callWing } from './wing.js';
import { byGuns, expectFire, orderFire } from './gunnery.js';
import { heightAt, openGround } from './terrain.js';

const B = PLAYER.beacon;

/** Fresh code-entry state for a night with the chosen loadout. */
export function createCallState(loadout) {
  return { entered: [], entryT: 0, ready: null, loadout: [...loadout], cooldowns: {}, failFlash: 0 };
}

/** Strikes the player can enter right now. */
export function availableStrikes(world) {
  const ids = [...world.call.loadout];
  const p = world.player;
  if (p.mode === 'pilot' && p.recall >= 1 && !world.mechPending) ids.push('mechdrop');
  return ids;
}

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
  if (!c.ready) enterCodes(world, c, input.codes);
  if (c.ready) {
    const ax = input.tx ?? input.ax, ay = input.ty ?? input.ay, spot = beaconSpot(world, ax, ay);
    expectFire(world, world.arsenal[c.ready], spot.x, spot.y);
    if (input.throwPressed) throwBeacon(world, ax, ay);
  }
  if (input.cancel && (c.ready || c.entered.length)) {
    c.ready = null;
    c.entered.length = 0;
    world.events.emit('codeCancel', {});
  }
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

/** The kinds of strike that set something down for the player's side: not behind a wall the swarm still holds. */
const LANDS = new Set(['sentry', 'resupply', 'squad', 'mechdrop']);
/** The kinds that come down from above, and so onto the shield of a base; the others land beside it. */
const FALLS = new Set(['barrage', 'carpet', 'strafe', 'airstrike', 'fire', 'rail', 'lance']);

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
  const kind = STRIKES[world.call.ready]?.kind, north = world.frontier !== null && LANDS.has(kind) ? world.frontier + m : m;
  const [tx, ty] = FALLS.has(kind) ? [p.x + nx * far, p.y + ny * far] : besideShields(world, p, nx * far, ny * far);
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

/** A beacon is down and counts from now on; b.delay: the seconds from here to its strike, with those that the ship's guns need to bear on it or its hangar to open. */
function landBeacon(world, b) {
  const def = world.arsenal[b.id];
  b.landed = true;
  b.timer = b.delay = def.delay + (byGuns(def) ? orderFire(world, def, b.x, b.y, def.delay) : b.late ?? 0);
  world.events.emit('beacon', { id: b.id, x: b.x, y: b.y, dirX: b.dirX, dirY: b.dirY, delay: b.delay, flight: b.flight ?? 0, ...(b.free && { free: true }) });
}

/** How much later than usual the craft of a strike can set out, thrown now: only from a ship that is there. Planes leave at once, escorts when it begins. */
function hangarWait({ ship, time }, def, flight) {
  if (!def.jet && def.kind !== 'wing') return 0;
  return Math.max(0, ship.there - time - (def.jet ? 0 : flight + def.delay));
}

function throwBeacon(world, ax, ay) {
  const p = world.player;
  const id = world.call.ready;
  const def = world.arsenal[id];
  const [nx, ny] = norm(ax - p.x, ay - p.y), { x: tx, y: ty, d } = beaconSpot(world, ax, ay);
  const way = { tx, ty, dirX: nx || 1, dirY: ny, flight: Math.max(B.minFlight, d / B.speed) };
  way.late = hangarWait(world, def, way.flight);
  world.call.ready = null;
  world.call.cooldowns[id] = def.cooldown * world.cooldownMult;
  world.stats.strikesCalled++;
  world.beacons.push({ id, x: p.x, y: p.y, z: p.z + PLAYER.muzzle[p.mode], ...way, landed: false, timer: def.delay, delay: def.delay, t: 0,
    sx: p.x, sy: p.y, from: heightAt(world.map, p.x, p.y) + p.z + PLAYER.muzzle[p.mode], apex: clamp(d * B.rise, ...B.apex) });
  if (id === 'mechdrop') world.mechPending = true;
  world.events.emit('throw', { id, x: p.x, y: p.y, ...way });
}

/**
 * A strike the player did not pay for (a side objective's reward): its beacon is already down at (x, y) and counts down
 * as usual; no cooldown, no code. brings: of a squad that is not the
 * player's own {force, pods, mode (how its machines behave, sim/allies.js)}. Emits `beacon` with `free: true`.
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
    if (def.pods && !b.pods) b.pods = planPods(world, b, def);
    if (salvoCount(def) && !b.points) b.points = planSalvo(world.rng, b, def);
    if (def.seek && (!b.prey || b.prey.dead)) b.prey = biggestNear(world, b, def);
    b.timer -= dt;
    if (b.timer > 0 || START[def.kind](world, b, def) === WAIT) keep.push(b);
  }
  world.beacons = keep;
}

/** Calls fn(e) for each living enemy whose body overlaps the circle. */
function forEnemiesIn(world, x, y, r, fn) {
  world.forEnemiesNear(x, y, r + STRIKE_RULES.fieldReach, (e) => {
    if (e.dead) return;
    const rr = r + ENEMIES[e.type].radius * EXPLOSION.body;
    if (dist2(e.x, e.y, x, y) <= rr * rr) fn(e);
  });
}

/** Out of reach under a base's shield, or behind the screen of its furnaces. */
const covered = (e) => e.screened || e.sheltered;

/** What a strike that aims for itself picks: the machine with the most hull within its `seek` of (x, y) that nothing covers, of the kinds with `least` hp or more, or a shield. Null: none. */
function biggestNear(world, { x, y }, def) {
  let best = null;
  forEnemiesIn(world, x, y, def.seek, (e) => { if (!covered(e) && !(ENEMIES[e.type].hp < def.least) && (!best || e.hp > best.hp)) best = e; });
  const shield = shieldMark(world, x, y, def.seek, true);
  return shield?.hp > (best?.hp ?? 0) ? shield : best;
}

/** pools: the places [x, y] that each round sets alight as it lands, where the strike leaves fires. */
function startSalvo(world, b, def, pools = null) {
  const t = def.jet ? -jetRun(b, def).lead : 0; // drops start when the first plane is overhead
  world.strikes.push({ id: b.id, def, x: b.x, y: b.y, dirX: b.dirX, dirY: b.dirY, points: b.points, pools, t, n: 0,
    jets: 0, passes: passStarts(def).map((after) => t + after) }); // jets: passes that have begun, passes: when each does
}

function startField(world, b, def) {
  const field = { id: b.id, def, x: b.x, y: b.y, t: 0 };
  world.fields.push(field);
  world.events.emit('field', { id: b.id, x: b.x, y: b.y });
  return field;
}

/** The beam comes down on what its beacon has picked, on the beacon itself without that. */
function startLance(world, b, def) {
  const { x, y } = b.prey ?? b;
  startField(world, { id: b.id, x, y }, def).prey = b.prey;
}

/** Canisters rain down, and the field they leave burns only where one has landed. */
function startFire(world, b, def) {
  startSalvo(world, b, def, startField(world, b, def).pools = []);
}

/** Open ground at or near (x, y), where the player can reach what a pod brings: [x, y]. */
const podSite = (world, x, y) => openGround(world.map, ...clearOfShields(world, x, y), PLAYER.mech.radius, STRIKE_RULES.podSearch);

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

/** Where and when each pod of a squad comes down (`after` s past the beacon's timer) and which machines it holds. */
function planPods(world, b, def) {
  const n = b.brings?.pods ?? def.pods, pods = Array.from({ length: n }, (_, i) => {
    const a = Math.atan2(b.dirY, b.dirX) + (i / n) * TAU;
    const [x, y] = podSite(world, b.x + Math.cos(a) * def.podSpread, b.y + Math.sin(a) * def.podSpread);
    return { x, y, after: i * def.podGap, crew: [] };
  });
  const force = b.brings?.force ?? { ...def.force, trooper: def.force.trooper + world.squadBonus };
  const crew = Object.entries(force).flatMap(([type, n]) => Array(n).fill(type));
  crew.forEach((type, i) => pods[i % pods.length].crew.push(type));
  return pods;
}

const WAIT = Symbol('beacon stays'); // a START handler whose strike has pods still to come

const START = {
  barrage: startSalvo,
  carpet: startSalvo,
  strafe: startSalvo,
  airstrike: startSalvo,
  field: startField,
  fire: startFire,
  lance: startLance,
  resonance: startField,
  /** One shot after another, each at the machine it follows; with none left the rest goes where the last one stood. */
  rail(world, b, def) {
    const n = b.fired ?? 0;
    if (b.prey) b.spot = { x: b.prey.x, y: b.prey.y, h: ENEMIES[b.prey.type].height, r: ENEMIES[b.prey.type].radius };
    if (b.timer + n * def.gap > 0) return WAIT;
    const { x, y, h = 0, r = 0 } = b.spot ?? b;
    const lift = hullTop(world, x, y);
    b.fired = n + 1;
    world.events.emit('rail', { id: b.id, x, y, n, h, r });
    explode(world, x, y, def.radius, def.damage, { ap: def.ap, friendly: true, knock: STRIKE_RULES.railKnock, source: b.id, wear: 1, lift });
    return b.fired < def.shots ? WAIT : undefined;
  },
  emp(world, b, def) {
    startField(world, b, def);
    world.events.emit('emp', { id: b.id, x: b.x, y: b.y, r: def.radius });
    forEnemiesIn(world, b.x, b.y, def.radius, (e) => blowShell(world, e, def.ap, def.damage));
    wearShields(world, b.x, b.y, def.radius, BASES.shield.emp);
  },
  shield(world, b, def) {
    startField(world, b, def);
    world.events.emit('shieldUp', { id: b.id, x: b.x, y: b.y, r: def.radius });
  },
  sentry(world, b, def) {
    const [x, y] = dropPod(world, b, def);
    callSentry(world, def, x, y, Math.atan2(b.dirY, b.dirX));
  },
  wing(world, b, def) {
    callWing(world, def);
  },
  resupply(world, b, def) {
    addStation(world, def, ...dropPod(world, b, def));
  },
  squad(world, b, def) {
    for (const pod of b.pods) {
      if (pod.landed || b.timer + pod.after > 0) continue;
      pod.landed = true;
      landPod(world, b.id, def, pod.x, pod.y);
      pod.crew.forEach((type, i) => {
        const a = (i / pod.crew.length) * TAU;
        spawnAlly(world, type, pod.x + Math.cos(a) * def.ring, pod.y + Math.sin(a) * def.ring, { mode: b.brings?.mode ?? 'follow' });
      });
    }
    return b.pods.every((pod) => pod.landed) ? undefined : WAIT;
  },
  mechdrop(world, b, def) {
    const [x, y] = dropPod(world, b, def, true);
    if (world.player.mode !== 'dropping') world.pickups.push({ kind: 'mech', x, y, life: Infinity, def });
  },
};

/** The planes of a strike set out on their passes one after another. */
function sendJets(world, s) {
  for (; s.jets < s.passes.length && s.t >= s.passes[s.jets]; s.jets++) world.events.emit('jet', { id: s.id, pass: s.jets, ...jetRun(s, s.def) });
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
      const [x, y] = points[s.n], lift = fallsOn(world, x, y);
      if (def.kind === 'strafe') world.events.emit('strafe', { id: s.id, x, y, lift });
      explode(world, x, y, def.splash, def.damage, { ap: def.ap, friendly: true, friendlyFrac: def.friendlyFrac, knock: STRIKE_RULES.salvoKnock, source: s.id, lift });
      s.pools?.push([x, y]);
      s.n++;
    }
    if (s.n < points.length) keep.push(s);
  }
  world.strikes = keep;
}

/** Hold it. A boss only for a moment. */
const stun = (world, e, def, dt, f) => {
  if (!ENEMIES[e.type].boss || f.t < def.bossHold) e.stun = Math.max(e.stun, STRIKE_RULES.stunRefresh);
};
const slowDown = (world, e, def) => { e.slow = Math.min(e.slow, ENEMIES[e.type].boss ? def.bossSlow : def.slow); };
const burn = (world, e, def, dt) => blowShell(world, e, def.ap, def.dps * dt);
/** Does a field burn at (x, y), or within r of it? One of several fires only around each of them. */
const burns = ({ pools, def }, x, y, r) => !pools || pools.some(([px, py]) => dist2(px, py, x, y) < (def.splash + r) ** 2);

/** What each area kind does to an enemy inside it, per step: (world, e, def, dt, the field). */
const FIELD_EFFECT = {
  field: slowDown,
  fire: (world, e, def, dt, f) => { if (burns(f, e.x, e.y, ENEMIES[e.type].radius * EXPLOSION.body)) burn(world, e, def, dt); },
  lance: burn,
  emp: stun,
  resonance: (world, e, def) => {
    slowDown(world, e, def);
    e.bare = STRIKE_RULES.bare.time;
  },
};

const crossed = (t, dt, period) => Math.floor(t / period) !== Math.floor((t - dt) / period);

/** Persistent areas: stasis, fire, EMP, shield, the orbital lance, the resonance lullaby. */
export function updateFields(world, dt, input) {
  const keep = [];
  for (const f of world.fields) {
    f.t += dt;
    const def = f.def;
    if (def.kind === 'lance') moveLance(world, f, def, dt, input);
    if (def.kind === 'shield') shieldBlock(world, f, def, dt);
    const effect = FIELD_EFFECT[def.kind];
    if (effect) forEnemiesIn(world, f.x, f.y, def.radius, (e) => { if (!e.sheltered) effect(world, e, def, dt, f); });
    if (def.dps) wearShields(world, f.x, f.y, def.radius, def.dps * dt * (def.wear ?? 1));
    if (def.dps && crossed(f.t, dt, STRIKE_RULES.allyTick)) {
      burnAllies(world, f, def);
      if (def.wreck) blastObstacles(world, f.x, f.y, def.radius, def.dps * STRIKE_RULES.allyTick * def.wreck, f.id);
    }
    if (f.t < def.life) keep.push(f);
    else world.events.emit('fieldEnd', { id: f.id, x: f.x, y: f.y });
  }
  world.fields = keep;
}

/**
 * The lance sweeps over the ground at a fixed speed and scorches it: it stays on the machine it has picked until that falls or is covered,
 * then goes for the biggest within reach of where it stands; with none there it follows the crosshair.
 */
function moveLance(world, f, def, dt, input) {
  if (!f.prey || f.prey.dead || covered(f.prey)) f.prey = biggestNear(world, f, def);
  if (f.prey || input) {
    const { x: ax, y: ay } = f.prey ?? { x: input.tx ?? input.ax, y: input.ty ?? input.ay };
    const d = Math.hypot(ax - f.x, ay - f.y);
    if (d > 1e-6) {
      const step = Math.min(d, def.follow * dt) / d;
      f.x += (ax - f.x) * step;
      f.y += (ay - f.y) * step;
    }
  }
  if (crossed(f.t, dt, STRIKE_RULES.scorchEvery) && !shieldOver(world, f.x, f.y)) world.decals.push({ x: f.x, y: f.y, r: def.radius * 0.6 });
}

/** Allies standing in friendly fire or under the lance take a share of its damage in ticks. */
function burnAllies(world, f, def) {
  const dmg = def.dps * STRIKE_RULES.allyTick * (def.allyFrac ?? STRIKE_RULES.allyFieldFrac);
  for (const a of world.allies) {
    if (!a.dead && dist2(a.x, a.y, f.x, f.y) < (def.radius + a.radius) ** 2 && burns(f, a.x, a.y, a.radius)) damageAlly(world, a, dmg, { friendly: true });
  }
}

/** The bubble stops enemy bolts that enter it and disarms enemy area attacks landing inside it. */
function shieldBlock(world, f, def, dt) {
  const r2 = def.radius * def.radius;
  const shots = world.enemyShots;
  let w = 0;
  for (const s of shots) {
    const inside = dist2(s.x, s.y, f.x, f.y) < r2;
    if (inside && dist2(s.x - s.vx * dt, s.y - s.vy * dt, f.x, f.y) >= r2) {
      world.events.emit('shieldHit', { x: s.x, y: s.y });
      continue;
    }
    shots[w++] = s;
  }
  shots.length = w;
  for (const h of world.hazards) {
    if (h.shielded || !h.damage) continue;
    const line = h.kind === 'line';
    const hx = line ? h.x2 : h.x, hy = line ? h.y2 : h.y;
    if (dist2(hx, hy, f.x, f.y) >= r2) continue;
    h.damage = h.active = 0; // nor does it burn on
    h.shielded = true;
    world.events.emit('shieldHit', { x: hx, y: hy });
  }
}
