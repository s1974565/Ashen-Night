// Called-in support: direction-code entry, thrown beacons, salvos, areas and drop pods (what they bring lives in sentries.js,
// supply.js and allies.js).
import { STRIKES, STRIKE_RULES, PLAYER, ENEMIES, EXPLOSION } from '../config/index.js';
import { TAU, clamp, dist2, lerp, norm } from '../core/math.js';
import { blowShell, explode, damageAlly, blastObstacles } from './combat.js';
import { spawnAlly } from './allies.js';
import { callSentry } from './sentries.js';
import { addStation } from './supply.js';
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
  if (c.ready && input.throwPressed) throwBeacon(world, input.tx ?? input.ax, input.ty ?? input.ay);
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

/** Where the armed beacon thrown at (ax, ay) comes down, within reach and inside the arena, and how far that is: {x, y, d}. */
export function beaconSpot(world, ax, ay) {
  const p = world.player, m = STRIKE_RULES.edgeMargin, [nx, ny] = norm(ax - p.x, ay - p.y);
  const far = Math.min(B.range, Math.hypot(ax - p.x, ay - p.y));
  const north = world.frontier !== null && LANDS.has(STRIKES[world.call.ready]?.kind) ? world.frontier + m : m;
  const x = clamp(p.x + nx * far, m, world.arena.w - m), y = clamp(p.y + ny * far, north, world.arena.h - m);
  return { x, y, d: Math.hypot(x - p.x, y - p.y) };
}

/** A beacon in the air: one step along its arc. */
function flyBeacon(world, b) {
  const s = Math.min(1, b.t / b.flight), { map } = world;
  b.x = lerp(b.sx, b.tx, s);
  b.y = lerp(b.sy, b.ty, s);
  b.z = Math.max(0, lerp(b.from, heightAt(map, b.tx, b.ty), s) + 4 * b.apex * s * (1 - s) - heightAt(map, b.x, b.y));
  if (s < 1) return;
  b.landed = true;
  world.events.emit('beacon', { id: b.id, x: b.x, y: b.y, dirX: b.dirX, dirY: b.dirY });
}

function throwBeacon(world, ax, ay) {
  const p = world.player;
  const id = world.call.ready;
  const def = world.arsenal[id];
  const [nx, ny] = norm(ax - p.x, ay - p.y), { x: tx, y: ty, d } = beaconSpot(world, ax, ay);
  world.call.ready = null;
  world.call.cooldowns[id] = def.cooldown * world.cooldownMult;
  world.stats.strikesCalled++;
  world.beacons.push({ id, x: p.x, y: p.y, z: p.z + PLAYER.muzzle[p.mode], tx, ty, dirX: nx || 1, dirY: ny, landed: false, timer: def.delay, t: 0,
    sx: p.x, sy: p.y, from: heightAt(world.map, p.x, p.y) + p.z + PLAYER.muzzle[p.mode], flight: Math.max(B.minFlight, d / B.speed), apex: clamp(d * B.rise, ...B.apex) });
  if (id === 'mechdrop') world.mechPending = true;
  world.events.emit('throw', { id, x: p.x, y: p.y });
}

/**
 * A strike the player did not pay for (a side objective's reward): its beacon is already down at (x, y) and counts down
 * as usual; no cooldown, no code. Emits `beacon` with `free: true`.
 */
