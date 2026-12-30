import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARK, ARMADA, FLEET, SHIP } from '../src/config/index.ts';
import { aboardArk, arkAt, arkLook, BAYS, beamEnd, laidBy, layOn } from '../src/core/flight/ark.ts';
import { fleetWays, shipOnWay, turnedWith } from '../src/core/flight/fleet.ts';
import { flightTime, planeAt } from '../src/core/flight/fleetplanes.ts';
import { aboard, offArc, shipOver, swingShip } from '../src/core/flight/ship.ts';
import { createGunDeck, restingGuns } from '../src/render/effects/gundeck.ts';

const ARENAS = [[3000, 3000], [5000, 5000], [5400, 7200]].map(([w, h]) => ({ w, h })), DEG = 180 / Math.PI, { jumps: JUMPS, time: SAIL } = FLEET.way;

/** The bearings [from, to] a ship covers seen from (x, y), degrees right of north, and how high its middle stands. */
function seen(ship, { bow, stern }, x, y) {
  const at = [stern, bow].map((along) => { const p = aboard(ship, [along, 0, 0], {}); return Math.atan2(p.x - x, y - p.z) * DEG; });
  return { from: Math.min(...at), to: Math.max(...at), up: Math.atan2(ship.y, Math.hypot(ship.x - x, ship.z - y)) * DEG };
}

test('in the end the three ships hang level beside one another in the northern sky, ours in the middle at even distances, none in front of another and none low over the front', () => {
  for (const arena of ARENAS) {
    const own = shipOver(arena), [right, left] = fleetWays(arena).map((way, i) => shipOnWay(way, i, 99, SAIL + 1, {}));
    for (const ship of [right, left]) assert.ok(Math.abs(ship.z - own.z) < 1 && ship.y === own.y, 'level');
    assert.ok(Math.abs(right.x - own.x - (own.x - left.x)) < 1);
    for (const [x, y] of [[0.5, 0.5], [0.5, 0.85], [0.2, 0.85], [0.8, 0.85]]) {
      const [o, r, l] = [[own, SHIP.ends], [right, FLEET.ships[0].ends], [left, FLEET.ships[1].ends]].map(([ship, ends]) => seen(ship, ends, arena.w * x, arena.h * y));
      assert.ok(l.to < o.from && o.to < r.from, `${arena.w} from ${x}, ${y}: ${JSON.stringify([l, o, r])}`);
      for (const s of [r, l]) assert.ok(s.up > 16, `${s.up} degrees up`);
    }
  }
});

test('our own ship turns its bow the way theirs point, slowly, and its guns go on facing the field', () => {
  const arena = ARENAS[2], own = shipOver(arena), still = shipOver(arena), [{ yaw }] = fleetWays(arena), turn = (t) => swingShip(Object.assign(own, { turned: turnedWith(own.home, t) }), 0);
  assert.equal(turn(0).yaw, still.yaw);
  for (let t = 0; t < 40; t += 0.1) { const before = own.yaw; assert.ok(Math.abs(turn(t).yaw - before) < 0.1 * 0.12, `at ${t}`); }
  assert.ok(Math.abs(Math.sin(own.yaw - yaw)) < 1e-6 && Math.cos(own.yaw - yaw) > 0);
  assert.ok(Math.abs(offArc(own, 0, 2000, 4000) - offArc(still, 0, 2000, 4000)) < 1e-9);
});

test('they jump in beside the bow of the ark, wait there, and go dead straight ahead after the beacon, as heavily as ships do, clear of our own', () => {
  const arena = ARENAS[2], ark = arkAt(arena, 5, {}), bow = aboardArk(ark, [ARK.length / 2, 0, 0], {}), own = shipOver(arena), at = {}, berth = {};
  fleetWays(arena).forEach((way, i) => {
    shipOnWay(way, i, JUMPS[i] - 0.1, 0, at, berth);
    assert.ok(at.clear === 0 && berth.seen === 0, 'nothing of it is there before');
    shipOnWay(way, i, 30, 0, at, berth);
    assert.ok(berth.seen === 1 && berth.ahead === 0 && berth.glow === 0 && Math.abs(at.z - bow.z) < 6000, `${at.z} beside ${bow.z}`);
    let last = null, speed = 0;
    for (let since = 0; since < SAIL + 5; since += 0.05) {
      shipOnWay(way, i, 30 + since, since, at, berth);
      assert.ok(at.yaw === way.yaw && Math.abs(way.yaw - ark.yaw) < 0.02, 'the way the ark heads');
      if (last) {
        const now = Math.hypot(at.x - last.x, at.z - last.z) / 0.05;
        assert.ok(at.z <= last.z && now < 1100 && Math.abs(now - speed) < 8, `${now} units/s at ${since}`);
        speed = now;
      }
      assert.ok(Math.abs(at.x - own.x) > 10000, 'beside our own ship all the way');
      last = { ...at };
    }
    assert.equal(speed, 0);
  });
});

