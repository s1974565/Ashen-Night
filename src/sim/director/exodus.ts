import type { Rng } from '../../core/rng.ts';
import type { Pair, Resident, World } from '../types.ts';
import type { Exodus, PlatformSpot, Train } from './types.ts';
// Everybody who leaves through the station tonight (EXODUS, world.exodus): thousands have gone since the morning, some thousands wait, more come in by the roads. They come out of the hall onto the
// platforms, stand there two and three deep, and get into the train in front of them as long as it stands; its share of those who are out of doors is what one sees, the rest waits inside.
//
// world.exodus: {gone (away in all, from before the night on), tonight (of them since it began), total (who had to leave tonight), hall (still inside), spots [[...] per line], out (how many are out of doors), rushed (the line has given way: all run inside), after (aftermath.ts)}.
// Who is where: resident.tag {t (the train of that line), spot, going} on a platform; before the hall 'yard' (in line), 'camp' (by a fire), 'stroll', 'in' (on the way inside). Lost with a train or on the ground: world.residents.dead.
// Events: evacStart, evacHalf, evacMost {left}, evacDone: once each, as so many have gone.
import { EXODUS, RESIDENTS, STATION, TRAIN } from '../../config/index.ts';
import { insidePolygon } from '../../core/geom.ts';
import { addChild, addResident, leavePram, openResidents, removeResidents, send } from '../residents.ts';

const OUTSIDE = new Set<Resident['tag']>(['yard', 'camp', 'stroll']); // tags of those before the hall

/** How many of tonight's are not away yet and alive. */
export function stillWaiting({ exodus, residents }: World) {
  if (!exodus || !residents) throw new Error('Station evacuation is not active');
  return Math.max(0, exodus.total - exodus.tonight - residents.dead);
}

/** Enough of them away, and trains that still run: the station did what it was held for. */
export const exodusHeld = ({ exodus, trains }: World) =>
  !exodus || (trains.some((train) => train.state !== 'wreck') && exodus.tonight >= EXODUS.held * exodus.total);

/** Assign the seats along the cars, alternating sides and doors before starting the next row. */
function placesOf(hallX: number, train: Train, rng: Rng) {
  const off = Math.round(train.x - hallX);
  const line = STATION.lines.indexOf(off);
  const sides = STATION.platforms.at
    .filter(([, lines]) => lines.includes(line))
    .map(([x]) => Math.sign(x - off));
  const perDoor = TRAIN.cars * sides.length;
  const places: PlatformSpot[] = [];
  for (let slot = 0; slot < TRAIN.seats; slot++) {
    const car = 1 + (slot % TRAIN.cars);
    const side = sides[Math.floor(slot / TRAIN.cars) % sides.length];
    const door = TRAIN.doors[Math.floor(slot / perDoor) % TRAIN.doors.length];
    const row = Math.floor(slot / (perDoor * TRAIN.doors.length));
    const doorY = train.nose + (car + 0.5 + door) * TRAIN.car;
    const deep = TRAIN.half + 11 + (row % 4) * 10 + rng.range(-3, 3);
    places.push({
      x: train.x + side * deep, y: doorY + ((row >> 2) - 1) * 13 + rng.range(-6, 6),
      door: [train.x + side * (TRAIN.half + 1), doorY], side, who: null,
      boards: 1.5 + ((row + rng.next()) / Math.ceil(TRAIN.seats / (perDoor * 2))) * (TRAIN.stand - 6),
    });
  }
  return places;
}

/** Draw the route even for people already on the platform at the start of the night. */
function toPlatform(world: World, exodus: Exodus, hallY: number, train: Train, spot: PlatformSpot, there = false) {
  const { rng } = world;
  const mid = train.x + spot.side * STATION.platforms.half * 1.7;
  const from: Pair = [mid + rng.range(-14, 14), hallY + 74];
  const way: Pair[] = [
    [mid + rng.range(-12, 12), train.nose - 10],
    [mid + rng.range(-12, 12), spot.y - 20],
    [spot.x, spot.y],
  ];
  const resident = there ? addResident(world, spot.x, spot.y, []) : addResident(world, ...from, way);
  if (!resident) return false;
  resident.pace *= 1.25;
  resident.aim = spot.side > 0 ? Math.PI : 0;
  resident.tag = { t: train, spot };
  spot.who = resident;
  exodus.hall--;
  family(world, exodus, resident, EXODUS.kin.platform);
  return true;
}

/** Some have a child with them: by the hand, in their arms, on their shoulders, or in a pram. */
function family(world: World, exodus: Exodus, resident: Resident | null, chance: number) {
  const { rng } = world;
  if (!resident || !rng.chance(chance)) return;
  const roll = rng.next();
  if (roll < EXODUS.kin.pram && !resident.sits) {
    Object.assign(resident, { pram: true, bag: false });
    return;
  }
  for (let count = rng.chance(EXODUS.kin.two) ? 2 : 1; count > 0; count--) {
    const small = rng.chance(0.5);
    const held = resident.sits || !small || count === 2 ? 'hand' : roll < 0.55 ? 'arms' : 'up';
    const tall = small ? rng.range(0.5, 0.58) : rng.range(0.62, 0.74);
    if (addChild(world, resident, held, { tall })) exodus.hall--;
  }
}

