// What comes from the ship and the land (sim/landway.ts): whatever is set down passes over slopes and dams, and shells and beams that would end there come from another place of the ship.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CARRIER, SHIP, WARD } from '../src/config/index.ts';
import { carrierAt } from '../src/core/flight/carrier.ts';
import { alongGate, behindGate } from '../src/core/world/gate.ts';
import { escortAt, onWay } from '../src/core/flight/ship.ts';
import { launchStrike } from '../src/sim/calls.ts';
import { launch } from '../src/sim/carriers.ts';
import { bendOver } from '../src/sim/landway.ts';
import { barredTo, endOf, stoppedShare } from '../src/sim/reach.ts';
import { bestPlace } from '../src/sim/places.ts';
import { heightAt, overlapsObstacle } from '../src/sim/terrain.ts';
import { judge } from '../src/sim/ward.ts';
import { createWorld } from '../src/sim/world.ts';
import { watch } from './lib/battle.mjs';

const FIELDS = [[4, 'the dam'], [3, 'the canyon'], [6, 'the pit']].map(([id, name]) => ({ w: createWorld(id, { seed: 1 }), name }));

/** Open places all over the field, [x, y, height of the ground]. */
function places({ map, arena: { w, h } }, step = 260) {
  const all = [];
  for (let x = 150; x < w; x += step) for (let y = 150; y < h; y += step) if (!overlapsObstacle(map, x, y, 30)) all.push([x, y, heightAt(map, x, y)]);
  return all;
}

/** How far a point {x, y (up), z} is under the land or inside a dam. */
function under({ map }, { x, y, z }) {
  let top = heightAt(map, x, z);
  for (const o of map.obstacles) if (o.kind === 'dam' && Math.abs(alongGate(o, x, z)) < o.hw && Math.abs(behindGate(o, x, z)) < o.hh) top = Math.max(top, heightAt(map, o.x, o.y) + o.height);
  return top - y;
}

test('what is set down comes over the land, never through it', () => {
  for (const { w, name } of FIELDS) {
    let bent = 0;
    for (const [x, y, ground] of places(w)) for (const kind of ['pod', 'canister']) {
      const bend = bendOver(w.map, kind, w.ship, x, y), deepest = Math.max(...Array.from({ length: 90 }, (_, i) => under(w, onWay(kind, w.ship, x, ground, y, 0.4 + (0.6 * i) / 89, {}, bend))));
      assert.ok(deepest < 80, `${name}: ${kind} to ${x}, ${y} goes ${Math.round(deepest)} deep`);
      if (bend !== SHIP.falls[kind].bend) bent++;
    }
    if (name === 'the dam') assert.ok(bent > 20, `${bent}`);
  }
});

test('carriers fly over it as well, both ways', () => {
  for (const { w, name } of FIELDS) for (const [x, y, z] of places(w, 420)) {
    const c = launch(w, { job: 'bring', x, y, z, face: 1 });
    for (let t = 0; t < CARRIER.arrive + CARRIER.wait + CARRIER.leave; t += 0.2) {
      const at = carrierAt({ ...c, t }, w.ship, {});
      if (Math.hypot(at.x - x, at.z - y) > SHIP.reach.land.near) assert.ok(under(w, at) < 0, `${name}: to ${x}, ${y} at ${t}`);
    }
  }
});

test('and so does a wing', () => {
  for (const [x, y] of [[1200, 900], [2000, 1500], [1500, 3500], [1800, 4800]]) {
    const w = createWorld(4, { seed: 1, loadout: ['wing'] });
    Object.assign(w, { opening: null });
    Object.assign(w.player, { x, y, mode: 'mech', hp: Infinity });
    launchStrike(w, 'wing', x, y, 0, -1);
    for (let i = 0; i < 120; i++) {
      watch(w, 0.05);
      w.enemies.length = 0;
      for (const c of w.wings.flatMap((g) => g.craft)) {
        const at = {};
        if (escortAt(w.ship, c, at)) assert.ok(under(w, at) < 40, `to ${x}, ${y}: ${c.phase} ${c.t}`);
      }
    }
  }
});

test('where a slope is in the way of the shells the ship goes where it is not, and the strike is called', () => {
  const { w } = FIELDS[0], def = w.arsenal.barrage, all = places(w).map(([x, y]) => ({ x, y })), barred = all.filter((at) => stoppedShare(w, w.ship, def, at, 0, -1) >= WARD.roof.refuse);
  assert.ok(barred.length > 1, `${barred.length} of ${all.length}`);
  for (const at of barred) {
    const { place, share } = bestPlace(w, def, at, 0, -1);
    assert.ok(place > 0 && share <= SHIP.reach.stay, `${at.x}, ${at.y}: ${share}`);
    for (const id of ['barrage', 'railgun', 'sunlance']) assert.ok(!judge(w, id, at, 0, -1).barred, id);
  }
});

test('from its usual place such a shell goes off on the slope', () => {
  const { w } = FIELDS[0], [x, y] = places(w).find(([px, py]) => barredTo(w, px, py)), end = { ...endOf(w, w.ship, 'beam', x, y) };
  assert.equal(end.stopped, 'land');
  assert.ok(Math.hypot(end.x - x, end.y - y) > 40);
});

test('for what is set down nobody jumps and nothing is refused', () => {
  const w = createWorld(4, { seed: 1 }), all = places(w);
  let leaps = 0;
  for (const id of ['squad', 'sentry', 'resupply', 'emp']) for (const [x, y] of all.filter((_, i) => i % 9 === 0)) assert.ok(id === 'squad' ? judge(w, id, { x, y }, 0, -1).why !== 'land' : !judge(w, id, { x, y }, 0, -1).barred, id);
  for (const id of ['resupply', 'sentry', 'emp']) launchStrike(w, id, ...all[Math.floor(all.length / 2)], 0, -1);
  watch(w, 6, (ev) => { if (ev.type === 'shipLeaps') leaps++; });
  assert.equal(leaps, 0);
});
