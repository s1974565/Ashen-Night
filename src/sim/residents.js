// People who wait to get away (world.residents, RESIDENTS): they go where whoever put them there sends them, wait, run from the swarm and from a strike that is about to come down, and die of a single
// hit. Whoever dies lies where they fell. It knows nothing of the place: that is director/exodus.js. The crews who work on a site are people.js.
//
// world.residents: null | {list [resident, ...], dead, alarms [{x, y, r, until}], bags, prams, next (id)}; a resident: {x, y, aim, v (u/s it moves at now), pace, path [[x, y], ...] still to go, there (it has arrived),
//   run (s for which it still runs), rx, ry (which way), down (s since it fell, or -1), dead, child, tall, coat (0..1), bag, sits, id, tag (whoever placed it may note something here),
//   kin (of a child: the grown-up it belongs to), how ('hand' | 'arms' | 'up': on the shoulders), lift (how high it is carried), pram (it pushes one)}. A child goes where its grown-up goes, falls with them when it is
//   carried, and is taken along by the next one near when it is not. No machine goes after one. Whoever runs takes a child up, and leaves the pram where it stands (prams: [[x, y, aim], ...]).
// bags: [[x, y], ...] what they dropped as they ran. world.stats: peopleLost, peopleStruck (of them by a strike of the player's).
// Events: residentsHit {x, y, n, by: 'strike' | 'swarm' | 'blast'}.
import { RESIDENTS as R } from '../config/index.js';
import { dist2 } from '../core/math.js';
import { countLost } from './people.js';
import { resolveObstacles } from './terrain.js';

export const openResidents = (world) => (world.residents ??= { list: [], dead: 0, alarms: [], bags: [], prams: [], next: 1 });

/** Put one down at (x, y); `path`: the places it goes to, one after another. */
export function addResident(world, x, y, path = [], o = {}) {
  const { rng } = world, all = openResidents(world);
  if (all.list.length >= R.most) return null;
  const child = !!o.child, r = { x, y, aim: rng.range(-Math.PI, Math.PI), v: 0, pace: rng.range(...R.walk), path, there: !path.length, run: 0, rx: 0, ry: 0, down: -1, dead: false, hp: 1, radius: R.radius, child,
    tall: rng.range(...R.tall) * (child ? R.child.tall : 1), coat: rng.next(), bag: !child && rng.chance(R.bag), id: all.next++, tag: null, ...o };
  all.list.push(r);
  return r;
}

/** A child that belongs to `kin`, at their side or carried. */
export function addChild(world, kin, how = 'hand', o = {}) {
  const r = kin && addResident(world, kin.x, kin.y, [], { child: true, ...o });
  if (r) Object.assign(r, { kin, how, tag: 'kin', side: world.rng.chance(0.5) ? 1 : -1 });
  return r;
}

export function send(r, path, pace = r.pace) {
  r.path = path;
  r.there = !path.length;
  r.pace = pace;
}

/** Everybody still alive within r of (x, y): how many; `fn` for each. */
export function residentsIn(world, x, y, r, fn = null) {
  let n = 0;
  for (const p of world.residents?.list ?? []) {
    if (p.dead || dist2(p.x, p.y, x, y) > (r + p.radius) ** 2) continue;
    n++;
    fn?.(p);
  }
  return n;
}

/** How many stand where test(x, y) is true. */
export const residentsWhere = (world, test) => world.residents?.list.reduce((n, p) => n + (!p.dead && test(p.x, p.y) ? 1 : 0), 0) ?? 0;

function die(world, p, by) {
  p.dead = true;
  p.hp = 0;
  p.down = 0;
  p.v = 0;
  if (p.lift) { p.x += 7; p.lift = 0; }
  world.residents.dead++;
  countLost(world, by === 'strike');
}

/** With them falls whom they carry. */
function dieWith(world, p, by) {
  die(world, p, by);
  if (p.carries && !p.carries.dead && p.carries.kin === p && p.carries.lift) die(world, p.carries, by);
}

/** One of them is hit by a machine of the swarm. */
export function killResident(world, p) {
  if (p.dead || p.child) return;
  dieWith(world, p, 'swarm');
  world.events.emit('residentsHit', { x: p.x, y: p.y, n: 1, by: 'swarm' });
}

/** Whatever goes off at (x, y) kills everybody within r of it but those for whom safe(p); returns how many. */
export function hitResidents(world, x, y, r, by, safe = () => false) {
  if (!world.residents) return 0;
  let n = 0;
  residentsIn(world, x, y, r, (p) => { if (!p.dead && !safe(p)) { dieWith(world, p, by); n++; } });
  if (n) world.events.emit('residentsHit', { x, y, n, by });
  return n;
}

