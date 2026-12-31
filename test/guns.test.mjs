// The mech's main guns: a magazine poured out and loaded again, and its rockets (sim/player/guns.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARMOR, ENEMIES, EXPLOSION, MAG_REST, PLAYER, WEAPONS } from '../src/config/index.ts';
import { explode, meetAt, spawnBullet, updateBullets } from '../src/sim/combat.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { heightAt } from '../src/sim/terrain.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';
import { fading } from '../src/core/battle/falloff.ts';
import { openField } from './lib/battle.mjs';

const DT = 1 / 60, BURSTS = Object.values(WEAPONS).filter((gun) => gun.mag);

/** A night the player stands through with one gun: hold(seconds, fire) → its events with their time. */
function range(weapon, change = {}) {
  const world = Object.assign(createWorld(2, { seed: 3, weapon }), change), p = world.player, input = emptyInput();
  world.events.drain();
  let time = 0;
  const hold = (seconds, fire = true) => {
    const seen = [];
    for (const end = time + seconds; time < end; time += DT) {
      p.hp = p.maxHp;
      stepWorld(world, Object.assign(input, { fire, ax: p.x, ay: p.y - 500, tx: p.x, ty: p.y - 500 }), DT);
      for (const ev of world.events.drain()) if (['shot', 'reload', 'reloaded'].includes(ev.type)) seen.push({ type: ev.type, time });
    }
    return seen;
  };
  hold(0.5, false); // the arrival is over
  return { world, p, hold };
}
const count = (events, type) => events.filter((ev) => ev.type === type).length;

test('held fire empties a magazine, loads it and goes on', () => {
  for (const { id, mag, rate, reload } of BURSTS) {
    const { hold } = range(id), events = hold((mag / rate + reload) * 2 + 0.3), done = events.findIndex((ev) => ev.type === 'reload');
    assert.equal(count(events.slice(0, done), 'shot'), mag, `${id}: rounds in a burst`);
    const next = events.find((ev, i) => i > done && ev.type === 'shot');
    assert.ok(Math.abs(next.time - events[done].time - reload) < 0.1, `${id}: ${next.time - events[done].time} s to load`);
    assert.ok(count(events, 'reload') >= 2, `${id}: it goes on by itself`);
  }
});

test('a magazine that was let go early fills up again without a reload', () => {
  for (const { id, mag, rate, reload } of BURSTS) {
    const { p, hold } = range(id);
    hold((mag - 1.5) / rate);
    assert.equal(p.rounds, 1, `${id}: none grows back between two shots of a held trigger`);
    assert.equal(count(hold(1 / rate + MAG_REST + reload, false), 'reload'), 0);
    assert.equal(p.rounds, mag);
  }
});

/** What one shot, flying level at a share `at` of its height, or at its 'weak' spot or 'body', takes off the front of a machine that stands still. */
function lost(type, shot, at) {
  const world = createWorld(1, { seed: 11, loadout: [], giant: false }), { x, y } = world.player, { height, radius } = ENEMIES[type];
  world.enemies.length = 0;
  const e = Object.assign(spawnEnemy(world, type, x, y - 600), { hp: 1e6, maxHp: 1e6, facing: Math.PI / 2 }), foot = heightAt(world.map, e.x, e.y), far = Math.max(radius + 80, 900);
  const levels = Array.from({ length: 100 }, (_, i) => (i / 100) * height), meets = (up) => { const met = meetAt(e, 0, -far, 0, -1, up, 0); return met.at < Infinity && met.part; };
  const up = at === 'weak' ? levels.find((z) => meets(z) === 'weak') : at === 'body' ? levels.find((z) => meets(z) === 'shell') : at * height;
  if (!world.bigEnemies.includes(e)) world.grid.insert(e);
  spawnBullet(world, { x, y: e.y + far, z: foot + up, vx: 0, vy: -3000, life: 1, ...shot });
  for (let i = 0; i < 60; i++) updateBullets(world, DT);
  return e.maxHp - e.hp;
}
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, b), `${what}: ${a} for ${b}`);

test('a rocket damages the part it hits only once', () => {
  const R = PLAYER.mech.rockets, rocket = { damage: R.damage, ap: R.ap, splash: R.splash, rocket: true };
  near(lost('massif', rocket, 'body'), R.damage * ARMOR.equal, 'the hide');
  near(lost('massif', rocket, 'weak'), R.damage * ARMOR.weak, 'the belly');
  near(lost('charger', rocket, 0.5), R.damage, 'a charger from the front');
});

test('a shoulder rocket is for the machine it meets: what stands beside takes a blast of a lower penetration, and a giant none of it', () => {
  const { ap, apBlast, damage, splash } = PLAYER.mech.rockets;
  const w = createWorld('defence', { seed: 3 }), lost = (type, share) => {
    const e = Object.assign(spawnEnemy(w, type, 1800, 5000), { hp: 1e5, maxHp: 1e5, emerge: 0 }), before = e.hp;
    w.enemies = [e];
    w.grid.clear();
    if (ENEMIES[type].radius < 40) w.grid.insert(e); // larger ones are looked at one by one
    explode(w, e.x + ENEMIES[type].radius * share, e.y, splash, damage, { ap, apBlast, own: true, noSelf: true });
    e.dead = true;
    return Math.round(before - e.hp);
  };
  assert.deepEqual([lost('colossus', 0.9), lost('colossus', 1.1)], [Math.round(damage * ARMOR.equal), 0]);
  assert.deepEqual([lost('charger', 0.9), lost('charger', 1.1)], [damage, Math.round(damage * ARMOR.equal)]);
});

