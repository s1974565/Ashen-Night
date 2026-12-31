import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES, GAME, PROWLER } from '../src/config/index.ts';
import { killEnemy, scuteAngle, spawnBullet } from '../src/sim/combat.ts';
import { heightAt } from '../src/sim/terrain.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const NIGHT = 3, DT = GAME.fixedDt;
const night = (opts = {}) => createWorld(NIGHT, { seed: 5, difficulty: 'normal', loadout: ['barrage'], ...opts });
const of = (world, type) => world.enemies.filter((e) => e.type === type);
/** Step the world for s seconds with the player out of harm's way; returns the events. */
function run(world, s) {
  const seen = [];
  for (let t = 0; t < s; t += DT) {
    world.player.hp = world.player.maxHp;
    stepWorld(world, emptyInput(), DT);
    seen.push(...world.events.drain());
  }
  return seen;
}
const types = (events) => events.map((e) => e.type);

test('a scute takes all that comes from its side until it comes off, and then that side lies open', () => {
  const world = night(), [nest] = of(world, 'greatnest'), a = scuteAngle(nest, 2), { radius } = ENEMIES.greatnest;
  const shoot = (n) => {
    const events = [];
    for (let k = 0; k < n; k++) {
      const x = nest.x + Math.cos(a) * (radius + 60), y = nest.y + Math.sin(a) * (radius + 60);
      spawnBullet(world, { x, y, z: heightAt(world.map, nest.x, nest.y) + 90, vz: 0, vx: -Math.cos(a) * 1500, vy: -Math.sin(a) * 1500, life: 0.5, damage: 400, ap: 9, owner: 'player' });
      stepWorld(world, emptyInput(), DT);
      stepWorld(world, emptyInput(), DT);
      events.push(...world.events.drain());
    }
    return events;
  };
  const whole = nest.hp;
  shoot(2);
  assert.equal(nest.hp, whole, 'the body is covered');
  const off = shoot(12).filter((e) => e.type === 'scuteOff');
  assert.equal(off.length, 1);
  assert.ok(nest.hp < whole, 'and now it is hurt');
});

test('destroying the glands drops the mother’s shield', () => {
  const world = night(), m = world.mother;
  const [first, ...rest] = [...m.glands];
  killEnemy(world, first, 'player');
  run(world, 0.1);
  for (const g of rest) killEnemy(world, g, 'player');
  const events = types(run(world, 0.1));
  assert.ok(events.includes('shieldDown') && !m.shield);
  assert.ok(!world.shielded.includes(m));
});

function withProwler(swarm = 1) {
  const world = night({ swarm });
  world.time = PROWLER.at;
  run(world, DT);
  return world;
}

const liveColossi = world => of(world, PROWLER.enemy).filter(enemy => !enemy.dead);

test('a living prowler prevents a second colossus from arriving', () => {
  const world = withProwler(1.5), first = world.prowler.e;
  world.time += PROWLER.after * 2;
  assert.ok(!types(run(world, DT)).includes('giantMore'));
  assert.deepEqual(liveColossi(world), [first]);
});

test('no other colossus comes once the last nest is gone', () => {
  const world = withProwler();
  killEnemy(world, world.prowler.e, 'player');
  run(world, DT);
  for (const e of [...world.enemies]) if (e.objective) killEnemy(world, e, 'player');
  world.time += PROWLER.after;
  assert.ok(!types(run(world, DT)).includes('giantMore'));
  world.time += PROWLER.after;
  assert.ok(!types(run(world, DT)).includes('giantMore'));
  assert.equal(liveColossi(world).length, 0);
});

test('each great nest that falls gives a mech into reserve, once', () => {
  const world = night(), had = world.reinforce, [first, second] = of(world, 'greatnest').filter(enemy => enemy.objective);
  killEnemy(world, first, 'player');
  assert.equal(run(world, 0.2).filter((e) => e.type === 'reinforceGain').length, 1);
  assert.equal(world.reinforce, had + 1);
  killEnemy(world, second, 'player');
  killEnemy(world, of(world, 'nest').find((e) => e.objective), 'player');
  run(world, 0.2);
  assert.equal(world.reinforce, had + 2);
});
