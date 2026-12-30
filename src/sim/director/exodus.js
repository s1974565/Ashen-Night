// Everybody who leaves through the station tonight (EXODUS, world.exodus): thousands have gone since the morning, some thousands wait, more come in by the roads. They come out of the hall onto the
// platforms, stand there two and three deep, and get into the train in front of them as long as it stands; its share of those who are out of doors is what one sees, the rest waits inside.
//
// world.exodus: {gone (away in all, from before the night on), tonight (of them since it began), total (who had to leave tonight), hall (still inside), spots [[...] per line], out (how many are out of doors), rushed (the line has given way: all run inside), after (aftermath.js)}.
// Who is where: resident.tag {t (the train of that line), spot, going} on a platform; before the hall 'yard' (in line), 'camp' (by a fire), 'stroll', 'in' (on the way inside). Lost with a train or on the ground: world.residents.dead.
// Events: evacStart, evacHalf, evacMost {left}, evacDone: once each, as so many have gone.
import { EXODUS as E, RESIDENTS as R, STATION as S, TRAIN as T } from '../../config/index.js';
import { insidePolygon } from '../../core/geom.js';
import { addChild, addResident, leavePram, openResidents, removeResidents, send } from '../residents.js';

const OUTSIDE = new Set(['yard', 'camp', 'stroll']); // tags of those before the hall

/** How many of tonight's are not away yet and alive. */
export const stillWaiting = ({ exodus: e, residents }) => Math.max(0, e.total - e.tonight - residents.dead);

/** Enough of them away, and trains that still run: the station did what it was held for. */
export const exodusHeld = (world) => !world.exodus || (world.trains.some((t) => t.state !== 'wreck') && world.exodus.tonight >= E.held * world.exodus.total);

/** Where people stand for the train on a line: `seats` places along its cars, two and three deep on the platforms beside it. */
function placesOf(world, t, rng) {
  const [hallX] = world.map.anchors.station, off = Math.round(t.x - hallX), line = S.lines.indexOf(off), sides = S.platforms.at.filter(([, of]) => of.includes(line)).map(([x]) => Math.sign(x - off)), places = [];
  for (let k = 0; k < T.seats; k++) {
    const car = 1 + (k % T.cars), side = sides[Math.floor(k / T.cars) % sides.length], door = T.doors[Math.floor(k / (T.cars * sides.length)) % T.doors.length], row = Math.floor(k / (T.cars * sides.length * T.doors.length));
    const y = t.nose + (car + 0.5 + door) * T.car, deep = T.half + 11 + (row % 4) * 10 + rng.range(-3, 3);
    places.push({ x: t.x + side * deep, y: y + ((row >> 2) - 1) * 13 + rng.range(-6, 6), door: [t.x + side * (T.half + 1), y], side, who: null, boards: 1.5 + ((row + rng.next()) / Math.ceil(T.seats / (T.cars * sides.length * 2))) * (T.stand - 6) });
  }
  return places;
}

/** From the hall to a place on a platform: out of the back door that lies before it, along its middle and in between the others. */
function wayTo(world, spot, t) {
  const [, hy] = world.map.anchors.station, mid = t.x + spot.side * S.platforms.half * 1.7;
  return { from: [mid + world.rng.range(-14, 14), hy + 74], way: [[mid + world.rng.range(-12, 12), t.nose - 10], [mid + world.rng.range(-12, 12), spot.y - 20], [spot.x, spot.y]] };
}

function toPlatform(world, t, spot, there = false) {
  const { from, way } = wayTo(world, spot, t), e = world.exodus, p = addResident(world, ...(there ? way.at(-1) : from), there ? [] : way);
  if (!p) return false;
  p.pace *= 1.25;
  p.aim = spot.side > 0 ? Math.PI : 0;
  p.tag = { t, spot };
  spot.who = p;
  e.hall--;
  family(world, p, E.kin.platform);
  return true;
}