export function launchStrike(world, id, x, y, dirX = 1, dirY = 0) {
  world.beacons.push({ id, x, y, tx: x, ty: y, dirX, dirY, landed: true, timer: world.arsenal[id].delay, t: 0, free: true });
  world.events.emit('beacon', { id, x, y, dirX, dirY, free: true });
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
    if (salvoCount(def) && !b.points) b.points = planSalvo(world, b, def);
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

/** The machine a railgun picks for itself: the one with the most hull around its beacon that no screen covers, null where there is none. */
function biggestNear(world, b, def) {
  let best = null;
  forEnemiesIn(world, b.x, b.y, def.seek, (e) => { if (!e.screened && (!best || e.hp > best.hp)) best = e; });
  return best;
}

const ONCE = { n: 1, gap: 0 };
const passesOf = (def) => def.passes ?? ONCE;
const passPeriod = (def) => def.count * def.interval + passesOf(def).gap;

/** Impacts of a salvo over all its passes; 0 for other strikes. */
export const salvoCount = (def) => (def.count ?? 0) * passesOf(def).n;
/** Seconds from the first impact of a salvo to its nth. */
export const landsAt = (def, n) => Math.floor(n / def.count) * passPeriod(def) + (n % def.count) * def.interval;
/** Seconds from the first impact of a salvo to its last. */
export const salvoSpan = (def) => landsAt(def, salvoCount(def) - 1);
/** When each pass of a salvo begins, in seconds after the first. */
export const passStarts = (def) => Array.from({ length: passesOf(def).n }, (_, i) => i * passPeriod(def));

/** Speed over the ground of what drops a salvo along its line. */
export const passSpeed = (def) => def.length / (def.count - 1) / def.interval;

/** The way of a strike plane over a beacon, the same on every pass: { x0, y0, x1, y1, dur, lead (s before its first impact) }. */
export function jetRun({ x, y, dirX, dirY }, def) {
  const speed = passSpeed(def), { lead } = def.jet, past = def.length + lead;
  return { x0: x - dirX * lead, y0: y - dirY * lead, x1: x + dirX * past, y1: y + dirY * past, dur: (lead + past) / speed, lead: lead / speed };
}

function startSalvo(world, b, def) {
  const t = def.jet ? -jetRun(b, def).lead : 0; // drops start when the first plane is overhead
  world.strikes.push({ id: b.id, def, x: b.x, y: b.y, dirX: b.dirX, dirY: b.dirY, points: b.points, t, n: 0, jets: 0, jetAt: t });
}

function startField(world, b, def) {
  world.fields.push({ id: b.id, def, x: b.x, y: b.y, t: 0 });
  world.events.emit('field', { id: b.id, x: b.x, y: b.y });
}

/** Open ground at or near (x, y), where the player can reach what a pod brings: [x, y]. */
const podSite = (world, x, y) => openGround(world.map, x, y, PLAYER.mech.radius, STRIKE_RULES.podSearch);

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
  const pods = Array.from({ length: def.pods }, (_, i) => {
    const a = Math.atan2(b.dirY, b.dirX) + (i / def.pods) * TAU;
    const [x, y] = podSite(world, b.x + Math.cos(a) * def.podSpread, b.y + Math.sin(a) * def.podSpread);
    return { x, y, after: i * def.podGap, crew: [] };
  });
  const crew = Object.entries({ ...def.force, trooper: def.force.trooper + world.squadBonus }).flatMap(([type, n]) => Array(n).fill(type));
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
  fire: startField,
  lance: startField,
  resonance: startField,
  rail(world, b, def) {
    const { x, y } = b.prey ?? b;
    world.events.emit('rail', { id: b.id, x, y });
    forEnemiesIn(world, x, y, def.radius, (e) => {
      if (ENEMIES[e.type].radius >= def.bigRadius) blowShell(world, e, def.ap, def.damage * (def.bossMult - 1));
    });
    explode(world, x, y, def.radius, def.damage, { ap: def.ap, friendly: true, knock: STRIKE_RULES.railKnock, source: b.id });
  },
  emp(world, b, def) {
    startField(world, b, def);
    world.events.emit('emp', { id: b.id, x: b.x, y: b.y, r: def.radius });
    forEnemiesIn(world, b.x, b.y, def.radius, (e) => blowShell(world, e, def.ap, def.damage * (def.bonus[e.type] || 1)));
  },
  shield(world, b, def) {
    startField(world, b, def);
    world.events.emit('shieldUp', { id: b.id, x: b.x, y: b.y, r: def.radius });
  },
  sentry(world, b, def) {
    const [x, y] = dropPod(world, b, def);
    callSentry(world, def, x, y, Math.atan2(b.dirY, b.dirX));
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
        spawnAlly(world, type, pod.x + Math.cos(a) * def.ring, pod.y + Math.sin(a) * def.ring, { mode: 'follow' });
      });
    }
    return b.pods.every((pod) => pod.landed) ? undefined : WAIT;
  },
  mechdrop(world, b, def) {
    const [x, y] = dropPod(world, b, def, true);
    if (world.player.mode !== 'dropping') world.pickups.push({ kind: 'mech', x, y, life: Infinity, def });
  },
};

const GOLDEN = 0.618034; // steps of this share of a width never fall on the same place and leave no wide gap