test('an unobstructed shell bursts at muzzle range without hitting enemies far below it', () => {
  const { world, p } = range('autocannon'), gun = WEAPONS.autocannon;
  const ground = heightAt(world.map, p.x, p.y), z = ground + 3000;
  world.bullets.length = 0;
  world.grid.clear();
  const target = spawnEnemy(world, 'leaper', p.x, p.y);
  world.grid.insert(target);
  const before = target.hp;
  spawnBullet(world, { ...gun, x: p.x, y: p.y + gun.range, z, vx: 0, vy: -gun.speed, gun: gun.id, life: gun.range / gun.speed });
  for (let tick = 0; tick < 80 && world.bullets.length; tick++) updateBullets(world, DT);
  const blasts = world.events.drain().filter(event => event.type === 'explosion' && event.source === gun.source);
  assert.equal(blasts.length, 1);
  assert.ok(Math.abs(blasts[0].y - p.y) < 1e-6);
  assert.ok(Math.abs(blasts[0].lift - 3000) < 1e-6);
  assert.equal(target.hp, before);
});

test('a piercing round goes through everybody in its line, dead or not, and a shell of the autocannon ends on the first', () => {
  const felled = (id, type) => {
    const { world, p } = range(id), gun = WEAPONS[id], n = 40;
    world.enemies.length = 0;
    world.grid.clear();
    for (let i = 0; i < n; i++) world.grid.insert(Object.assign(spawnEnemy(world, type, p.x, p.y - 200 - i * 24), { hp: 1e6, maxHp: 1e6 }));
    spawnBullet(world, { ...gun, x: p.x, y: p.y, vx: 0, vy: -gun.speed, gun: id, life: 1, splash: 0 });
    for (let k = 0; k < 60 && world.bullets.length; k++) updateBullets(world, DT);
    return world.enemies.filter((e) => e.hp < e.maxHp).length;
  };
  assert.deepEqual([felled('piercing', 'mite'), felled('piercing', 'mortar')], [40, 40]);
  assert.equal(felled('autocannon', 'mite'), 1);
});

test('an exposed nest takes the impact and one blast on its weak spot', () => {
  const { world, center: [x, y] } = openField();
  const gun = WEAPONS.autocannon, def = ENEMIES.greatnest;
  const nest = spawnEnemy(world, 'greatnest', x, y);
  nest.facing = Math.PI / 2 - Math.PI / nest.scutes.length;
  const from = def.radius + 92;
  nest.scutes[0] = 0;
  const z = Array.from({ length: 99 }, (_, i) => def.height * (0.99 - i * 0.01)).find(up => {
    const hit = meetAt(nest, 0, -from, 0, -1, up, 0, gun.radius);
    return hit.at < Infinity && hit.part === 'weak';
  });
  assert.ok(z > 0);
  function fire() {
    const before = nest.hp;
    spawnBullet(world, { ...gun, x, y: y + from, z, vx: 0, vy: -gun.speed, life: 1 });
    for (let i = 0; i < 60 && world.bullets.length; i++) updateBullets(world, DT);
    return before - nest.hp;
  }
  nest.scutes[0] = 1;
  assert.equal(fire(), 0, 'the breaking plate still covers this shot');
  assert.equal(nest.scutes[0], 0);
  near(fire(), (gun.damage + gun.blast) * ARMOR.weak, 'impact and burst');
});

test('blast pressure reaches the exposed rear band in 3D and cannot pass through the front', () => {
  const { world, center: [x, y] } = openField();
  const enemy = spawnEnemy(world, 'beetle', x, y);
  enemy.facing = 0;
  world.grid.insert(enemy);
  const { radius, height, weak } = ENEMIES.beetle;
  const lost = (side, z, reach) => {
    enemy.hp = 1000;
    explode(world, x + side * (radius + 30), y, reach, 100, { ap: 3, airburstZ: z });
    return 1000 - enemy.hp;
  };
  const z = weak.band[0] * height - 4;
  const gap = Math.hypot(30, 4);
  near(lost(-1, z, 40), 100 * ARMOR.weak * fading(EXPLOSION.fall)(gap, 40), 'surface falloff');
  assert.equal(lost(-1, z, 30), 0);
  assert.equal(lost(1, z, 200), 0);
});

test('a round goes through no wall and nobody, however fast it is', () => {
  const { world, p } = range('piercing'), { speed, damage, range: reach } = WEAPONS.piercing;
  world.enemies.length = 0;
  const e = spawnEnemy(world, 'mite', p.x, p.y - 700);
  world.grid.clear();
  world.grid.insert(e);
  for (let off = 0; off < 100; off += 7) {
    e.dead = false;
    e.hp = 1e9;
    world.bullets.length = 0;
    spawnBullet(world, { x: p.x, y: p.y - 300 - off, vx: 0, vy: -speed, gun: 'piercing', life: reach / speed, damage, radius: 1, owner: 'player' });
    const before = e.hp;
    for (let k = 0; k < 10 && world.bullets.length; k++) updateBullets(world, DT);
    assert.ok(e.hp < before, `from ${300 + off} short of it`);
  }
});