/** Some have a child with them: by the hand, in their arms, on their shoulders, or in a pram. */
function family(world, p, chance) {
  const { rng, exodus: e } = world;
  if (!p || !rng.chance(chance)) return;
  const roll = rng.next();
  if (roll < E.kin.pram && !p.sits) {
    Object.assign(p, { pram: true, bag: false });
    return;
  }
  for (let n = rng.chance(E.kin.two) ? 2 : 1; n > 0; n--) {
    const small = rng.chance(0.5);
    if (addChild(world, p, p.sits || !small || n === 2 ? 'hand' : roll < 0.55 ? 'arms' : 'up', { tall: small ? rng.range(0.5, 0.58) : rng.range(0.62, 0.74) })) e.hall--;
  }
}

export function setupExodus(world) {
  const { station } = world.map.anchors;
  if (!station) return;
  openResidents(world);
  const e = world.exodus = { gone: E.gone, tonight: 0, total: E.waiting, hall: E.waiting, spots: [], flow: 0, late: 0, news: 0 }, { rng } = world, [hx, hy] = station;
  for (const t of world.trains) e.spots.push(placesOf(world, t, rng));
  world.trains.forEach((t, i) => e.spots[i].forEach((spot) => { if (rng.chance(0.86)) toPlatform(world, t, spot, true); }));
  for (let k = 0; k < E.forecourt; k++) { // in line for the doors, five by five, along the tapes of the tables
    const file = k % 20, row = Math.floor(k / 20), out = (file < 10 ? -1 : 1) * (40 + (file % 10) * 11.5), p = addResident(world, hx + out + rng.range(-4, 4), hy - 96 - row * 11 - rng.range(0, 7), []);
    if (p) Object.assign(p, { tag: 'yard', aim: Math.PI / 2 + rng.range(-0.7, 0.7) });
    family(world, p, E.kin.yard);
    e.hall--;
  }
  const { line } = world.map.anchors, camps = (world.map.anchors.camps ?? []).filter(([fx, fy]) => insidePolygon(line, fx, fy)); // who camped farther out has come in
  for (const [fx, fy] of camps) for (let k = rng.int(...E.camp); k > 0; k--) { // around the fires, on crates and their luggage, and between the tents
    const a = rng.range(-Math.PI, Math.PI), near = rng.chance(0.55), d = near ? rng.range(22, 34) : rng.range(44, 104), p = addResident(world, fx + Math.cos(a) * d, fy + Math.sin(a) * d * 0.85, [], { bag: false });
    if (p) Object.assign(p, { tag: near ? 'camp' : 'stroll', aim: near ? a + Math.PI + rng.range(-0.3, 0.3) : rng.range(-3, 3), sits: rng.chance(near ? 0.7 : 0.3), home: [fx, fy] });
    family(world, p, E.kin.camp);
    e.hall--;
  }
}

/** Those before the hall go in one after another, and others come by the roads. */
function yard(world, e, dt) {
  const { rng, residents } = world, [hx, hy] = world.map.anchors.station;
  for (const p of residents.list) if (p.run > 0 && OUTSIDE.has(p.tag) && !p.dead) intoHall(world, p); // whoever has had to run does not go back and wait
  e.late -= dt;
  if (e.late <= 0 && world.time < E.late.until && e.hall > E.present) {
    e.late = E.late.every;
    const [u, v] = rng.pick(E.late.from), n = rng.int(...E.late.n);
    for (let i = 0; i < n; i++) {
      const p = addResident(world, hx + u + rng.range(-20, 20), hy + v + rng.range(-20, 20), [[hx + rng.range(-200, 200), hy + -300], [hx + rng.range(-220, 220), hy - 80 - rng.next() * 90]]);
      if (p) { p.tag = 'yard'; e.hall--; family(world, p, E.kin.road); }
    }
  }
  e.enter = (e.enter ?? 0) + dt * 0.7;
  if (e.enter < 1) return;
  e.enter = 0;
  const idle = (tag) => residents.list.find((p) => p.tag === tag && p.there && !p.dead && p.run <= 0), next = idle('yard') ?? idle('camp') ?? idle('stroll'), one = rng.pick(residents.list);
  if (one?.tag === 'stroll' && !one.dead && one.there && !one.sits && one.run <= 0) send(one, [[one.home[0] + rng.range(-110, 110), one.home[1] + rng.range(-90, 90)]]); // there and back between the tents
  if (next) { send(next, [[hx + Math.sign(next.x - hx) * Math.min(Math.abs(next.x - hx), 40), hy - 66], [hx, hy - 40]]); next.tag = 'in'; }
}