/** Where every shell of a salvo will land, [x, y] each: scattered in a circle, or pass after pass along the throw line. Known before the first is fired, so that all can be seen falling. */
function planSalvo(world, b, def) {
  const { rng } = world;
  let across = 0;
  return Array.from({ length: salvoCount(def) }, (_, n) => {
    if (def.spread) {
      const a = rng.next() * TAU, r = Math.sqrt(rng.next()) * def.spread;
      return [b.x + Math.cos(a) * r, b.y + Math.sin(a) * r];
    }
    const i = n % def.count;
    if (!i) across = rng.next(); // each pass covers the strip in an order of its own
    const along = ((i + (rng.next() - 0.5) * def.stray) / (def.count - 1)) * def.length, side = (((across + i * GOLDEN) % 1) - 0.5) * def.width;
    return [b.x + b.dirX * along - b.dirY * side, b.y + b.dirY * along + b.dirX * side];
  });
}

/** The planes of a strike set out on their passes one after another. */
function sendJets(world, s) {
  const { n } = passesOf(s.def);
  for (; s.jets < n && s.t >= s.jetAt; s.jets++, s.jetAt += passPeriod(s.def)) world.events.emit('jet', { id: s.id, pass: s.jets, ...jetRun(s, s.def) });
}

/** Ongoing salvos: shells, bombs and gun runs landing over time. */
export function updateStrikes(world, dt) {
  const keep = [];
  for (const s of world.strikes) {
    const { def, points } = s;
    if (def.jet) sendJets(world, s);
    s.t += dt;
    while (s.n < points.length && s.t >= landsAt(def, s.n)) {
      const [x, y] = points[s.n];
      if (def.kind === 'strafe') world.events.emit('strafe', { id: s.id, x, y });
      explode(world, x, y, def.splash, def.damage, { ap: def.ap, friendly: true, friendlyFrac: def.friendlyFrac, knock: STRIKE_RULES.salvoKnock, source: s.id });
      s.n++;
    }
    if (s.n < points.length) keep.push(s);
  }
  world.strikes = keep;
}

const stun = (world, e) => {
  if (!ENEMIES[e.type].boss) e.stun = Math.max(e.stun, STRIKE_RULES.stunRefresh);
};
const slowDown = (world, e, def) => { e.slow = Math.min(e.slow, def.slow); };
const burn = (world, e, def, dt) => blowShell(world, e, def.ap, def.dps * dt);

/** What each area kind does to an enemy inside it, per step. */
const FIELD_EFFECT = {
  field: slowDown,
  fire: burn,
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
    if (effect) forEnemiesIn(world, f.x, f.y, def.radius, (e) => effect(world, e, def, dt));
    if (def.dps && crossed(f.t, dt, STRIKE_RULES.allyTick)) {
      burnAllies(world, f, def);
      if (def.wreck) blastObstacles(world, f.x, f.y, def.radius, def.dps * STRIKE_RULES.allyTick * def.wreck, f.id);
    }
    if (f.t < def.life) keep.push(f);
    else world.events.emit('fieldEnd', { id: f.id, x: f.x, y: f.y });
  }
  world.fields = keep;
}

/** The lance drifts toward the crosshair at a fixed speed (predictable, dodgeable) and scorches the ground. */
function moveLance(world, f, def, dt, input) {
  if (input) {
    const ax = input.tx ?? input.ax, ay = input.ty ?? input.ay;
    const d = Math.hypot(ax - f.x, ay - f.y);
    if (d > 1e-6) {
      const step = Math.min(d, def.follow * dt) / d;
      f.x += (ax - f.x) * step;
      f.y += (ay - f.y) * step;
    }
  }
  if (crossed(f.t, dt, STRIKE_RULES.scorchEvery)) world.decals.push({ x: f.x, y: f.y, r: def.radius * 0.6 });
}

/** Allies standing in friendly fire or under the lance take a share of its damage in ticks. */
function burnAllies(world, f, def) {
  const dmg = def.dps * STRIKE_RULES.allyTick * STRIKE_RULES.allyFieldFrac;
  for (const a of world.allies) {
    if (!a.dead && dist2(a.x, a.y, f.x, f.y) < (def.radius + a.radius) ** 2) damageAlly(world, a, dmg, { friendly: true });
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
    h.damage = 0;
    h.shielded = true;
    world.events.emit('shieldHit', { x: hx, y: hy });
  }
}
