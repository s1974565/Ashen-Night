// The mech's main guns: a magazine poured out and loaded again, and its rockets (sim/player/guns.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARMOR, ENEMIES, MAG_REST, PLAYER, WEAPONS } from '../src/config/index.js';
import { spawnBullet, updateBullets } from '../src/sim/combat.js';
import { spawnEnemy } from '../src/sim/enemies.js';
import { heightAt } from '../src/sim/terrain.js';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.js';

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
  const { mag, rate, reload } = WEAPONS.autocannon, { p, hold } = range('autocannon');
  hold(3 / rate);
  assert.ok(p.rounds > 0 && p.rounds < mag);
  assert.equal(count(hold(MAG_REST + reload, false), 'reload'), 0);
  assert.equal(p.rounds, mag);
});

test('a faster gun loads faster, and the gatling and the fire never do', () => {
  const { mag, rate, reload } = WEAPONS.autocannon, { hold } = range('autocannon', { cannonRateMult: 2 });
  assert.equal(count(hold((mag / rate + reload) / 2 + 0.1), 'reloaded'), 1);
  for (const id of Object.keys(WEAPONS).filter((key) => !WEAPONS[key].mag)) assert.equal(count(range(id).hold(6), 'reload'), 0, id);
});

test('rockets leave the way the crosshair looks, up and down too', () => {
  const { world, p } = range('gatling'), { scatter, range: reach } = PLAYER.mech.rockets, input = emptyInput();
  world.enemies.length = 0;
  for (const pitch of [0.8, 0.3, -0.5]) {
    p.rocketCd = 0;
    world.bullets.length = 0;
    stepWorld(world, Object.assign(input, { alt: true, ax: p.x, ay: p.y - 500, pitch }), DT);
    const b = world.bullets.find((shot) => shot.rocket), slope = b.vz / Math.hypot(b.vx, b.vy);
    if (pitch > 0) assert.ok(Math.abs(Math.atan(slope) - pitch) < scatter / reach, `${pitch}: ${Math.atan(slope)}`);
    else assert.ok(slope < 0, `${pitch}: ${slope}`);
    p.rocketQueue = 0;
  }
});

test('rockets reload in the time their upgrades leave', () => {
  const input = Object.assign(emptyInput(), { alt: true });
  const waits = [0, 1, 2, 3].map((rockets) => {
    const world = createWorld(2, { seed: 3, upgrades: { rockets } });
    stepWorld(world, Object.assign(input, { ax: world.player.x, ay: world.player.y - 500 }), DT);
    return world.player.rocketCd;
  });
  assert.deepEqual(waits, [8, 7, 6, 4]);
});

/** What one shot, flying level at a share `frac` of its height, takes off the front of a machine that stands still. */
function lost(type, shot, frac) {
  const world = createWorld(1, { seed: 9, loadout: [], giant: false }), { x, y } = world.player, { height, radius } = ENEMIES[type];
  world.enemies.length = 0;
  const e = Object.assign(spawnEnemy(world, type, x, y - 600), { hp: 1e6, maxHp: 1e6, facing: Math.PI / 2 }), foot = heightAt(world.map, e.x, e.y);
  world.grid.insert(e);
  spawnBullet(world, { x, y: e.y + radius + 80, z: foot + frac * height, vx: 0, vy: -1000, life: 1, ...shot });
  for (let i = 0; i < 30; i++) updateBullets(world, DT);
  return e.maxHp - e.hp;
}
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, b), `${what}: ${a} for ${b}`);

test('a round does its damage by penetration and armour alone, twice that on a weak spot, whoever fires', () => {
  for (const owner of ['player', 'ally', 'sentry', 'wing']) {
    for (const type of ['colossus', 'massif']) {
      const { armor, weak: { band, armor: thin } } = ENEMIES[type], eye = (band[0] + band[1]) / 2, shot = (ap) => ({ damage: 100, ap, owner });
      near(lost(type, shot(armor - 1), 0.2), 0, `${owner}, ${type}: under its armour`);
      near(lost(type, shot(armor), 0.2), 100 * ARMOR.equal, `${owner}, ${type}: an even match`);
      near(lost(type, shot(armor + 1), 0.2), 100, `${owner}, ${type}: over it`);
      near(lost(type, shot(thin), eye), 100 * ARMOR.equal * ARMOR.weak, `${owner}, ${type}: an even match in the weak spot`);
      near(lost(type, shot(thin + 1), eye), 100 * ARMOR.weak, `${owner}, ${type}: the weak spot`);
    }
  }
});

test('a rocket does the same to what it hits, once, at the part it touches', () => {
  const R = PLAYER.mech.rockets, rocket = { damage: R.damage, ap: R.ap, splash: R.splash, rocket: true };
  near(lost('massif', rocket, 0.2), R.damage * ARMOR.equal, 'the hide');
  near(lost('massif', rocket, 0.52), R.damage * ARMOR.weak, 'the belly');
  near(lost('charger', rocket, 0.5), R.damage, 'a charger from the front');
});