/** Into the train that stands there, everybody at their time; and back to their places after they have run. */
function board(world, e) {
  let left = 0;
  for (const p of world.residents.list) {
    const { tag } = p;
    if (p.kin) continue; // with its grown-up, below
    if (p.dead) {
      if (tag?.spot?.who === p) tag.spot.who = null;
      continue;
    }
    if (tag === 'in' && p.there) { p.left = true; e.hall++; left++; continue; }
    if (!tag?.spot || p.run > 0) continue;
    const { t, spot } = tag;
    if (t.state === 'wreck') { // this line is shut: back to the hall, and to another
      spot.who = null;
      p.tag = 'in';
      send(p, [[spot.x + spot.side * 30, t.nose - 20], [spot.x + spot.side * 30, world.map.anchors.station[1] + 74]], 34);
    } else if (tag.going) {
      if (!p.there) continue;
      tag.going = false;
      if (t.state === 'stand' && Math.abs(p.y - spot.door[1]) < 4) {
        p.left = true;
        left++;
        t.aboard++;
        p.train = t;
        spot.who = null;
      }
    } else if (p.there) {
      if (t.state === 'stand' && t.stood > spot.boards && t.stood < T.stand - 2.5) {
        tag.going = true;
        send(p, [[spot.door[0], spot.door[1]]], 34);
      } else if (Math.abs(p.x - spot.x) + Math.abs(p.y - spot.y) > 30) send(p, [[spot.x, spot.y]], 34);
    }
  }
  if (left) for (const c of world.residents.list) if (c.kin?.left) { c.left = true; if (c.kin.train) c.kin.train.aboard++; else e.hall++; }
  e.out = world.residents.list.reduce((n, p) => n + (p.dead || p.left ? 0 : 1), 0);
  if (left) removeResidents(world, (p) => p.left);
}

/** Out of the hall onto the platforms, wherever somebody has got in. */
function fill(world, e, dt) {
  e.flow = Math.min(E.flow, e.flow + E.flow * dt);
  for (const [i, t] of world.trains.entries()) {
    if (t.state === 'wreck') continue;
    for (const spot of e.spots[i]) {
      if (e.flow < 1 || e.hall <= 0 || e.out >= E.present) return;
      if (spot.who || !toPlatform(world, t, spot)) continue;
      e.flow--;
      e.out++;
    }
  }
}

const NEWS = [['evacStart', 0], ['evacHalf', 0.4], ['evacMost', 0.7], ['evacDone', 0.97]];

/** Into the hall as fast as they can: the middle doors, or those along the wings. */
function intoHall(world, p) {
  const { rng } = world, [hx, hy] = world.map.anchors.station, side = Math.sign(p.x - hx) || 1, door = Math.abs(p.x - hx) < 150 ? rng.range(-46, 46) : side * rng.range(150, 400);
  p.tag = 'in';
  p.sits = false;
  leavePram(world, p);
  send(p, [[hx + door, hy - 70], [hx + door, hy - 50]], rng.range(...R.rush));
}

/** The line has given way: whoever is before the hall runs for its doors, those on the platforms once they see one. */
function rush(world, e) {
  const { residents } = world;
  e.rushed = true;
  for (const p of residents.list) {
    if (p.dead || p.kin || p.tag?.spot) continue;
    intoHall(world, p);
  }
}

/** open: whether people still get in, that is until the station falls. */
export function updateExodus(world, dt, open) {
  const e = world.exodus;
  if (!e) return;
  if (world.ward?.broken && !e.rushed) rush(world, e);
  if (!e.rushed) yard(world, e, dt);
  board(world, e);
  if (open) fill(world, e, dt);
  const next = NEWS[e.news];
  if (next && world.time > 3 && e.tonight >= next[1] * e.total) {
    e.news++;
    world.events.emit(next[0], { left: stillWaiting(world) });
  }
}

/** A train is away with so many: they are out. */
export function departed(world, aboard) {
  const e = world.exodus;
  if (!e) return;
  e.gone += aboard;
  e.tonight += aboard;
}
