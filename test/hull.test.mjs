// What flies in and goes off does so on the body of a large machine, not on the ground under it (sim/hull.js), and a salvo that comes packed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.js';
import { explode, spawnBullet } from '../src/sim/combat.js';
import { launchStrike } from '../src/sim/calls.js';
import { spawnEnemy } from '../src/sim/enemies.js';
import { hullTop } from '../src/sim/hull.js';
import { landsAt, opensAt, packedWith, passStarts, salvoCount } from '../src/sim/salvo.js';
import { heightAt } from '../src/sim/terrain.js';
import { ENEMIES, PLAYER, STRIKES } from '../src/config/index.js';

const DT = 1 / 60;
const LARGE = Object.keys(ENEMIES).filter((type) => ENEMIES[type].hull), SMALL = Object.keys(ENEMIES).filter((type) => !ENEMIES[type].hull);

/** A world with nothing in it but a machine of a type that stands still and does not die. */
function facing(type) {
  const world = createWorld(1, { seed: 5 }), { player: p } = world;
  const e = spawnEnemy(world, type, p.x + 500, p.y);
  Object.assign(e, { hp: 1e9, maxHp: 1e9, stun: 1e3 });
  world.reindexEnemies?.();
  return { world, e };
}

/** The world plays for some seconds; every event of a type. */
function play(world, seconds, type) {
  const out = [];
  for (let t = 0; t < seconds; t += DT) {
    world.player.hp = world.player.maxHp;
    stepWorld(world, emptyInput(), DT);
    out.push(...world.events.drain().filter((ev) => ev.type === type));
  }
  return out;
}

test('only large machines hold up what falls on them', () => {
  assert.ok(['colossus', 'massif', 'charger', 'brood'].every((type) => LARGE.includes(type)));
  for (const type of [...LARGE, ...SMALL]) {
    const { world, e } = facing(type), { height, radius } = ENEMIES[type];
    stepWorld(world, emptyInput(), DT);
    const top = hullTop(world, e.x, e.y);
    if (SMALL.includes(type)) assert.equal(top, 0, type);
    else assert.ok(top > height * 0.7 && hullTop(world, e.x + radius * 0.9, e.y) < top, type);
    assert.equal(hullTop(world, e.x + radius * 1.1, e.y), 0, `${type}: nothing beside it`);
  }
});

for (const id of ['barrage', 'cluster', 'airstrike']) {
  test(`${id}: goes off on the back of a colossus, on the ground beside it and under a mite`, () => {
    const { world, e } = facing('colossus'), { radius, height } = ENEMIES.colossus;
    launchStrike(world, id, e.x, e.y, 1, 0);
    const hits = play(world, STRIKES[id].delay + 20, 'explosion').filter(({ source }) => source === id);
    const over = hits.filter(({ x, y }) => Math.hypot(x - e.x, y - e.y) < radius * 0.95), beside = hits.filter(({ x, y }) => Math.hypot(x - e.x, y - e.y) > radius * 1.1);
    assert.ok(over.length > 1 && beside.length > 1, `${over.length} on it, ${beside.length} beside it`);
    assert.ok(over.every(({ lift }) => lift > height * 0.5) && beside.every(({ lift }) => !lift));

    const small = facing('mite');
    launchStrike(small.world, id, small.e.x, small.e.y, 1, 0);
    assert.ok(play(small.world, STRIKES[id].delay + 20, 'explosion').every(({ lift }) => !lift));
  });
}

test('a rocket goes off where it touches, on a large machine and on a small one', () => {
  const { rockets: R } = PLAYER.mech;
  for (const type of ['colossus', 'mite']) {
    const { world, e } = facing(type), z = heightAt(world.map, e.x, e.y) + ENEMIES[type].height * 0.5;
    spawnBullet(world, { x: e.x - ENEMIES[type].radius - 60, y: e.y, z, vx: R.speed, vy: 0, vz: 0, damage: R.damage, ap: R.ap, radius: R.radius, life: 2, splash: R.splash, rocket: true, tx: e.x + 900, ty: e.y });
    const { x } = e, [hit] = play(world, 2, 'explosion'); // the blast throws a small one away
    assert.ok(hit.x < x + 1 && hit.x > x - ENEMIES[type].radius - 60, `${type}: on its near side`);
    assert.ok(Math.abs(hit.lift - ENEMIES[type].height * 0.5) < 25, `${type}: at the height it flew at, not ${hit.lift}`);
  }
});

