// A nest that is attacked defends itself (sim/director/hives.ts): it swells, then a pack pours out of it and goes for the player; its guns aim at where they walk to. node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES, GAME, HIVES, PLAYER } from '../src/config/index.ts';
import { engage } from '../src/sim/combat/damage.ts';
import { spawnEnemy, updateEnemies, updateEnemyShots } from '../src/sim/enemies.ts';
import { sharedOut } from '../src/sim/kinds.ts';
import { dropShield } from '../src/sim/shields.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const DT = GAME.fixedDt;

/** A night with nothing on the field but one of its hives; the player stands `off` from its rim. */
function before(id, pickHive, off = 420) {
  const world = createWorld(id, { seed: 5, difficulty: 'normal', loadout: [] }), hive = world.hives.find(pickHive), p = world.player, { x, y, type } = hive.nest;
  world.hives = [hive];
  world.landed = true; // no squad comes along
  world.allies.length = 0;
  const [cx, cy] = [world.arena.w / 2 - x, world.arena.h / 2 - y], l = Math.hypot(cx, cy) || 1, r = ENEMIES[type].radius + off;
  Object.assign(p, { mode: 'mech', x: x + (cx / l) * r, y: y + (cy / l) * r });
  const alone = () => { world.enemies = world.enemies.filter((e) => e === hive.nest || hive.parts.includes(e)); world.assault = null; world.packs.t = 99; };
  alone();
  hive.post = null;
  return { world, hive, alone };
}

/** Run s seconds; returns the events of the hive as [type, t]. */
function run(world, s, each = () => {}) {
  const seen = [];
  for (let t = 0; t < s; t += DT) {
    world.player.hp = world.player.maxHp;
    each(t);
    stepWorld(world, emptyInput(), DT);
    for (const ev of world.events.drain()) if (/^nest(Stirs|Pours)$/.test(ev.type)) seen.push([ev.type, t, ev]);
  }
  return seen;
}

test('a nest that is hit swells and then pours out a pack of small ones after the player, but not at their feet, and rests before the next', () => {
  const { world, hive } = before(3, ({ nest }) => nest.type === 'nest'), p = world.player, born = new Set(world.enemies), late = [];
  engage(world, hive.nest, 'player');
  const events = run(world, HIVES.warn + HIVES.over + 0.2, () => {
    for (const e of world.enemies) if (!born.has(e)) { born.add(e); if (e.grudge > world.time + 5) late.push([e, Math.hypot(e.x - p.x, e.y - p.y)]); }
  });
  assert.deepEqual(events.map(([type]) => type), ['nestStirs', 'nestPours']);
  assert.ok(events[1][1] - events[0][1] > HIVES.warn - 0.1, 'it gives warning');
  assert.ok(late.length > hive.out.n * 0.8, `${late.length} came`);
  for (const [e, d] of late) {
    assert.ok(d > HIVES.clear - 20, `one came out ${d | 0} from the player`);
    assert.ok(e.type in sharedOut(world, HIVES.mix).heads);
    assert.equal(e.tk, 'player');
  }
  const again = run(world, 6, () => engage(world, hive.nest, 'player'));
  assert.equal(again.length, 0, 'it rests');
  const rested = run(world, hive.out.rest, () => engage(world, hive.nest, 'player'));
  assert.ok(rested.some(([type]) => type === 'nestPours'));
});

test('a base answers as its shield is hit, and once more without a hit after its shield burst or half of its hull is gone, whatever its rest', () => {
  const { world, hive } = before('breach', ({ owner }) => owner?.shield);
  hive.owner.shield.foughtAt = world.time;
  const count = (events) => events.filter(([type]) => type === 'nestPours').length;
  assert.equal(count(run(world, 2)), 1);
  dropShield(world, hive.owner);
  hive.nest.hp = hive.nest.maxHp * 0.45;
  assert.equal(count(run(world, HIVES.warn + 0.2)), 1);
  assert.equal(count(run(world, hive.out.rest + 2)), 0);
});

test('every nest answers for itself: one that rests keeps no other from it', () => {
  const world = createWorld(3, { seed: 5, difficulty: 'normal', loadout: [] }), [a, b] = world.hives, pours = (events) => events.filter(([type]) => type === 'nestPours').length;
  world.landed = true;
  world.allies.length = 0;
  Object.assign(world.player, { x: 2500, y: 4060 });
  a.nest.foughtAt = world.time;
  assert.equal(pours(run(world, HIVES.warn + 0.2)), 1);
  b.nest.foughtAt = world.time;
  assert.equal(pours(run(world, HIVES.warn + 0.2)), 1, 'the other answers at once');
  assert.equal(pours(run(world, HIVES.warn + 0.2, () => { a.nest.foughtAt = b.nest.foughtAt = world.time; })), 0, 'and now both rest');
});

test('the crowd around a nest sleeps until the player comes near or hits one of it', () => {
  const world = createWorld(3, { seed: 5, difficulty: 'normal', loadout: [] }), crowds = world.hives.filter((h) => h.post);
  assert.equal(crowds.length, 7);
  const asleep = (h) => world.enemies.filter((e) => e.post && e.post === h.post);
  for (const h of crowds) assert.ok(asleep(h).length > 50, `${h.nest.type}: ${asleep(h).length}`);
  const [h, other] = crowds.sort((a, b) => Math.hypot(b.nest.x - world.player.x, b.nest.y - world.player.y) - Math.hypot(a.nest.x - world.player.x, a.nest.y - world.player.y)), [one] = asleep(h), at = [one.x, one.y];
  run(world, 2);
  assert.ok(Math.hypot(one.x - at[0], one.y - at[1]) < 60, 'no more than its neighbours push it');
  one.post.alarm = true;
  run(world, DT);
  assert.equal(h.post, null);
  assert.equal(one.post, null);
  assert.ok(other.post);
});

/** The share of a thorn's bolts that hit a player who goes round it at a distance `d`, `go(t)` units a second. */
function shareOf(go, d) {
  const world = createWorld(4, { seed: 5 }), p = world.player;
  Object.assign(world, { allies: [], sentries: [], structures: [], domes: [] });
  world.map.obstacles.length = 0;
  Object.assign(p, { mode: 'mech' });
  const e = spawnEnemy(world, 'thorn', p.x, p.y - d);
  world.enemies = [e];
  world.events.drain();
  let shot = 0, hit = 0, a = Math.PI / 2;
  for (let t = 0; t < 60; t += DT) {
    const v = go(t);
    a += (v / d) * DT;
    world.time += DT;
    Object.assign(p, { hp: p.maxHp, iframes: Math.max(0, p.iframes - DT), x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d, vx: -Math.sin(a) * v, vy: Math.cos(a) * v });
    updateEnemies(world, DT);
    updateEnemyShots(world, DT);
    for (const { type } of world.events.drain()) if (type === 'enemyShot') shot++;
    if (p.hp < p.maxHp) hit++;
  }
  return hit / shot;
}

test('a thorn hits whoever walks straight on, and hardly whoever keeps changing their way', () => {
  const { speed } = PLAYER.mech, walk = shareOf(() => speed, 500), weave = shareOf((t) => speed * Math.sign(Math.sin(t * 3)), 500);
  assert.ok(walk > 0.3 && walk < 0.6, `walking: ${walk}`);
  assert.ok(weave < walk * 0.75, `to and fro: ${weave} of ${walk}`);
});
