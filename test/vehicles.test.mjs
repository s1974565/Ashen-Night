// What drives has a body (sim/vehicles.ts): nobody of the player's side gets through a carrier of the convoy or a bus, however they come at it, and nobody is stuck at one or hurt by it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONVOY, PLAYER } from '../src/config/index.ts';
import { dt as STEP } from './lib/battle.mjs';
import { updatePlayer } from '../src/sim/player.ts';
import { seenFrom, vehiclesOf } from '../src/sim/vehicles.ts';
import { setOnRoad } from '../src/sim/director/convoy/road.ts';
import { createWorld, emptyInput } from '../src/sim/world.ts';

const R = PLAYER.mech.radius, convoy = createWorld(5, { seed: 3 }), wall = createWorld(1, { seed: 3 });
for (const truck of convoy.trucks) {
  truck.s = 1000 - (truck.n - 1) * CONVOY.drive.gap;
  truck.v = 0;
  setOnRoad(convoy.convoy.road, truck);
}
const alone = { carrier: { ...convoy, trucks: [convoy.trucks[2]] }, bus: { ...wall, evacuation: { ...wall.evacuation, buses: [wall.evacuation.buses[3]] } } };
const PLACES = { carrier: [alone.carrier, convoy.trucks[2]], bus: [alone.bus, wall.evacuation.buses[3]] };

/** How deep a body of radius r on the ground is in one of them, 0 beside it. */
function depth(w, body, r) {
  return Math.max(0, ...vehiclesOf(w).map((v) => {
    const at = seenFrom(v, body, {});
    return Math.min(v.wide + r - Math.abs(at.x), v.half + r - Math.abs(at.y));
  }));
}

/** The player runs from (across, along), as seen from the vehicle, straight over its middle to the other side, the vehicle driving at `speed`. */
function run([w, one], [across, along], speed, press) {
  const aim = one.heading ?? one.aim, c = Math.cos(aim), s = Math.sin(aim), was = { x: one.x, y: one.y, v: one.v, speed: one.speed }, l = Math.hypot(across, along), p = w.player;
  Object.assign(one, { v: speed, speed });
  Object.assign(p, { mode: 'mech', x: one.x + along * c - across * s, y: one.y + along * s + across * c, z: 0, vx: 0, vy: 0, vz: 0, air: false, dashT: 0, dashCd: 0, slip: null, hp: p.maxHp });
  const mx = -(along * c - across * s) / l, my = -(along * s + across * c) / l;
  let deepest = 0;
  for (let i = 0; i < 240; i++) {
    one.x += c * speed * STEP; one.y += s * speed * STEP;
    updatePlayer(w, { ...emptyInput(), mx, my, ...press(i) }, STEP);
    if (p.z < 28) deepest = Math.max(deepest, depth(w, p, R));
  }
  Object.assign(one, was);
  return { deepest, hp: p.hp / p.maxHp };
}

for (const [name, place] of Object.entries(PLACES)) {
  test(`${name}: walking and dashing cannot pass through the hull`, () => {
    for (const [from, speed, dash] of [[[130, 0], 0, false], [[0, 160], 80, true]]) {
      const { deepest, hp } = run(place, from, speed, (i) => ({ dash: dash && i === 8 }));
      assert.ok(deepest < 1e-6, `${from} at ${speed}${dash ? ', dash' : ''}: ${deepest.toFixed(1)} deep`);
      assert.equal(hp, 1);
    }
  });
}

test('one that runs at the gap between two of them, or is caught there as they drive, comes out unhurt', () => {
  for (const [w, list, k] of [[convoy, convoy.trucks, 2], [wall, wall.evacuation.buses, 3]]) {
    const one = list[k], other = list[k + 1], aim = one.heading ?? one.aim, from = seenFrom(vehiclesOf(w)[k], other, {}).y / 2;
    for (const mine of [0, 80]) for (const [x, y] of [[60, from], [4, from]]) {
      const { hp } = run([w, one], [x, y], mine, (i) => (i < 60 ? { mx: 0, my: 0 } : { mx: -Math.sin(aim), my: Math.cos(aim) }));
      assert.equal(hp, 1);
      assert.ok(depth(w, w.player, R) < 1, `${x},${y} at ${mine}: out from between them`);
    }
  }
});
