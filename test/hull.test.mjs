import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';
import { spawnBullet } from '../src/sim/combat.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { hullTop } from '../src/sim/hull.ts';
import { heightAt } from '../src/sim/terrain.ts';
import { ENEMIES, PLAYER } from '../src/config/index.ts';

const DT = 1 / 60;
const LARGE = Object.keys(ENEMIES).filter((type) => ENEMIES[type].hull), SMALL = Object.keys(ENEMIES).filter((type) => !ENEMIES[type].hull);

function facing(type) {
  const world = createWorld(5, { seed: 5 }), { player: p } = world;
  world.sentries.length = world.allies.length = 0;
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
  for (const type of [...LARGE, ...SMALL]) {
    const { world, e } = facing(type), { height, radius } = ENEMIES[type];
    stepWorld(world, emptyInput(), DT);
    const top = hullTop(world, e.x, e.y);
    if (SMALL.includes(type)) assert.equal(top, 0, type);
    else assert.ok(top > height * 0.7 && hullTop(world, e.x + radius * 0.9, e.y) < top, type);
    assert.equal(hullTop(world, e.x + radius * 1.1, e.y), 0, `${type}: nothing beside it`);
  }
});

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
