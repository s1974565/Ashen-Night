// Where the evacuation drives to (config/missions/arrival.ts, sim/worldgen/arrival.ts): toward the capital, and in by the open gate of Reedwater.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARRIVAL, PROPS, RAMPART, RENDER } from '../src/config/index.ts';
import { objDist } from '../src/core/geom.ts';
import { angleDiff } from '../src/core/math.ts';
import { heightAt } from '../src/sim/terrain.ts';
import { missionMap } from '../src/sim/world.ts';

const maps = [3, 8, 21].map((seed) => missionMap(5, { seed }));

test('the capital lies ahead of who drives there, and the sun does not rise out of it', () => {
  const { arena, capital: { az, km, half }, anchors: { road, player } } = maps[0], far = km * 10000;
  const city = [arena.w / 2 + Math.cos(az) * far, arena.h / 2 + Math.sin(az) * far], toward = ([x, y]) => Math.atan2(city[1] - y, city[0] - x);
  const end = road.pts.at(-1), before = road.pts.at(-8), way = Math.atan2(end[1] - before[1], end[0] - before[0]);
  assert.ok(Math.abs(angleDiff(way, toward(end))) < Math.PI / 4, 'at the end of the road');
  assert.ok(Math.abs(toward(player)) < Math.PI / 4, 'at its beginning, looking east');
  const [x, , z] = RENDER.dawn.look.key.dir;
  assert.ok(Math.abs(angleDiff(az, Math.atan2(z, x))) > half + 0.1, 'the sun comes up beside it');
});

test('the road goes in by the gate, with nothing in the way of a carrier as far as it is seen', () => {
  for (const { obstacles, anchors: { road, gate }, roads, arena } of maps) {
    const [x, y] = road.pts.at(-1), hall = gate.x + ARRIVAL.hall.at;
    assert.equal(x, arena.w);
    assert.equal(y, gate.y);
    assert.ok(gate.way > PROPS.carrier.W * 3);
    for (let at = x - 200; at < hall - PROPS.carrier.W * 2; at += 20) {
      const hit = obstacles.find((o) => objDist(o, at, y) < PROPS.carrier.W * 2);
      assert.ok(!hit, `${hit?.kind} ${hit?.style} at ${at}`);
    }
    const highway = roads.find((r) => r.kind === 'highway');
    assert.ok(highway.pts.filter((p) => p[0] > x).every((p) => Math.abs(p[1] - y) < 1), 'paved, and straight on');
    assert.ok(x + PROPS.carrier.driveOut > hall, 'it is in the hall before it is gone');
  }
});

test('the wall stands on the ground, whole on both sides of the gate, and leaves the arena free', () => {
  for (const map of maps) {
    const wall = map.obstacles.filter((o) => o.kind === 'wall' && o.style === RAMPART.outer.style), towers = map.obstacles.filter((o) => o.style === 'opengate');
    assert.equal(wall.length, 2 * ARRIVAL.reach);
    assert.equal(towers.length, 2);
    for (const o of [...wall, ...towers]) {
      assert.ok(o.x - o.hh > map.arena.w, 'beyond the border');
      assert.ok(Math.abs(heightAt(map, o.x, o.y) - o.base) < 6, `${heightAt(map, o.x, o.y)} under a wall at ${o.base}`);
    }
  }
});
