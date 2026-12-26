// A simple scripted player used by tests: kites in a circle, shoots the nearest enemy, calls strikes,
// grabs caches, works side objectives in quiet moments, takes perk offers and, with opts.extractAt,
// calls the dropship from that wave and boards it. It aims perfectly; opts.human makes it look again only every `look` s, aim `err` rad
// off (its own error each time) and hold fire for part of the time, as a person does.
import { emptyInput } from '../src/sim/world.js';
import { GAME, STRIKES, ENEMIES, PLAYER } from '../src/config/index.js';
import { footing, heightAt } from '../src/sim/terrain.js';
import { wallOf } from '../src/sim/director.js';
import { availableStrikes, strikeCooldown } from '../src/sim/calls.js';

/** A person of middling skill. */
export const HUMAN = { look: 0.4, err: 0.07, fire: 0.8 };

export function createBot(opts = {}) {
  const H = opts.human, seen = { t: -1, e: null, dx: 0, fire: true };
  let n = 0;
  const wobble = () => { n++; const v = Math.sin(n * 12.9898) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
  let codeQueue = [];
  let holding = false;
  const last = { x: 0, y: 0 };
  return (world) => {
    const p = world.player;
    const inp = emptyInput();
    let best = null, bd = Infinity;
    for (const e of world.enemies) {
      const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    const t = world.time;
    // goal: objective (nest / boss) or a slow circle; plus repulsion from nearby enemies and telegraphs
    let gx = world.arena.w / 2 + Math.cos(t * 0.4) * 400, gy = world.arena.h / 2 + Math.sin(t * 0.4) * 400;
    if (world.defence) [gx, gy] = standAt(world);
    const nest = world.breach ? siegeTarget(world) : world.enemies.find((e) => e.objective);
    if (nest) { gx = nest.x; gy = nest.y; }
    if (world.breach) [gx, gy] = siegeSpot(world, nest);
    if (world.boss && !world.boss.dead && !world.defence && !world.breach) { gx = world.boss.x + (p.x - world.boss.x) * 1.5; gy = world.boss.y + (p.y - world.boss.y) * 1.5; }
    // a quiet moment: go and grab a nearby supply cache
    const cache = bd > 300 * 300 && world.map.caches?.find((c) => !c.taken && (c.x - p.x) ** 2 + (c.y - p.y) ** 2 < 500 * 500);
    if (cache) { gx = cache.x; gy = cache.y; }
    const side = !world.boss && !nest && bd > 220 * 220 && world.sides.find((s) => s.state === 'active');
    if (side) { gx = side.x; gy = side.y; }
    const x = world.extract;
    if (x && (x.state === 'inbound' || x.state === 'boarding')) { gx = x.x; gy = x.y; }
    let mx = (gx - p.x) / 400, my = (gy - p.y) / 400;
    for (const e of world.enemies) {
      const dx = p.x - e.x, dy = p.y - e.y, d2 = dx * dx + dy * dy;
      if (d2 < 160 * 160 && d2 > 1) { mx += (dx / d2) * 60; my += (dy / d2) * 60; }
    }
    for (const h of world.hazards) {
      if (h.kind !== 'circle') continue;
      const dx = p.x - h.x, dy = p.y - h.y, d = Math.hypot(dx, dy) || 1;
      if (d < h.r + 40) { mx += (dx / d) * 4; my += (dy / d) * 4; }
    }
    inp.mx = mx; inp.my = my;
    if (world.boss && !world.boss.dead && (world.boss.x - p.x) ** 2 + (world.boss.y - p.y) ** 2 < 650 * 650 && bd > 120 * 120) { best = world.boss; bd = 0; }
    if (nest && (nest.x - p.x) ** 2 + (nest.y - p.y) ** 2 < 600 * 600) { best = nest; bd = 0; }
    if (best) { inp.ax = best.x; inp.ay = best.y; inp.fire = true; inp.alt = bd < 400 * 400; } else { inp.ax = p.x + 100; inp.ay = p.y; }
    if (H && best) { // its eyes stay on one spot between looks
      if (world.time > seen.t || seen.e.dead) Object.assign(seen, { t: world.time + H.look, e: best, dx: wobble() * H.err, dy: wobble() * H.err * 0.4, fire: wobble() < H.fire * 2 - 1 });
      best = seen.e;
      const a = Math.atan2(best.y - p.y, best.x - p.x) + seen.dx, d = Math.hypot(best.x - p.x, best.y - p.y);
      inp.ax = p.x + Math.cos(a) * d; inp.ay = p.y + Math.sin(a) * d; inp.fire = seen.fire;
    }
    if (world.picks) inp.pick = Math.floor(world.time) % world.picks.options.length;
    if (opts.extractAt && world.canExtract && world.endless.wave >= opts.extractAt) inp.extract = true;
    if (world.objectiveTarget) { inp.ax = world.objectiveTarget.x; inp.ay = world.objectiveTarget.y; }
    if (best) inp.pitch = pitchAt(world, p, best, aimFrac(p, best)) + (H ? seen.dy : 0); // weak point, under the plate, or the middle
    // strike usage
    if (world.call.ready) { inp.throwPressed = true; holding = false; return inp; }
    if (!holding && best && bd < 500 * 500) {
      const id = availableStrikes(world).find((s) => strikeCooldown(world, s) <= 0);
      if (id) { codeQueue = [...STRIKES[id].code]; holding = true; }
    }
    if (holding) {
      inp.fire = false;
      if (codeQueue.length) inp.codes = [codeQueue.shift()];
      else holding = false;
    }
    if (bd < 60 * 60 && p.dashCd <= 0) inp.dash = true;
    inp.jump = stoppedByLow(world, p, inp, last);
    Object.assign(last, { x: p.x, y: p.y });
    return inp;
  };
}

/** Held up by something a jump clears, right ahead. */
function stoppedByLow(world, p, { mx, my }, last) {
  const speed = Math.hypot(p.vx, p.vy), want = Math.hypot(mx, my);
  if (p.air || speed < 60 || Math.hypot(p.x - last.x, p.y - last.y) > speed * GAME.fixedDt * 0.5) return false;
  return !!footing(world.map, p.x + (mx / want) * 10, p.y + (my / want) * 10, p.radius, 40);
}

/** In the three-line defence: behind the gate in most trouble, or on the way through the next line while falling back. */
function standAt(world) {
  const { stands, index, phase } = world.defence, p = world.player, { sites, rally } = stands[index];
  const nearest = sites.reduce((a, b) => (Math.abs(b.x - p.x) < Math.abs(a.x - p.x) ? b : a));
  if (phase === 'fallback') return p.y < nearest.y ? [nearest.x, nearest.y + 100] : rally;
  const trouble = (s) => world.enemies.reduce((n, e) => n + (Math.abs(e.x - s.x) < 500 && Math.abs(e.y - s.y) < 700 ? 1 : 0), 0) * (2 - s.hp / s.maxHp) + (s === nearest ? 10 : 0);
  const worst = sites.reduce((a, b) => (trouble(b) > trouble(a) ? b : a));
  return [worst.x, worst.y + 130];
}

/** In a breakthrough: the core of the nearest base before the wall, then the furnaces of the gate that has the least left; at the end those of the large base and its core. */
function siegeTarget(world) {
  const { base } = world.breach, wall = wallOf(world), p = world.player;
  const least = (list, by) => list.reduce((a, b) => (a && by(a) <= by(b) ? a : b), null);
  const away = (o) => Math.hypot(o.x - p.x, o.y - p.y);
  if (world.breach.lull || world.dawn) return null;
  const outposts = (wall?.bases ?? []).filter((b) => b.state !== 'done');
  if (outposts.length) return least(outposts, away).core;
  if (wall) return least(least(wall.gates, (g) => g.hp / g.maxHp + away(g) / 1e5).furnaces.filter((f) => !f.dead), away);
  if (base.state === 'done') return null;
  return base.core.screened ? least(base.furnaces.filter((f) => !f.dead), away) : base.core;
}

/** Where it stands for that: in front of the target, through the gates of the walls that are open. */
function siegeSpot(world, target) {
  const p = world.player, wall = wallOf(world), t = world.time * 0.4, [rx, ry] = world.rally ?? world.map.anchors.player;
  let [x, y] = target ? [target.x + Math.cos(t) * 120, target.y + 330] : [rx + Math.cos(t) * 150, ry + 150];
  if (wall && target?.y < wall.y) [x, y] = [wall.gates.reduce((a, b) => (Math.abs(b.x - target.x) < Math.abs(a.x - target.x) ? b : a)).x, wall.y + 200];
  const between = world.breach.lines.find((l) => l.y > y && l.y < p.y - 20);
  if (!between) return [x, y];
  const gate = between.gates.reduce((a, b) => (Math.abs(b.x - p.x) < Math.abs(a.x - p.x) ? b : a));
  return [gate.x, between.y + (Math.abs(gate.x - p.x) > 80 ? 380 : -200)];
}

/** Where a sensible player aims on e (fraction of its height): a weak point it can see, else under a front plate. */
function aimFrac(p, e) {
  const def = ENEMIES[e.type], w = def.weak;
  const [nx, ny] = [e.x - p.x, e.y - p.y];
  const along = (Math.cos(e.facing) * nx + Math.sin(e.facing) * ny) / (Math.hypot(nx, ny) || 1); // +1: we see its back
  if (w && (w.side === 'any' || (w.side === 'back' ? along : -along) > 0.5)) return (w.band[0] + w.band[1]) / 2;
  if (def.plate && -along > 0.5) return def.plate.band[0] / 2;
  return 0.5;
}

/** Camera pitch from the player's eye to height fraction `frac` of enemy e. */
function pitchAt(world, p, e, frac) {
  const eye = heightAt(world.map, p.x, p.y) + p.z + PLAYER.eye[p.mode === 'pilot' ? 'pilot' : 'mech'];
  const mid = heightAt(world.map, e.x, e.y) + (e.z || 0) + ENEMIES[e.type].height * frac;
  return Math.atan2(mid - eye, Math.hypot(e.x - p.x, e.y - p.y));
}