test('all guns of every design hang on the line of its keel, three twins on either side of the rail gun, of one size', () => {
  for (const { guns: G } of [SHIP, ...FLEET.ships]) {
    const rail = G.rail.mount;
    for (const [, , z] of [...G.mounts, rail]) assert.equal(z, 0);
    assert.equal(G.mounts.filter(([x]) => x < rail[0]).length, 3);
    assert.deepEqual([G.mounts.length, G.length, G.rail.length], [6, SHIP.guns.length, SHIP.guns.rail.length]);
  }
});

test('a turret has turned to its target when its shell leaves', () => {
  FLEET.ships.forEach((design, i) => {
    const ship = shipOnWay(fleetWays(ARENAS[1])[i], i, 99, SAIL, {}), guns = restingGuns(design), deck = createGunDeck(guns, design), dt = 1 / 60, left = [];
    for (let n = 0, t = 0; n < 400; n++, t += dt) {
      deck.begin(ship, dt, t);
      deck.expect(2500, 0, 2000);
      if (n > 200 && n % 6 === 0 && n < 300) deck.order(1000 + ((n * 37) % 3000), 0, 1000 + ((n * 53) % 2500), t + 1.35);
      deck.leaving((o, from) => {
const { mounts, length } = design.guns, far = (p) => Math.hypot(p.x - from.x, p.y - from.y, p.z - from.z), reach = length * SHIP.scale;
        const off = (p) => { const a = Math.atan2(from.z - p.z, from.x - p.x), b = Math.atan2(o.z - p.z, o.x - p.x); return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * DEG; };
        left.push(Math.min(...mounts.map((mount) => aboard(ship, mount, {})).filter((p) => Math.abs(far(p) - reach) < 45).map(off))); // of the turret it left: one whose barrels reach there
        assert.ok(o.lands - t > 1, 'and has time to fly');
      });
    }
    assert.equal(left.length, 2 * 16, 'both barrels for every order');
    assert.ok(Math.max(...left) < 8, `${Math.max(...left)} degrees off (a barrel stands beside the middle)`);
  });
});

test('the ark jumps in high over the town, clear of the towers of the city from every place of the field, and creeps on until its bow is in view over the plain', () => {
  const arena = ARENAS[2], at = {}, p = {}, look = {}, tower = 14, { over, jump } = ARK.way; // degrees up: the tallest, seen from the field
  const up = (x, y) => Math.atan2(p.y, Math.hypot(p.x - x, p.z - y)) * DEG;
  let last = null;
  for (let t = 0; t < over + 20; t += 0.05) {
    arkAt(arena, t, at);
    if (last && t > jump.time + 0.1) assert.ok(Math.hypot(at.x - last.x, at.z - last.z) < 1100 * 0.05 + 40 && at.stretch === 1, `creeps at ${t}`); // and sways
    last = { ...at };
    arkLook({ t: 30 - (t % 30) }, t, look);
    for (const [name, v] of Object.entries(look)) if (name !== 'behind') assert.ok(v >= 0 && v <= 1);
    if (t > jump.time) for (const [x, y] of [[2700, 4344], [2700, 5800], [600, 5000], [4800, 5000], [2700, 1500]]) for (const along of [-1491, -700, 0, 700]) {
      aboardArk(at, [along, -200, 0], p);
      if (p.z > arena.h) assert.ok(up(x, y) > tower + 5, `${along} along it ${up(x, y)} degrees up at ${t} s from ${x}, ${y}`);
    }
  }
  aboardArk(at, [1426, -22, 0], p);
  assert.ok(p.z < 0 && up(2700, 5144) > 50 && up(2700, 5144) < 72, `its bow ${up(2700, 5144)} degrees up in the north`);
  assert.equal(BAYS.length, 68);
  for (const { at: [x, , z] } of BAYS) assert.ok(Math.abs(x) < ARK.length / 2 && Math.abs(z) < 345);
});

