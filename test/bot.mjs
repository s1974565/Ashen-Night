// A simple scripted player used by tests: kites in a circle, shoots the nearest enemy, calls strikes,
// grabs caches, works side objectives in quiet moments, takes perk offers and, with opts.extractAt,
// calls the dropship from that wave and boards it; once a night is won it goes home as soon as it is quiet, or after opts.stays s. opts.human models keyboard and mouse timing.
// opts.wary (and always at a line of doors): it calls no strike where that
// would hit itself, a turret or what it holds (sim/underfire.ts), and as few allies as it can, and walks out of what it has called; without that it aims at the nearest machine, whoever stands there.
// Three ways to play a night, as opts: GOOD, CARELESS (throws strikes at what is nearest, whoever of ours stands by, and looks out for blows, beams and rings only half of the time) and IDLE (does nothing at all).
import { markOn, spotFrom } from '../src/sim/combat.ts';
import { emptyInput } from '../src/sim/world.ts';
import { CANYON, DEFENCE, GAME, STRIKES, ENEMIES, PLAYER, RAMPART } from '../src/config/index.ts';
import { NAV } from '../src/config/world/maps.ts';
import { alongGate, behindGate, besideGate } from '../src/core/world/gate.ts';
import { DEFENCE_RECIPE } from '../src/config/missions/defence.ts';
import { footing, heightAt, lineOfSight, reachable } from '../src/sim/terrain.ts';
import { wallOf } from '../src/sim/director.ts';
import { nearestOn, onRoad } from '../src/sim/director/convoy/road.ts';
import { availableStrikes, mechWanted, strikeCooldown } from '../src/sim/calls.ts';
import { wayOut } from '../src/core/world/roof.ts';
import { fallOver, underRoof } from '../src/sim/roof.ts';
import { collectDanger, dangerPush } from '../src/sim/squad/danger.ts';
import { oursUnder } from '../src/sim/underfire.ts';
import { judge } from '../src/sim/ward.ts';
import { inFlight } from '../src/sim/player.ts';
import { SIDES } from '../src/config/index.ts';

export const HUMAN = { look: 0.25, err: 0.035, pause: 1 };
export const GOOD = { human: HUMAN }, CARELESS = { human: { look: 0.5, err: 0.09, pause: 1.4 }, careless: true }, IDLE = { idle: true };
const HEED = 6; // s after which a careless player makes up their mind again whether to look out

const OUT = [0, 0];

