// The city behind the nights (config/world/capital.ts): seen from the nights of the story but for the dam, over open land, and dark in the east without its power station.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CAPITAL, MISSIONS, OPENING, RENDER } from '../src/config/index.ts';
import { blackout } from '../src/core/world/capital.ts';
import { runNow } from '../src/core/tasks.ts';
import { capitalPlan } from '../src/render/sky/capital/plan.ts';
import { capitalMesh } from '../src/render/sky/capital/mesh.ts';
import { createWorld } from '../src/sim/world.ts';
import { heightAt } from '../src/sim/terrain.ts';

test('the nights of the story and the breakthrough look south to it, but for the drive toward it; the dam and free play do not', () => {
  for (const id of [1, 2, 3, 5, 6, 7, 'breach']) {
    const view = CAPITAL.views[id];
    assert.ok(MISSIONS[id] && (id === 5 || Math.sin(view.az) > 0.97), `${id} sees it in the south`);
    assert.ok(Math.abs(Math.PI / 2 - view.az - view.turn) < 0.1, `${id} sees the side its model has`);
    assert.ok(view.km * 1000 > CAPITAL.radius, `${id} lies outside its wall`);
  }
  assert.ok(Object.values(CAPITAL.views).every(({ km }) => km >= CAPITAL.views[7].km), 'the last night is the nearest');
  for (const id of [4, 'defence', 'skirmish']) assert.equal(CAPITAL.views[id], undefined, `${id}`);
});

test('the land lies low toward it', () => {
  for (const [id, north] of [[1, -Infinity], [5, 150]]) { // from Reedwater the ground falls to the north: that is where the swarm climbs
    const { map } = createWorld(id, { seed: 5 }), { w, h } = map.arena, { az, half } = map.capital;
    const highest = (turn) => {
      let top = -Infinity;
      for (let a = az + turn - half; a <= az + turn + half; a += 0.02) {
        for (let d = 0; d < 1300; d += 50) {
          const r = Math.min(...[[w, Math.cos(a)], [h, Math.sin(a)]].map(([side, c]) => side / 2 / Math.abs(c))) + d;
          top = Math.max(top, heightAt(map, w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r));
        }
      }
      return top;
    };
    assert.ok(highest(0) < 60 && highest(Math.PI) > north, `night ${id}: ${Math.round(highest(0))} in front of it, ${Math.round(highest(Math.PI))} in the north`);
  }
});

test('its wall stands well beyond the southern border of the fortress', () => {
  for (const id of [1, 7]) {
    const { map: { arena, capital } } = createWorld(id, { seed: 5 }), left = capital.km * 1000 - CAPITAL.radius - arena.h / 20;
    assert.ok(left > 1000, `night ${id}: ${Math.round(left)} m`);
  }
});

test('its eastern half goes dark with the power station of the second night', () => {
  const lit = { mods: {}, mission: { defendTarget: 'generator' }, structures: [{ kind: 'generator', hp: 5 }], dawn: null };
  assert.equal(blackout(lit), false);
  assert.equal(blackout({ ...lit, structures: [{ kind: 'generator', hp: 0 }] }), true);
  assert.equal(blackout({ ...lit, mods: { cityDark: true } }), true);
  const clinic = { ...lit, mission: { defendTarget: 'clinic' }, structures: [{ kind: 'clinic', hp: 5 }] };
  assert.equal(blackout(clinic), false);
  assert.equal(blackout({ ...clinic, dawn: { t: 0 } }), true, 'nobody stood by it');
});

test('our own land gives way to the one it is drawn with only high up', () => {
  const [from, to] = RENDER.sky.capital.land.from.map((m) => m * 10);
  assert.ok(from > 100 && to < OPENING.clouds.at, 'above a walking machine and its jumps, below where the drop begins');
});

test('the clouds of every weather hang over its roofs', () => {
  const { unit } = RENDER.sky.capital, roofs = Math.max(...capitalPlan(1).masses.map(({ rings }) => rings.at(-1).y * unit * 10).filter((y) => y < 8500)), [under] = RENDER.sky.deck.field.high;
  for (const at of [OPENING.clouds.at, OPENING.clouds.low.at]) assert.ok(at + under > roofs + 1500 && at < OPENING.height, `clouds at ${at}, roofs but for the Lantern up to ${Math.round(roofs)}`);
});

test('its towers are of a size that can be built', () => {
  const { unit } = RENDER.sky.capital, tops = capitalPlan(1).masses.map(({ rings }) => rings.at(-1).y * unit).sort((a, b) => b - a);
  assert.ok(tops[0] > 1000 && tops[0] < 1150, `the Lantern: ${Math.round(tops[0])} m`);
  assert.ok(tops.filter((m) => m > 850).length <= 5, 'nothing but the Lantern comes near that');
  assert.ok(tops[Math.floor(tops.length / 10)] < 400, 'nine of ten are lower than 400 m');
  // the ark of the last night comes in above it (core/flight/ark.ts), also when the player has given ground
  const { km } = CAPITAL.views[7], { arena } = createWorld(7, { seed: 5 }).map, near = km * 1000 + RENDER.sky.capital.middle * unit - (5800 - arena.h / 2) / 10;
  assert.ok(Math.atan(tops[0] / near) < (14 * Math.PI) / 180, `the Lantern stands ${((Math.atan(tops[0] / near) * 180) / Math.PI).toFixed(1)} degrees high`);
});

test('it is one mesh of sound numbers', () => {
  const { geometry } = runNow(capitalMesh(THREE, new THREE.MeshBasicMaterial(), 1));
  for (const [name, { array }] of Object.entries(geometry.attributes)) assert.ok(array.every(Number.isFinite), name);
  assert.ok(geometry.index.count / 3 < 50000, `${geometry.index.count / 3} triangles`);
});