test('its barrel can be laid on every mark it fires at, from wherever the player stands, before light gathers in it, so that barrel and beam are one line', () => {
  const arena = ARENAS[2], { ark } = ARMADA, { pivot, turn, dip, lays } = ARK.barrel, now = {}, laid = {}, from = {}, mouth = {}, sides = [];
  ark.bearings.forEach((bearing, i) => {
    for (const stray of [-ark.stray, ark.stray]) for (const [x, y] of [[2700, 6100], [1500, 4800], [3900, 4800]]) for (const wait of [15, 60]) { // s from the coming of the ark to the beacon
      const a = bearing + stray, end = beamEnd({ x: arena.w / 2 + Math.sin(a) * ark.far[0], y: 5000 - Math.cos(a) * ark.far[0] }, x, y, {});
      arkAt(arena, wait + ark.first + i * ark.every, now);
      layOn(now, end, laid);
      assert.ok(Math.abs(laid.turn) < turn && laid.dip > 0 && laid.dip < dip, `mark ${i}: turned ${laid.turn}, down ${laid.dip}`);
      sides.push(laid.turn);
      const c = Math.cos(laid.dip) * 350, at = [pivot[0] + Math.cos(laid.turn) * c, pivot[1] - Math.sin(laid.dip) * 350, Math.sin(laid.turn) * c];
      aboardArk(now, [...pivot, 0], from);
      aboardArk(now, at, mouth);
      const way = [mouth.x - from.x, mouth.y - from.y, mouth.z - from.z], on = [end.x - mouth.x, end.y - mouth.y, end.z - mouth.z], dot = way.reduce((sum, v, j) => sum + v * on[j], 0);
      assert.ok(dot / Math.hypot(...way) / Math.hypot(...on) > 0.99999, 'one line');
    }
  });
  assert.ok(Math.min(...sides) < -0.3 && Math.max(...sides) > 0.3, 'to the left and to the right');
  assert.deepEqual([laidBy(lays[0]), laidBy(ARK.look.charge.time), laidBy(ark.every)], [0, 1, 0]);
});

test('the light of its jump comes in low behind the player and rises, so that shadows are long at first, and is gone within seconds', () => {
  const arena = ARENAS[2], at = {}, look = {}, high = (t) => { arkAt(arena, t, at); arkLook({ t: Infinity }, t, look); return Math.atan2(at.y, at.z + look.behind) * DEG; };
  assert.ok(high(0.1) < 16 && look.cast > 0.5, `${high(0.1)} degrees`);
  assert.ok(high(0.8) < high(1.6));
  arkLook({ t: Infinity }, 4, look);
  assert.equal(look.cast, 0);
});

test('the planes are over their lanes when their bombs fall, fast, never jump, and the wing breaks up to both sides', () => {
  const lane = { x: 2500, y: 3000, dirX: 0, dirY: -1, length: 2700, lead: 8, dur: 2700 / 2200, top: 1000 }, wing = { ...lane, n: 13, apart: 480, back: 260 }, one = { ...lane, n: 1, apart: 0, dirX: -1, dirY: 0, lead: 4, dur: 1 }, at = {};
  for (const ev of [wing, one]) {
    for (let i = 0; i < ev.n; i++) {
      let last = null;
      const end = flightTime(ev), dt = 1 / 60, side = (i - (ev.n - 1) / 2) * ev.apart, late = (Math.abs(i - (ev.n - 1) / 2) * (ev.back ?? 0) * ev.dur) / ev.length;
      for (let t = 0; t < end; t += dt) {
        planeAt(ev, i, t, at);
        const speed = Math.hypot(at.dx, at.dz);
        assert.ok(speed > 1770 && at.y >= ev.top - 1, `${speed} units/s, ${at.y} high`);
        if (last) assert.ok(Math.hypot(at.x - last.x - at.dx * dt, at.y - last.y - at.dy * dt, at.z - last.z - at.dz * dt) < 12, `plane ${i} at ${t}`);
        if (t > ev.lead + late && t < ev.lead + ev.dur + late) assert.ok(Math.abs((at.z - ev.y) * ev.dirX - (at.x - ev.x) * ev.dirY - side) < 1 && at.y < ev.top + 1, 'on its lane');
        last = { ...at };
      }
      assert.ok(at.seen < 0.05, 'out of sight in the end');
      if (ev.n > 1 && i !== 6) assert.ok(Math.sign(at.x - ev.x) === Math.sign(i - 6) && Math.abs(at.x - ev.x) > 9000, `plane ${i} to its side`);
      if (ev.n > 1 && i === 6) assert.ok(at.x === ev.x && at.y > 20000, 'the leader straight up');
    }
  }
});