export function setupExodus(world: World) {
  const { station } = world.map.anchors;
  if (!station) return;
  openResidents(world);
  const { rng } = world;
  const [hx, hy] = station;
  const exodus: Exodus = {
    gone: EXODUS.gone, tonight: 0, total: EXODUS.waiting, hall: EXODUS.waiting,
    spots: [], flow: 0, late: 0, news: 0,
  };
  world.exodus = exodus;
  for (const train of world.trains) exodus.spots.push(placesOf(hx, train, rng));
  for (const [index, train] of world.trains.entries()) {
    for (const spot of exodus.spots[index]) {
      if (rng.chance(0.86)) toPlatform(world, exodus, hy, train, spot, true);
    }
  }
  for (let slot = 0; slot < EXODUS.forecourt; slot++) { // in line for the doors, five by five, along the tapes of the tables
    const file = slot % 20, row = Math.floor(slot / 20), out = (file < 10 ? -1 : 1) * (40 + (file % 10) * 11.5);
    const resident = addResident(world, hx + out + rng.range(-4, 4), hy - 96 - row * 11 - rng.range(0, 7), []);
    if (resident) Object.assign(resident, { tag: 'yard', aim: Math.PI / 2 + rng.range(-0.7, 0.7) });
    family(world, exodus, resident, EXODUS.kin.yard);
    exodus.hall--;
  }
  // Whoever camped farther out has already come in.
  const { line } = world.map.anchors;
  if (!line) return;
  const camps = (world.map.anchors.camps ?? []).filter(([fx, fy]) => insidePolygon(line, fx, fy));
  for (const [fx, fy] of camps) for (let slot = rng.int(...EXODUS.camp); slot > 0; slot--) { // around the fires, on crates and their luggage, and between the tents
    const angle = rng.range(-Math.PI, Math.PI), near = rng.chance(0.55), distance = near ? rng.range(22, 34) : rng.range(44, 104);
    const resident = addResident(world, fx + Math.cos(angle) * distance, fy + Math.sin(angle) * distance * 0.85, [], { bag: false });
    if (resident) Object.assign(resident, {
      tag: near ? 'camp' : 'stroll', aim: near ? angle + Math.PI + rng.range(-0.3, 0.3) : rng.range(-3, 3),
      sits: rng.chance(near ? 0.7 : 0.3), home: [fx, fy],
    });
    family(world, exodus, resident, EXODUS.kin.camp);
    exodus.hall--;
  }
}

/** Those before the hall go in one after another, and others come by the roads. */
function yard(world: World, exodus: Exodus, station: Pair, people: Resident[], deltaTime: number) {
  const { rng } = world;
  const [hx, hy] = station;
  for (const resident of people) if (resident.run > 0 && OUTSIDE.has(resident.tag) && !resident.dead) intoHall(world, station, resident); // whoever has had to run does not go back and wait
  exodus.late -= deltaTime;
  if (exodus.late <= 0 && world.time < EXODUS.late.until && exodus.hall > EXODUS.present) {
    exodus.late = EXODUS.late.every;
    const [offsetX, offsetY] = rng.pick(EXODUS.late.from), count = rng.int(...EXODUS.late.n);
    for (let index = 0; index < count; index++) {
      const resident = addResident(world, hx + offsetX + rng.range(-20, 20), hy + offsetY + rng.range(-20, 20), [
        [hx + rng.range(-200, 200), hy - 300], [hx + rng.range(-220, 220), hy - 80 - rng.next() * 90],
      ]);
      if (resident) { resident.tag = 'yard'; exodus.hall--; family(world, exodus, resident, EXODUS.kin.road); }
    }
  }
  exodus.enter = (exodus.enter ?? 0) + deltaTime * 0.7;
  if (exodus.enter < 1) return;
  exodus.enter = 0;
  const idle = (tag: Resident['tag']) => people.find((resident) =>
    resident.tag === tag && resident.there && !resident.dead && resident.run <= 0);
  const next = idle('yard') ?? idle('camp') ?? idle('stroll');
  const one = rng.pick(people);
  if (one?.tag === 'stroll' && one.home && !one.dead && one.there && !one.sits && one.run <= 0) {
    send(one, [[one.home[0] + rng.range(-110, 110), one.home[1] + rng.range(-90, 90)]]);
  }
  if (next) { send(next, [[hx + Math.sign(next.x - hx) * Math.min(Math.abs(next.x - hx), 40), hy - 66], [hx, hy - 40]]); next.tag = 'in'; }
}