export function createBot(opts = {}) {
  const H = opts.human;
  let n = 0;
  const wobble = () => { n++; const v = Math.sin(n * 12.9898) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
  let codeQueue = [];
  let holding = false, waited = 0, nextKey = 0, throwAt = 0;
  const pilot = H && humanPilot(H, wobble, opts.initialYaw);
  const last = { x: 0, y: 0, wakes: opts.wakes !== false }, mind = { until: 0, heeds: true };
  return (world) => {
    const inp = emptyInput();
    if (opts.idle) return inp;
    const p = world.player, wary = !opts.careless && (opts.wary || !!world.defence); // whoever stands on a bridge full of friends looks where the shells go
    if (opts.careless && world.time >= mind.until) Object.assign(mind, { until: world.time + HEED, heeds: wobble() > 0 });
    let best = null, bd = Infinity;
    for (const e of world.enemies) {
      const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    const t = world.time;
    // goal: objective (nest / boss) or a slow circle; plus repulsion from nearby enemies and telegraphs
    let gx = world.arena.w / 2 + Math.cos(t * 0.4) * 400, gy = world.arena.h / 2 + Math.sin(t * 0.4) * 400;
    const aside = world.defence && mind.heeds && stepAside(world, p, last);
    if (world.defence) [gx, gy] = aside || standAt(world);
    const running = world.defence && (world.defence.phase === 'fallback' || inFlight(p)); // for the next door, whatever is behind
    if (world.rampart) [gx, gy] = onRampart(world);
    if (world.works) [gx, gy] = behindWall(world);
    const canyon = world.map.anchors.rooms && !world.dawn && canyonGoal(world, last, best);
    const nest = world.breach ? siegeTarget(world) : canyon ? canyon.target : world.enemies.find((e) => e.objective || e.type === 'heap');
    if (nest) { gx = nest.x; gy = nest.y; }
    if (canyon?.at) [gx, gy] = canyon.at;
    if (world.breach) [gx, gy] = siegeSpot(world, nest);
    if (world.exodus && !world.dawn) [gx, gy] = beforeStation(world);
    if (world.convoy && !world.dawn) [gx, gy] = besideConvoy(world, nest, H && last);
    if (world.boss && !world.boss.dead && !world.defence && !world.breach && !world.rampart && !(canyon && Math.hypot(world.boss.x - p.x, world.boss.y - p.y) > 500)) { gx = world.boss.x + (p.x - world.boss.x) * 1.5; gy = world.boss.y + (p.y - world.boss.y) * 1.5; }
    // a quiet moment: go and grab a nearby supply cache
    const cache = !world.convoy && bd > 300 * 300 && world.map.caches?.find((c) => !c.taken && (c.x - p.x) ** 2 + (c.y - p.y) ** 2 < 500 * 500);
    if (cache && !world.works) { gx = cache.x; gy = cache.y; }
    const side = !world.convoy && !world.boss && !nest && !canyon?.at && world.sides.find((s) => s.state === 'active' && (bd > 220 * 220 || Math.hypot(s.x - p.x, s.y - p.y) < s.r + 200)); // so near to one it stays, whoever comes
    if (side && !world.works) { gx = side.x; gy = side.y; }
    const asleep = canyon && world.signal?.state === 'calls' && last.wakes && toWake(world, last, H);
    if (asleep) [gx, gy] = asleep;
    const x = world.extract;
    if (x && (x.state === 'inbound' || x.state === 'boarding')) { gx = x.x; gy = x.y; }
    if (world.lift && (world.after.calm || world.time > world.after.at + (opts.stays ?? 20))) { // home
      const [x, y] = world.map.anchors.rooms ? wayTo(p, world.lift.x, world.lift.y) : home(world);
      gx = p.x + (x - p.x) * 4; gy = p.y + (y - p.y) * 4;
    }
    const dome = !running && !world.convoy && !world.lift && world.domes?.find((d) => Math.hypot(d.x - p.x, d.y - p.y) < 500); // it fights from inside while it holds
    if (dome) { gx = dome.x; gy = dome.y; }
    const mech = p.mode === 'pilot' && nearestMech(world); // nothing else counts for a pilot
    if (mech) { gx = p.x + (mech.x - p.x) * 6; gy = p.y + (mech.y - p.y) * 6; }
    let ox = 0, oy = 0;
    for (const e of world.enemies) {
      const dx = p.x - e.x, dy = p.y - e.y, d2 = dx * dx + dy * dy;
      if (d2 < 160 * 160 && d2 > 1) { ox += (dx / d2) * 60; oy += (dy / d2) * 60; }
    }
    const most = world.convoy ? 1.5 / Math.max(1.5, Math.hypot(ox, oy)) : 1; // beside the convoy it gives way to a crowd, but does not leave
    let mx = (gx - p.x) / (running || world.defence ? 60 : 400) + ox * most * (running ? 0.3 : 1), my = (gy - p.y) / (running || world.defence ? 60 : 400) + oy * most * (running ? 0.3 : 1);
    for (const h of world.hazards) {
      if (h.kind !== 'circle' || !mind.heeds) continue;
      const dx = p.x - h.x, dy = p.y - h.y, d = Math.hypot(dx, dy) || 1;
      if (d < h.r + 40) { mx += (dx / d) * 4; my += (dy / d) * 4; }
    }
    if (world.map.anchors.rooms) { // held up behind something: it goes round it for a moment
      if (Math.hypot(p.x - (last.sx ?? 0), p.y - (last.sy ?? 0)) > 60 || Math.hypot(gx - p.x, gy - p.y) < 90) Object.assign(last, { sx: p.x, sy: p.y, since: t });
      if (t - last.since > 1.2) Object.assign(last, { round: t + 1.1, hand: -(last.hand ?? 1), since: t });
      if (t < last.round) [mx, my] = [-my * last.hand - mx * 0.3, mx * last.hand - my * 0.3];
    }
    if ((wary || (opts.careless && mind.heeds)) && !mech && !(world.defence && inFlight(p))) {
      collectDanger(world.defence ? { ...world, hazards: world.hazards.filter((h) => !(aside && isGiantBeam(h))) } : world);
      if (dangerPush(p.x, p.y, p.radius, OUT)) { const l = Math.hypot(...OUT) || 1; mx += (OUT[0] / l) * 6; my += (OUT[1] / l) * 6; }
    }
    const over = fallOver(world, p.x, p.y), step = Math.hypot(mx, my) || 1;
    if (over) { const { dx, dy } = wayOut(over.fall.panel, p.x, p.y); [mx, my] = [dx, dy]; } // the roof comes down on it
    else if (fallOver(world, p.x + (mx / step) * 90, p.y + (my / step) * 90)) mx = my = 0;
    if (world.defence && !world.dawn) [mx, my] = notOver(world, p, mx, my);
    inp.mx = mx; inp.my = my;
    const boss = world.boss;
    if (boss && !boss.dead && (boss.x - p.x) ** 2 + (boss.y - p.y) ** 2 < (world.defence ? 1600 : 650) ** 2 && bd > 120 * 120) best = boss;
    if (nest && (nest.x - p.x) ** 2 + (nest.y - p.y) ** 2 < 600 * 600 && !(canyon && (bd < 130 * 130 || best === boss))) best = nest;
    const priority = best && (best === nest || best === boss);
    if (pilot) pilot.aim(world, inp, best, priority);
    else if (best) {
      const mark = aimedAt(p, best);
      inp.ax = mark.x; inp.ay = mark.y; inp.pitch = pitchAt(world, p, best, mark);
      inp.fire = true;
      inp.alt = (priority || bd < 400 * 400) && !(wary && world.trucks.some((o) => o.state !== 'lost' && Math.hypot(o.x - best.x, o.y - best.y) < 200));
    } else { inp.ax = p.x + 100; inp.ay = p.y; }
    if (world.picks) inp.pick = Math.floor(world.time) % world.picks.options.length;
    if (opts.extractAt && world.canExtract && world.endless.wave >= opts.extractAt) inp.extract = true;
    if (world.objectiveTarget) { inp.ax = world.objectiveTarget.x; inp.ay = world.objectiveTarget.y; }
    if (pilot || !world.call.ready) {
      inp.dash = p.dashCd <= 0 && (bd < 60 * 60 || (!pilot && priority) || (running && !inFlight(p)));
      inp.jump = inFlight(p) ? p.vz < 60 : stoppedByLow(world, p, inp, last) || (!!world.defence && mind.heeds && ringComes(world, p));
      if (pilot) pilot.move(world, inp, running || aside || over);
      Object.assign(last, { x: p.x, y: p.y });
    }
    // strike usage
    if (world.call.ready) {
      holding = false;
      if (pilot) inp.fire = inp.alt = false;
      if (t < throwAt) return inp;
      if (world.call.ready === 'mechdrop' || world.call.ready === 'armada' || (world.call.ready === 'resupply' && best)) return Object.assign(inp, atFeet(p, inp), { fire: false, throwPressed: true });
      if (wary) return throwWary(world, inp, best, (waited += GAME.fixedDt));
      const far = Math.min(1, 900 / Math.max(1, Math.hypot(inp.ax - p.x, inp.ay - p.y))), d = Math.hypot(inp.ax - p.x, inp.ay - p.y) || 1, more = world.works && !world.ward.broken ? 260 : 0;
      if (more && best) { inp.ax += ((inp.ax - p.x) / d) * more; inp.ay += ((inp.ay - p.y) / d) * more; } // over the wall, not onto it
      const { barred, people } = judge(world, world.call.ready, { x: p.x + (inp.ax - p.x) * far, y: p.y + (inp.ay - p.y) * far }, (inp.ax - p.x) / d, (inp.ay - p.y) / d);
      inp.throwPressed = !barred && !people;
      if (barred || people) Object.assign(inp, { fire: false });
      return inp;
    }
    const lost = mechWanted(world);
    const fleet = world.fleet?.firing && !world.fleet.called;
    if (!holding && (lost || fleet || (best && (priority || bd < 500 * 500) && !underRoof(world, best.x, best.y)))) {
      const id = lost ? 'mechdrop' : availableStrikes(world).find((s) => strikeCooldown(world, s) <= 0);
      if (id) { codeQueue = [...STRIKES[id].code]; holding = true; nextKey = t + (H ? 0.38 + wobble() * 0.18 : 0); }
    }
    if (holding) {
      inp.fire = false;
      if (!codeQueue.length) holding = false;
      else if (t >= nextKey) {
        inp.codes = [codeQueue.shift()];
        if (H) {
          nextKey = t + 0.095 + wobble() * 0.045;
          if (!codeQueue.length) throwAt = t + 0.85 + wobble() * 0.45;
        }
      }
    }
    if (!world.call.ready) waited = 0;
    return inp;
  };
}

// Equal-frequency bins of trigger holds and ordinary gaps (s) from one recorded convoy game.
const BURSTS = [0.22, 0.48, 1.01, 2.03, 3.5, 5.23, 8.69, 14.87];
const GAPS = [0.11, 0.14, 0.19, 0.37, 0.57, 0.97, 1.49, 4.43];
const turnBy = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function humanPilot(skill, wobble, yaw) {
  let pitch = 0, target = null, look = 0, dx = 0, dy = 0, firing = false, trigger = 0;
  let direction = 0, walk = 0, idle = false, jump = 0, boost = Infinity;
  const sample = (times) => times[Math.floor((wobble() + 1) * times.length / 2)];

  function aim(world, input, nearest, priority) {
    const { time, player: p } = world;
    yaw ??= p.aim;
    if (time >= look) {
      look = time + skill.look * (1 + 0.35 * wobble());
      target = nearest;
      const nest = world.convoy && !priority && p.mode === 'mech' && roadsideNest(world);
      if (nest) target = nest;
      else if (!priority && nearest) {
        const x = Math.cos(yaw), y = Math.sin(yaw);
        let best = Infinity;
        for (const e of world.enemies) {
          if (e.dead || e.abroad || e.emerge > 0 || e.asleep) continue;
          const u = e.x - p.x, v = e.y - p.y, d = Math.hypot(u, v);
          const cost = d + 680 * (1 - (x * u + y * v) / Math.max(1, d));
          if (cost < best) { best = cost; target = e; }
        }
      }
      dx = skill.err * wobble(); dy = skill.err * wobble();
    }
    if (time >= trigger) {
      firing = !firing;
      trigger = time + (firing ? sample(BURSTS) : sample(GAPS) * (skill.pause ?? 1));
    }
    const mark = target && aimedAt(p, target);
    const angle = mark ? Math.atan2(mark.y - p.y, mark.x - p.x) + dx : Math.atan2(input.my, input.mx);
    const tilt = mark ? pitchAt(world, p, target, mark) + dy : 0;
    const a = turnBy(angle - yaw), b = tilt - pitch, gap = Math.hypot(a, b);
    const step = Math.min(12, 10 / Math.max(0.01, gap)) * GAME.fixedDt;
    yaw += a * step; pitch += b * step;
    const distance = mark ? Math.hypot(mark.x - p.x, mark.y - p.y) : 100;
    input.yaw = yaw; input.pitch = pitch;
    input.ax = p.x + Math.cos(yaw) * distance; input.ay = p.y + Math.sin(yaw) * distance;
    input.fire = firing && !!target && gap < 0.6;
    input.alt = input.fire && gap < 0.18 && distance < PLAYER.mech.rockets.range;
  }

  function move({ player: p, time, abilities }, input, urgent) {
    if (p.mode === 'dropping') return;
    if (p.mode === 'mech' && !urgent && (input.mx || input.my)) {
      if (!p.air && (input.jump || time >= jump)) {
        input.jump = true;
        jump = time + 2.85 + wobble() * 1.4;
        boost = abilities.has('airJump') && wobble() < 0.68 ? time + 0.4 + wobble() * 0.12 : Infinity;
      } else if (time >= boost) {
        input.jump = p.air;
        boost = Infinity;
      }
    }
    if (urgent || input.dash || !(input.mx || input.my)) return;
    if (time >= walk) {
      idle = !idle && wobble() < -0.65;
      walk = time + (idle ? 0.16 : 0.25) * (1 + 0.6 * wobble());
      const key = Math.PI / 4;
      direction = Math.round((Math.atan2(input.my, input.mx) - yaw) / key) * key;
    }
    input.mx = idle ? 0 : Math.cos(yaw + direction);
    input.my = idle ? 0 : Math.sin(yaw + direction);
  }
  return { aim, move };
}

function roadsideNest({ player: p, bases, map, convoy, weapon }) {
  let best, range = Math.min(weapon.range, 1350);
  for (const { core } of bases) {
    if (core.dead || core.screened || nearestOn(convoy.road, core.x, core.y) < convoy.lead - 650) continue;
    const distance = Math.hypot(core.x - p.x, core.y - p.y);
    if (distance >= range || !lineOfSight(map, p.x, p.y, core.x, core.y, p.z + PLAYER.eye.mech)) continue;
    best = core;
    range = distance;
  }
  return best;
}

/** A step ahead of the player, the way they look. */
function atFeet(p, { ax, ay }) {
  const d = Math.hypot(ax - p.x, ay - p.y) || 1;
  return { ax: p.x + ((ax - p.x) / d) * 80, ay: p.y + ((ay - p.y) / d) * 80 };
}

/** The mech that waits for the pilot, or null. */
const nearestMech = ({ pickups, player: p }) => pickups.filter((k) => k.kind === 'mech').sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0] ?? null;

/** Where the armed strike meets the most of the swarm and nothing of ours but, at worst, a few allies who can still get away; with no such place for a while it is put away. */
function throwWary(world, inp, best, waited) {
  const p = world.player, id = world.call.ready, harmless = !oursUnder(world, id, p, 1, 0), heap = world.enemies.find((e) => e.type === 'heap' && !e.dead && Math.hypot(e.x - p.x, e.y - p.y) < 1100);
  const base = heap ? Math.atan2(heap.y - p.y, heap.x - p.x) : Math.atan2(inp.ay - p.y, inp.ax - p.x);
  let top = null, most = 0;
  if (!harmless) {
    if (Math.round(waited / GAME.fixedDt) % 12 !== 1) return Object.assign(inp, { fire: false });
    for (let i = -5; i <= 5; i++) for (let d = 100; d <= 890; d += 79) {
      const a = base + i * 0.22, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d, def = world.arsenal[id], lane = def.jet ? def.length / 2 : 0;
      const ours = oursUnder(world, id, { x, y }, Math.cos(a), Math.sin(a));
      if (ours.me || ours.turrets.length || ours.sites.length || ours.walls.length || underRoof(world, x, y)) continue;
      const cx = x + Math.cos(a) * lane, cy = y + Math.sin(a) * lane, r = (def.spread ?? def.seek ?? lane) + 60;
      const n = world.enemies.reduce((sum, e) => sum + ((e.x - cx) ** 2 + (e.y - cy) ** 2 < r * r ? (e.type === 'heap' ? 80 : 1) : 0), 0) - ours.allies.length * 2;
      const { barred, people } = judge(world, id, { x, y }, Math.cos(a), Math.sin(a));
      if (n > most && !barred && !people) { most = n; top = { x, y }; }
    }
    if (!top) return Object.assign(inp, { fire: false, cancel: waited > 2 });
    Object.assign(inp, { ax: top.x, ay: top.y });
  }
  return Object.assign(inp, { fire: false, throwPressed: !!best });
}

/** Held up by something a jump clears, right ahead. */
function stoppedByLow(world, p, { mx, my }, last) {
  const speed = Math.hypot(p.vx, p.vy), want = Math.hypot(mx, my);
  if (p.air || speed < 60 || Math.hypot(p.x - last.x, p.y - last.y) > speed * GAME.fixedDt * 0.5) return false;
  return !!footing(world.map, p.x + (mx / want) * 10, p.y + (my / want) * 10, p.radius, 40);
}

/** In the fortress of the first night: up and down on the edge of the outer wall, on the inner one's side of the yard once a stretch is down, and before the shelter in the end. */
function onRampart({ rampart: { broken }, rally, arena, time }) {
  if (broken && rally) return [rally[0] + Math.sin(time * 0.35) * 160, rally[1] + Math.cos(time * 0.5) * 50];
  const { middle: [mx, my], outer: { r } } = RAMPART, a = Math.sin(time * 0.12) * 0.2;
  return [mx * arena.w + Math.sin(a) * r, my * arena.h - Math.cos(a) * r];
}

/** At the power complex: behind the piece of the wall that is in most trouble, and once the swarm is inside between it and what it is after. */
function behindWall(world) {
  const { works, ward, map: { anchors: { works: { ring } } }, player: p } = world, at = (x, y, back) => { const a = Math.atan2(y - ring.y, x - ring.x); return [x - Math.cos(a) * back, y - Math.sin(a) * back]; };
  if (ward.broken) {
    const core = world.structures.filter((s) => s.hp > 0).reduce((a, b) => (a && a.hp / a.maxHp <= b.hp / b.maxHp ? a : b), null) ?? p;
    return [core.x + Math.cos(world.time * 0.4) * 150, core.y - 130 + Math.sin(world.time * 0.4) * 100];
  }
  let worst = null, most = -Infinity;
  for (const { o } of works.pieces) {
    const d = Math.hypot(o.x - p.x, o.y - p.y), near = world.enemies.reduce((n, e) => n + (Math.abs(e.x - o.x) < 200 && Math.abs(e.y - o.y) < 200 ? 1 : 0), 0);
    const v = near * (o.dead ? 3 : 2 - o.hp / o.maxHp) - d / 60;
    if (v > most) { most = v; worst = o; }
  }
  return at(worst.x, worst.y, worst.dead ? 170 : 90);
}

/** The rooms of the canyon as a graph: for every way the two rooms it joins and the points between, and from room to room the next way to take. */
const ROOMS = (() => {
  const { rooms, ways } = CANYON, n = rooms.length, room = (x, y) => rooms.findIndex(([[a, b]]) => a === x && b === y);
  const next = rooms.map(() => Array(n).fill(null)), far = rooms.map((_, i) => rooms.map((__, j) => (i === j ? 0 : Infinity)));
  for (const w of ways) {
    const i = room(...w[0]), j = room(...w.at(-1)), l = w.reduce((s, p, k) => (k ? s + Math.hypot(p[0] - w[k - 1][0], p[1] - w[k - 1][1]) : 0), 0);
    Object.assign(far[i], { [j]: l }); Object.assign(far[j], { [i]: l });
    next[i][j] = { to: j, points: w }; next[j][i] = { to: i, points: [...w].reverse() };
  }
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (far[i][k] + far[k][j] < far[i][j]) { far[i][j] = far[i][k] + far[k][j]; next[i][j] = next[i][k]; }
  return { next, far, near: (x, y) => rooms.reduce((a, [[u, v], r], i) => { const d = Math.hypot(u - x, v - y) - r; return d < a.d ? { d, i } : a; }, { d: Infinity }).i };
})();

/** Where to go next in the canyon on the way to (x, y). */
function wayTo(p, x, y) {
  const from = ROOMS.near(p.x, p.y), to = ROOMS.near(x, y);
  if (from === to) return [x, y];
  const { points } = ROOMS.next[from][to], k = points.reduce((a, q, i) => (Math.hypot(q[0] - p.x, q[1] - p.y) < Math.hypot(points[a][0] - p.x, points[a][1] - p.y) ? i : a), 0);
  const [a, b] = [points[k], points[Math.min(k + 1, points.length - 1)]], on = (p.x - a[0]) * (b[0] - a[0]) + (p.y - a[1]) * (b[1] - a[1]) > 0 || Math.hypot(a[0] - p.x, a[1] - p.y) < 90;
  return on ? b : a;
}

/** In the canyon: the nest with the shortest way to it, the mother last; of hers the glands first. It keeps to the ways, and before what it shoots at it circles. */
function toWake(world, last, human) {
  const p = world.player, from = ROOMS.near(p.x, p.y), way = (s) => ROOMS.far[from][ROOMS.near(s.x, s.y)] + Math.hypot(s.x - p.x, s.y - p.y) * 0.1 - (s === last.wake ? 300 : 0);
  const side = world.sides.filter((s) => s.state === 'active' && SIDES[s.kind].near === 'position' && !last.skipped?.has(s)).sort((a, b) => way(a) - way(b))[0];
  if (!side) return null;
  if (human) {
    const d = Math.hypot(side.x - p.x, side.y - p.y);
    if (d > 1200 && last.wake !== side) return null;
    if (last.wake !== side || d < last.distance - 60) { last.distance = d; last.until = world.time + 12; }
    if (world.time > last.until) {
      (last.skipped ??= new Set()).add(side);
      return null;
    }
  }
  last.wake = side;
  if (from !== ROOMS.near(side.x, side.y)) return wayTo(p, side.x, side.y);
  return [p.x + (side.x - p.x) * 5, p.y + (side.y - p.y) * 5]; // it stays there, whoever comes
}

function canyonGoal(world, last, nearest) {
  const p = world.player, from = ROOMS.near(p.x, p.y), order = { nest: 0, greatnest: 1, mothernest: 2 };
  if (world.signal?.state === 'clearing') return { target: nearest, at: nearest && wayTo(p, nearest.x, nearest.y) };
  const way = (e) => ROOMS.far[from][ROOMS.near(e.x, e.y)] + Math.hypot(e.x - p.x, e.y - p.y) * 0.1 + order[e.type] * 1500 - (e === last.goal ? 300 : 0);
  const nest = world.enemies.filter((e) => e.objective).sort((a, b) => way(a) - way(b))[0];
  if (!nest) return { target: null, at: world.signal && wayTo(p, world.signal.x, world.signal.y) }; // what is left is the house that the signal comes from
  last.goal = nest;
  const gland = nest.type === 'mothernest' && world.mother?.shield && world.mother.glands.filter((g) => !g.dead).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  const target = gland || nest, to = ROOMS.near(nest.x, nest.y), d = Math.hypot(target.x - p.x, target.y - p.y), keep = gland ? 330 : nest.type === 'mothernest' ? 520 : 380;
  if (from === to) {
    const a = Math.atan2(p.y - target.y, p.x - target.x) + (d < keep + 150 ? Math.sin(world.time * 0.12) * 0.5 : 0);
    return { target, at: [target.x + Math.cos(a) * keep, target.y + Math.sin(a) * keep] };
  }
  return { target, at: wayTo(p, nest.x, nest.y) };
}

/** The beam of a giant that sweeps along a line, or comes after the player. */
const isGiantBeam = (h) => h.source === 'sweep' || !!h.follow;
/** What such a one comes from as it comes after them: its foot, and before it burns where it will come down. */
const footOf = ({ firing, x, y, x2, y2 }) => (firing ? [x, y] : [x2, y2]);

/**
 * While a giant's beam is on its way to the line that is held. From the bridge of a door: onto the crest of the hill beside it while one runs along the bridge; before one that comes after it to the end farther
 * from that, then, once it is all but there, past it to the other. Elsewhere across its way, toward the middle of the valley, and the other way when that is barred.
 */
function stepAside(world, p, last) {
  const { stands, index, phase } = world.defence, beam = world.hazards.find(isGiantBeam), { deck: [, back], hill: { wide, crest } } = DEFENCE.barrage;
  if (!beam || phase !== 'hold' || inFlight(p)) return null;
  const { sites } = stands[index], gate = sites.reduce((a, b) => (Math.abs(b.x - p.x) < Math.abs(a.x - p.x) ? b : a)), u = alongGate(gate, p.x, p.y), v = behindGate(gate, p.x, p.y);
  const isNew = last.beam !== beam, onHill = Math.abs(u) > gate.half + 30;
  if (isNew) Object.assign(last, { beam, mark: null });
  if (!gate.door || Math.abs(u) > gate.half + wide || v < -crest / 2 || v > (onHill ? crest * 1.5 : back + 4)) {
    if (beam.runs) return null;
    const [ax, ay] = footOf(beam), dx = ax - beam.owner.x, dy = ay - beam.owner.y, d = Math.hypot(dx, dy);
    if (isNew) last.end = u * (dy < 0 ? -1 : 1) > 0 ? 1 : -1;
    if (!last.mark || world.time > last.mark.t + 0.6) {
      if (last.mark && Math.hypot(p.x - last.mark.x, p.y - last.mark.y) < 40) last.end = -last.end;
      last.mark = { x: p.x, y: p.y, t: world.time };
    }
    return [p.x - (dy / d) * last.end * 300, p.y + (dx / d) * last.end * 300];
  }
  const out = gate.half + 70, to = (end, back) => besideGate(gate, end * out, back);
  if (beam.runs) return to(u < 0 ? -1 : 1, onHill ? crest : crest / 2);
  const at = alongGate(gate, ...footOf(beam));
  if (isNew || (onHill && u * last.end > 0 && at * last.end > 0)) last.end = at < 0 ? 1 : -1;
  return onHill && Math.abs(v - crest / 2) > 20 ? to(Math.sign(u), crest / 2) : to(last.end, crest / 2);
}

/** On the hill beside a door that is shut: not over its edge toward the enemy, where nobody comes for one. */
function notOver(world, p, mx, my) {
  const gate = world.structures.find((s) => s.door && !s.open && s.hp > 0 && Math.abs(alongGate(s, p.x, p.y)) < s.half + DEFENCE.barrage.hill.wide + 60 && Math.abs(behindGate(s, p.x, p.y) - 30) < 30);
  if (!gate) return [mx, my];
  const bx = -Math.sin(gate.rot), by = Math.cos(gate.rot), into = Math.max(0, 1 - (mx * bx + my * by)); // the way behind it
  return [mx + bx * into, my + by * into];
}

/** The ring of a giant's stamp is all but there: time to jump. */
const ringComes = (world, p) => !p.air && world.hazards.some((h) => {
  const d = h.kind === 'ring' ? Math.hypot(p.x - h.x, p.y - h.y) - h.r - h.ring.width / 2 : -1;
  return d > 0 && d < h.ring.speed * 0.25;
});

/** In the three-line defence: on the bridge of the gate in most trouble; while everybody falls back up the river, through the next door and on behind it. */
function standAt(world) {
  const { stands, index, phase } = world.defence, p = world.player, { sites, rally } = stands[index];
  const near = (list) => list.reduce((a, b) => (Math.hypot(b.x - p.x, b.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? b : a)), here = near(world.structures.filter((s) => s.door));
  if (!sites[0].door) return p.y < rally[1] - 300 ? upRiver(p, rally) : rally;
  if (phase === 'fallback' || inFlight(p)) return upRiver(p, besideGate(near(sites), 0, 240));
  const trouble = (s) => world.enemies.reduce((n, e) => n + (Math.abs(e.x - s.x) < 500 && Math.abs(e.y - s.y) < 700 ? 1 : 0), 0) * (2 - s.hp / s.maxHp) * (s === here ? 1.6 : 1);
  const worst = sites.reduce((a, b) => (trouble(b) > trouble(a) ? b : a)), u = alongGate(worst, p.x, p.y), v = behindGate(worst, p.x, p.y), H = worst.half;
  if (v < 0) return besideGate(worst, 0, -120); // shut out
  if (v < 100 && Math.abs(u) < H + 70) return besideGate(worst, Math.max(-H * 0.7, Math.min(H * 0.7, Math.sin(world.time * 0.3) * H * 0.7)), 14);
  const side = u < 0 ? -1 : 1, on = Math.abs(u) > H + 30 && Math.abs(u) < H + 110; // over the hill, from behind
  if (here !== worst && behindGate(here, p.x, p.y) < 420) return Math.abs(alongGate(here, p.x, p.y)) < here.half + 40 ? besideGate(here, (alongGate(here, p.x, p.y) < 0 ? -1 : 1) * (here.half + 70), 60) : besideGate(here, (alongGate(here, p.x, p.y) < 0 ? -1 : 1) * (here.half + 70), 470);
  return on ? besideGate(worst, side * (H + 70), v > 110 ? 60 : 50) : besideGate(worst, side * (H + 70), 440);
}

const COURSES = DEFENCE_RECIPE.special.valley.rivers.map((r) => r.map((q) => (Array.isArray(q) ? q : [DEFENCE.lines[q.door[0]].gates[q.door[1]].x, DEFENCE.lines[q.door[0]].gates[q.door[1]].y])));
/** The next bend of the river on the way to a place farther up. */
function upRiver(p, [x, y]) {
  if (Math.hypot(x - p.x, y - p.y) < 420) return [x, y];
  const near = (c) => Math.min(...c.map((q) => Math.hypot(q[0] - p.x, q[1] - p.y))), course = COURSES.reduce((a, b) => (near(b) < near(a) ? b : a));
  const next = course.filter((q) => q[1] > p.y + 90 && q[1] < y).sort((a, b) => a[1] - b[1])[0];
  return next ?? [x, y];
}

/** At the station: just outside its barricades, on the side where most of the swarm presses; among the platforms once they are in. */
function beforeStation(world) {
  const { station: [x, y] } = world.map.anchors, p = world.player, posts = [[-300, -640], [300, -640], [-760, -60], [760, -60], [-760, 640], [760, 640]];
  const press = ([u, v]) => world.enemies.reduce((n, e) => n + (Math.hypot(e.x - x - u, e.y - y - v) < 620 ? 1 : 0), 0) + 40 * (Math.hypot(p.x - x - u, p.y - y - v) < 400);
  const [u, v] = posts.reduce((a, b) => (press(b) > press(a) ? b : a));
  return [x + u, y + v];
}

/** On the convoy's night: ahead of the column, before the heap that shuts the road, as long as there is a strike for it; else back beside a carrier once the swarm is all over them. */
function besideConvoy(world, heap, last) {
  const { convoy: { mid, road }, trucks, time, player: p, enemies } = world, armed = availableStrikes(world).some((s) => STRIKES[s].damage && strikeCooldown(world, s) <= 0);
  const left = trucks.filter((t) => t.state === 'driving'), lead = left[0] ?? mid, t = time * 0.4, side = Math.cos(t) * 150;
  const press = (c) => enemies.reduce((n, e) => n + (Math.abs(e.x - c.x) < 170 && Math.abs(e.y - c.y) < 170 ? 1 : 0), 0) * (1.6 - c.hp / c.maxHp);
  const worst = left.reduce((a, b) => (a && a.n >= press(b) ? a : { c: b, n: press(b) }), null), there = Math.hypot(p.x - lead.x, p.y - lead.y) < 700;
  if (last?.wakes && !world.convoy.over) {
    const goal = roadPost(world, last, heap, worst?.n > 32);
    if (goal) return goal;
  }
  if (heap && armed && heap.s - lead.s < 1300 && (!last || worst?.n < 14)) return [heap.x - mid.hx * 820 - mid.hy * side, heap.y - mid.hy * 820 + mid.hx * side];
  if (worst && worst.n > (there ? 14 : 32)) return [worst.c.x + mid.hx * 90 - mid.hy * side, worst.c.y + mid.hy * 90 + mid.hx * side];
  if (last) {
    const ahead = onRoad(road, Math.min((lead.s ?? 0) + (heap ? 1000 : 0), heap ? heap.s - 400 : road.end), side);
    return [ahead.x, ahead.y];
  }
  const s = Math.min((lead.s ?? 0) + 1500, heap ? heap.s - 430 : Infinity), k = Math.max(1, road.cum.findIndex((c) => c >= s)), [x, y] = road.pts[s >= road.end ? road.pts.length - 1 : k];
  return [x - mid.hy * side * 0.6, y + mid.hx * side * 0.6];
}

/** Take a nearby marked switch once on the way past, then get back on the road ahead of the column. */
function roadPost({ player: p, convoy: { road, lead }, sides, nav, time }, last, heap, crowded) {
  if (!last.post && !crowded && p.mode === 'mech' && time >= (last.lookPost ?? 0)) {
    last.lookPost = time + HUMAN.look;
    last.tried ??= new Set();
    for (const side of sides) {
      if (side.state !== 'active' || SIDES[side.kind].near !== 'position' || last.tried.has(side)) continue;
      const distance = Math.hypot(side.x - p.x, side.y - p.y);
      if (distance > 1200) continue;
      const at = nearestOn(road, side.x, side.y);
      if (at < lead - 150 || at > lead + 1550 || at < nearestOn(road, p.x, p.y) - 300) continue;
      last.tried.add(side);
      const way = nav.toward(side);
      if (way.leads(p.x, p.y)) last.post = { side, at, way, best: distance, until: time + 9, limit: time + 25 };
      break;
    }
  }
  const trip = last.post;
  if (!trip) return null;
  const { side } = trip;
  if (!trip.back) {
    const distance = Math.hypot(side.x - p.x, side.y - p.y);
    // Allow a slow approach through a fight, but leave a blocked switch behind.
    if (distance < trip.best - 80) { trip.best = distance; trip.until = Math.min(time + 9, trip.limit); }
    if (side.state !== 'active' || time > trip.until || lead > trip.at + 350 || (crowded && distance > side.r) || p.mode !== 'mech') {
      trip.at = Math.min(lead + 550, heap ? heap.s - 400 : Infinity);
      trip.back = onRoad(road, trip.at);
      trip.way = nav.toward(trip.back);
      trip.until = time + 8;
    }
  }
  const { x, y } = trip.back ?? side, d = Math.hypot(x - p.x, y - p.y);
  if (trip.back && (d < 180 || time > trip.until || lead > trip.at)) {
    last.post = null;
    return null;
  }
  if (d < side.r) return [p.x + (x - p.x) * 5, p.y + (y - p.y) * 5];
  const [dx, dy] = trip.way.dir(p.x, p.y);
  return [p.x + dx * 800, p.y + dy * 800];
}

/** In a breakthrough: the core of the nearest base before the wall, then the gate that has the least left, its shield and its furnaces; at the end those of the large base and its core. */
function siegeTarget(world) {
  const { base } = world.breach, wall = wallOf(world), p = world.player;
  const least = (list, by) => list.reduce((a, b) => (a && by(a) <= by(b) ? a : b), null);
  const away = (o) => Math.hypot(o.x - p.x, o.y - p.y);
  if (world.breach.lull || world.dawn) return null;
  const outposts = (wall?.bases ?? world.breach.finalBases).filter((b) => b !== base && b.state !== 'done');
  if (outposts.length) return least(outposts, away).core;
  if (wall) return least(least(wall.gates, (g) => g.hp / g.maxHp + (g.shield ? g.shield.hp / g.shield.maxHp : 0) + away(g) / 1e5).furnaces.filter((f) => !f.dead), away);
  if (base.state === 'done') return null;
  return base.core.screened ? least(base.furnaces.filter((f) => !f.dead), away) : base.core;
}

/** Where it stands for that: in front of the target, or on the far side of a furnace of the base from its shield, through the gates of the walls that are open. */
function siegeSpot(world, target) {
  const p = world.player, wall = wallOf(world), t = world.time * 0.4, [rx, ry] = world.rally ?? world.map.anchors.player;
  const { base } = world.breach, out = target && !wall && base.furnaces.includes(target) && !target.sheltered && Math.hypot(target.x - base.x, target.y - base.y);
  let [x, y] = out ? [target.x + ((target.x - base.x) / out) * 330, target.y + ((target.y - base.y) / out) * 330 + Math.cos(t) * 120] : target ? [target.x + Math.cos(t) * 120, target.y + 330] : [rx + Math.cos(t) * 150, ry + 150];
  if (wall && target?.y < wall.y) [x, y] = [wall.gates.reduce((a, b) => (Math.abs(b.x - target.x) < Math.abs(a.x - target.x) ? b : a)).x, wall.y + 200];
  const between = world.breach.lines.find((l) => l.y > y && l.y < p.y - 20);
  if (!between) return [x, y];
  const gate = between.gates.reduce((a, b) => (Math.abs(b.x - p.x) < Math.abs(a.x - p.x) ? b : a));
  return [gate.x, between.y + (Math.abs(gate.x - p.x) > 80 ? 380 : -200)];
}

/** Where a sensible player aims on e, {x, y, up (over its feet)}: a weak point that shows, else where there is most of it, under a front plate. */
function aimedAt(p, e) {
  const { x, y, up } = markOn(e, spotFrom(e, p.x, p.y, true), p.x, p.y);
  return { x: e.x + x, y: e.y + y, up };
}

/** Camera pitch from the player's eye to `mark` (aimedAt) on enemy e. */
function pitchAt(world, p, e, mark) {
  const eye = heightAt(world.map, p.x, p.y) + p.z + PLAYER.eye[p.mode === 'pilot' ? 'pilot' : 'mech'];
  return Math.atan2(heightAt(world.map, e.x, e.y) + mark.up - eye, Math.hypot(mark.x - p.x, mark.y - p.y));
}

/** The next few steps from the player to the carrier that takes them home, around whatever stands in the way: a flood of the walkable ground from there, once. */
let flooded = null;
function home(world) {
  const { map, lift, player: p } = world, { cell } = NAV;
  if (flooded?.lift !== lift) {
    const { mark, cols, rows } = reachable(map), far = new Int32Array(cols * rows).fill(-1), at = (x, y) => Math.floor(y / cell) * cols + Math.floor(x / cell), queue = [at(lift.x, lift.y)];
    far[queue[0]] = 0;
    for (const k of queue) for (const d of [1, -1, cols, -cols]) if (mark[k + d] && far[k + d] < 0) { far[k + d] = far[k] + 1; queue.push(k + d); }
    flooded = { lift, far, cols, at };
  }
  const { far, cols, at } = flooded;
  let k = at(p.x, p.y);
  if (far[k] < 8) return [lift.x, lift.y];
  for (let i = 0; i < 4; i++) k = [k, k + 1, k - 1, k + cols, k - cols].filter((q) => far[q] >= 0).sort((a, b) => far[a] - far[b])[0] ?? k;
  return [(k % cols + 0.5) * cell, (Math.floor(k / cols) + 0.5) * cell];
}