/** The nearest one to (x, y) within `reach`, or null. */
export function nearestResident(world, x, y, reach) {
  let best = null, bd = reach * reach;
  for (const p of world.residents?.list ?? []) {
    const d = p.dead || p.child ? Infinity : dist2(p.x, p.y, x, y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

/** A strike is about to come down around (x, y): whoever is in there runs out of it, until `until`. */
export function warnResidents(world, x, y, r, until) {
  if (!world.residents) return;
  world.residents.alarms.push({ x, y, r, until });
  for (const p of world.residents.list) p.look = 0;
}

/** Those within r of (x, y) go a few steps away from it, for so many s; they drop nothing and nobody else is frightened. */
export function stepBack(world, x, y, r, time) {
  for (const p of world.residents?.list ?? []) {
    const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1;
    if (!p.dead && p.run <= 0 && d < r) Object.assign(p, { run: time, rx: dx / d, ry: dy / d });
  }
}

/** What somebody is afraid of: a machine outside the line that holds only when it is close. */
const feared = ({ ward }, e, d) => d < R.fear.beyond ** 2 || !ward || ward.broken || ward.inside(e.x, e.y);

/** Which way one runs, if it sees a reason to: out of a strike, and never toward the nearest machine. */
function lookAround(world, p) {
  let ax = 0, ay = 0, near = null, nd = R.fear.enemy ** 2;
  world.forEnemiesNear(p.x, p.y, R.fear.enemy, (e) => {
    const d = e.dead ? Infinity : dist2(e.x, e.y, p.x, p.y);
    if (d < nd) { nd = d; near = e; }
  });
  for (const a of world.residents.alarms) {
    const dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy) || 1;
    if (world.time > a.until || d > a.r + R.fear.strike) continue;
    ax += dx / d;
    ay += dy / d;
  }
  if (near && feared(world, near, nd)) {
    const dx = p.x - near.x, dy = p.y - near.y, d = Math.hypot(dx, dy) || 1, k = ax || ay ? 0.9 : 1;
    ax += (dx / d) * k;
    ay += (dy / d) * k;
  }
  const long = Math.hypot(ax, ay), all = world.residents;
  if (!long) return;
  if (p.run <= 0) {
    leavePram(world, p);
    if (p.bag) {
      p.bag = false;
      if (all.bags.length < R.bags) all.bags.push([p.x, p.y]);
    }
  }
  p.run = R.fear.calm;
  p.rx = ax / long;
  p.ry = ay / long;
}

/** The pram stays, whoever lay in it is taken up. */
export function leavePram(world, p) {
  if (!p.pram) return;
  p.pram = false;
  world.residents.prams.push([p.x + Math.cos(p.aim) * R.kin.pram, p.y + Math.sin(p.aim) * R.kin.pram, p.aim + world.rng.range(-0.8, 0.8)]);
  addChild(world, p, 'arms', { tall: R.child.baby });
}

/** The next grown-up near a child whose own has fallen. */
function adopt(world, c) {
  let best = null, bd = R.kin.reach ** 2;
  for (const p of world.residents.list) {
    const d = p.dead || p.child ? Infinity : dist2(p.x, p.y, c.x, c.y);
    if (d < bd) { bd = d; best = p; }
  }
  if (best) Object.assign(c, { kin: best, how: 'arms' });
  return best;
}

/** A child goes where its grown-up goes. */
function follow(world, c, dt) {
  if (c.kin.dead && !adopt(world, c)) { c.kin = null; return; }
  const { kin: k, side } = c, K = R.kin, fast = k.v > R.hurry;
  if (fast && c.how === 'up') c.how = 'arms';
  const small = c.tall < K.small, how = fast && small ? 'arms' : c.how, ca = Math.cos(k.aim), sa = Math.sin(k.aim), [on, off, lift] = K[how];
  const x = k.x + ca * on - sa * off * side, y = k.y + sa * on + ca * off * side, dx = x - c.x, dy = y - c.y, d = Math.hypot(dx, dy), step = (k.v + 60) * dt;
  c.held = how;
  if (lift) k.carries = c;
  c.lift = lift * k.tall;
  c.v = lift ? 0 : d > 1.5 ? Math.max(k.v, 20) : k.v;
  c.x = lift || d < step ? x : c.x + (dx / d) * step;
  c.y = lift || d < step ? y : c.y + (dy / d) * step;
  c.aim = lift || k.v ? k.aim : k.aim + 0.5 * side;
  c.sits = !lift && !!k.sits && !k.v;
}

/** Out of the way of the player's machine. */
function giveWay({ player: q }, p) {
  const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 1, by = q.radius + R.shy - d;
  if (by <= 0 || q.mode === 'dropping') return;
  p.x += (dx / d) * by;
  p.y += (dy / d) * by;
}

function move(world, p, dt) {
  const [tx, ty] = p.path[0], dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy), step = p.pace * dt;
  p.aim = Math.atan2(dy, dx);
  p.v = p.pace;
  if (d > step) {
    p.x += (dx / d) * step;
    p.y += (dy / d) * step;
    return;
  }
  p.x = tx;
  p.y = ty;
  p.path.shift();
  p.there = !p.path.length;
}

export function updateResidents(world, dt) {
  const all = world.residents;
  if (!all) return;
  const { w, h } = world.arena;
  if (all.alarms.length) all.alarms = all.alarms.filter((a) => a.until > world.time);
  for (const p of all.list) {
    if (p.dead) { p.down += dt; continue; }
    if (p.kin) { follow(world, p, dt); if (p.kin) continue; }
    p.look = (p.look ?? (p.id % 16) / 16 * R.look) - dt;
    if (p.look <= 0) { p.look = R.look; lookAround(world, p); }
    if (p.run > 0) {
      p.run -= dt;
      p.v = R.run * (p.child ? 0.8 : 1);
      p.aim = Math.atan2(p.ry, p.rx);
      p.x = Math.min(w - 30, Math.max(30, p.x + p.rx * p.v * dt));
      p.y = Math.min(h + 200, Math.max(30, p.y + p.ry * p.v * dt));
      resolveObstacles(world.map, p, p.radius);
    } else if (p.path.length) move(world, p, dt);
    else p.v = 0;
    giveWay(world, p);
  }
}

/** Take out those who are gone for good (into a train, a house): pred(resident). */
export function removeResidents(world, pred) {
  const all = world.residents;
  all.list = all.list.filter((p) => !pred(p));
}
