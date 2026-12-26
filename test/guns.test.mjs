// The mech's main guns: a magazine poured out and loaded again, and its rockets (sim/player/guns.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAG_REST, PLAYER, WEAPONS } from '../src/config/index.js';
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