/** Into the train that stands there, everybody at their time; and back to their places after they have run. */
function board(world: World, exodus: Exodus, hallY: number, people: Resident[]) {
  let left = 0, outside = 0;
  for (const resident of people) {
    if (!resident.dead && !resident.left) outside++;
    const { tag } = resident;
    if (resident.kin) continue; // with its grown-up, below
    if (resident.dead) {
      if (typeof tag !== 'string' && tag?.spot?.who === resident) tag.spot.who = null;
      continue;
    }
    if (tag === 'in' && resident.there) { resident.left = true; exodus.hall++; left++; continue; }
    if (typeof tag === 'string' || !tag?.spot || resident.run > 0) continue;
    const { t: train, spot } = tag;
    if (train.state === 'wreck') { // this line is shut: back to the hall, and to another
      spot.who = null;
      resident.tag = 'in';
      send(resident, [[spot.x + spot.side * 30, train.nose - 20], [spot.x + spot.side * 30, hallY + 74]], 34);
    } else if (tag.going) {
      if (!resident.there) continue;
      tag.going = false;
      if (train.state === 'stand' && Math.abs(resident.y - spot.door[1]) < 4) {
        resident.left = true;
        left++;
        train.aboard++;
        resident.train = train;
        spot.who = null;
      }
    } else if (resident.there) {
      if (train.state === 'stand' && train.stood > spot.boards && train.stood < TRAIN.stand - 2.5) {
        tag.going = true;
        send(resident, [[spot.door[0], spot.door[1]]], 34);
      } else if (Math.abs(resident.x - spot.x) + Math.abs(resident.y - spot.y) > 30) send(resident, [[spot.x, spot.y]], 34);
    }
  }
  // An adopted child may precede the adult in the list. Resolve families only after every adult has moved.
  if (left) {
    outside = 0;
    removeResidents(world, (resident) => {
      if (resident.kin?.left) {
        resident.left = true;
        if (resident.kin.train) resident.kin.train.aboard++;
        else exodus.hall++;
      }
      if (!resident.left && !resident.dead) outside++;
      return !!resident.left;
    });
  }
  return outside;
}

/** Out of the hall onto the platforms, wherever somebody has got in. */
function fill(world: World, exodus: Exodus, hallY: number, outside: number, deltaTime: number) {
  exodus.flow = Math.min(EXODUS.flow, exodus.flow + EXODUS.flow * deltaTime);
  for (const [index, train] of world.trains.entries()) {
    if (train.state === 'wreck') continue;
    for (const spot of exodus.spots[index]) {
      if (exodus.flow < 1 || exodus.hall <= 0 || outside >= EXODUS.present) return;
      if (spot.who || !toPlatform(world, exodus, hallY, train, spot)) continue;
      exodus.flow--;
      exodus.out = ++outside;
    }
  }
}

const NEWS = [['evacStart', 0], ['evacHalf', 0.4], ['evacMost', 0.7], ['evacDone', 0.97]] as const;

/** Into the hall as fast as they can: the middle doors, or those along the wings. */
function intoHall(world: World, [hx, hy]: Pair, resident: Resident) {
  const { rng } = world;
  const side = Math.sign(resident.x - hx) || 1;
  const door = Math.abs(resident.x - hx) < 150 ? rng.range(-46, 46) : side * rng.range(150, 400);
  resident.tag = 'in';
  resident.sits = false;
  leavePram(world, resident);
  send(resident, [[hx + door, hy - 70], [hx + door, hy - 50]], rng.range(...RESIDENTS.rush));
}

/** The line has given way: whoever is before the hall runs for its doors, those on the platforms once they see one. */
function rush(world: World, exodus: Exodus, station: Pair, people: Resident[]) {
  exodus.rushed = true;
  for (const resident of people) {
    if (resident.dead || resident.kin || (typeof resident.tag !== 'string' && resident.tag?.spot)) continue;
    intoHall(world, station, resident);
  }
}

/** open: whether people still get in, that is until the station falls. */
export function updateExodus(world: World, deltaTime: number, open: boolean) {
  const { exodus, residents } = world;
  const { station } = world.map.anchors;
  if (!exodus || !station || !residents) return;
  if (world.ward?.broken && !exodus.rushed) rush(world, exodus, station, residents.list);
  if (!exodus.rushed) yard(world, exodus, station, residents.list, deltaTime);
  exodus.out = board(world, exodus, station[1], residents.list);
  if (open) fill(world, exodus, station[1], exodus.out, deltaTime);
  const next = NEWS[exodus.news];
  if (next && world.time > 3 && exodus.tonight >= next[1] * exodus.total) {
    exodus.news++;
    world.events.emit(next[0], { left: stillWaiting(world) });
  }
}

/** A train is away with so many: they are out. */
export function departed(world: World, aboard: number) {
  const exodus = world.exodus;
  if (!exodus) return;
  exodus.gone += aboard;
  exodus.tonight += aboard;
}