test('how high a blast goes off changes nothing of what it does', () => {
  const [low, high] = [0, 300].map((lift) => {
    const { world, e } = facing('colossus');
    stepWorld(world, emptyInput(), DT);
    explode(world, e.x, e.y, 125, 240, { ap: 7, friendly: true, lift });
    return e.maxHp - e.hp;
  });
  assert.ok(low > 0 && low === high);
});

test('the carriers of a cluster salvo open one by one, each just before its rounds land around it, and every pass is one blow on the whole area', () => {
  const def = STRIKES.cluster, { world, e } = facing('mite');
  launchStrike(world, 'cluster', e.x, e.y, 1, 0);
  stepWorld(world, emptyInput(), DT);
  const { points, x, y } = [...world.beacons, ...world.strikes].find((s) => s.points), packs = new Map();
  assert.equal(points.length, salvoCount(def));
  points.forEach(([px, py, ox, oy], n) => {
    const first = packedWith(def, n), fall = landsAt(def, n) - opensAt(def, n);
    packs.set(first, [...(packs.get(first) ?? []), n]);
    assert.deepEqual([ox, oy], points[first].slice(2), 'one place for each carrier');
    assert.ok(Math.hypot(px - x, py - y) <= def.spread + 1e-6 && Math.hypot(px - ox, py - oy) < def.spread);
    assert.ok(fall >= def.split.fall - 1e-9 && fall < 1 && (!n || landsAt(def, n) >= landsAt(def, n - 1)));
  });
  assert.ok([...packs.values()].every((rounds) => rounds.length >= 3 && rounds.length <= 5));
  const starts = passStarts(def);
  for (const [i, start] of starts.entries()) {
    const pass = points.slice(i * def.count, (i + 1) * def.count), long = landsAt(def, (i + 1) * def.count - 1) - start;
    assert.ok(long < 0.4 && (!i || start - starts[i - 1] > long * 2), 'a short blow, then a rest');
    let open = 0, all = 0;
    for (let px = -def.spread; px <= def.spread; px += 20) {
      for (let py = -def.spread; py <= def.spread; py += 20) {
        if (Math.hypot(px, py) > def.spread) continue;
        all++;
        if (!pass.some(([qx, qy]) => Math.hypot(qx - x - px, qy - y - py) < def.splash)) open++;
      }
    }
    assert.ok(open / all < 0.06, `${open} of ${all} places left out by pass ${i}`);
  }
});

test('rounds aimed at the eye of a colossus fly on to it and do not end in the air before it', () => {
  const { radius, height, neck, weak } = ENEMIES.colossus, { world, e } = facing('colossus');
  const reach = (share) => { // of a level shot at that share of its height: how far from its middle it ends
    world.events.drain();
    spawnBullet(world, { x: e.x - 400, y: e.y, z: heightAt(world.map, e.x, e.y) + height * share, vx: 1200, vy: 0, damage: 1, ap: 2, life: 2, owner: 'ally' });
    for (let t = 0; t < 1; t += DT) {
      stepWorld(world, emptyInput(), DT);
      const hit = world.events.drain().find((ev) => ev.type === 'hit' && ev.enemy === 'colossus');
      if (hit) return e.x - hit.x;
    }
    return NaN;
  };
  const eye = reach((weak.band[0] + weak.band[1]) / 2), flank = reach(0.3);
  assert.ok(Math.abs(eye - radius * neck) < 6, `the eye: ${eye}`);
  assert.ok(Math.abs(flank - radius) < 6, `the body: ${flank}`);
});
