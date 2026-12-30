// What must not be heard: a broken wall that nobody wears on any more, and the ground from high up in the opening drop, and crickets in a fight.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AudioStandIn } from './lib/headless/audio.mjs';
import { createAudio } from '../src/audio/index.ts';
import { OPENING, RAMPART, SOUND } from '../src/config/index.ts';
import { fallOf, isClosed, timeAtHeight } from '../src/core/flight/opening.ts';
import { startOpening } from '../src/sim/player.ts';
import { createWorld } from '../src/sim/world.ts';

/** The game's audio beside a world that does not move by itself; made: the voices so far. */
async function listen(world) {
  const context = new AudioStandIn();
  await context.resume();
  const audio = createAudio({ context }), { player: p } = world, ear = () => ({ x: p.x, y: p.y, z: p.z, yaw: 0, fall: fallOf(world) }), made = [];
  audio.resume();
  audio.update(world, ear(), 1 / 60);
  const { E } = audio.debug, make = E.voice;
  E.voice = (spec) => { const v = make(spec); if (v) made.push(v); return v; };
  return { audio, E, made, update: () => audio.update(world, ear(), 1 / 60) };
}

test('a stretch of wall snaps while something wears it down, and is silent soon after', async () => {
  const world = createWorld(1, { seed: 3 }), [piece] = world.rampart.pieces, { player: p } = world, { audio, made, update } = await listen(world);
  Object.assign(p, { x: piece.x, y: piece.y });
  const cracks = (secs, harm) => {
    made.length = 0;
    for (let t = 0; t < secs; t += 0.1) {
      world.time += 0.1;
      piece.wall.hp -= harm;
      update();
    }
    return made.filter((v) => v.bus === 'siege').length;
  };
  piece.wall.hp = piece.wall.maxHp * RAMPART.wear.groans * 0.5;
  assert.ok(cracks(10, 1) > 3);
  cracks(SOUND.wall.rest + 0.5, 0);
  assert.equal(cracks(60, 0), 0);
  assert.ok(cracks(10, 1) > 3); // and again with the next attack
  audio.dispose();
});

test('nothing on the ground is heard from high up in the opening drop', async () => {
  const world = createWorld(2, { seed: 5 }), { x, y } = world.player;
  startOpening(world, 0);
  const { audio, E, update } = await listen(world), near = () => E.voice({ x: x + 200, y, range: SOUND.ranges.medium, prio: 9 });
  assert.equal(near(), null);
  world.opening = null;
  update();
  assert.ok(near());
  audio.dispose();
});

test('crickets stop at a blast nearby, and come back only after a good while of quiet', async () => {
  const world = createWorld(2, { seed: 5 }), { x, y } = world.player, { audio, E, update } = await listen(world), { quiet } = SOUND.still, bed = E.bed, crickets = [];
  E.bed = (name, o) => { const h = bed(name, o); if (name === 'crickets') crickets.push(h); return h; };
  const pass = (secs) => { for (let t = 0; t < secs; t += 0.25) { E.ac.tick(0.25); update(); } return crickets.at(-1)?.g.gain.value ?? 0; };
  const blast = (far) => audio.play({ type: 'explosion', x: x + far, y, radius: 60, source: 'barrage' });
  blast(3000);
  assert.ok(pass(quiet + 3) > 0);
  blast(9000);
  assert.ok(pass(1) > 0);
  blast(3000);
  assert.equal(pass(1), 0);
  assert.equal(pass(quiet - 1.5), 0);
  assert.ok(pass(3) > 0);
  audio.dispose();
});

test('the noise of a building site is heard only while it is still, its siren always', async () => {
  const world = createWorld(2, { seed: 5, mods: { defendTarget: 'generator' } }), { player: p, works, structures: [site] } = world, { audio, E, made, update } = await listen(world);
  const smith = world.people.list.find((a) => a.state !== 'aboard'), lasting = ['weldArc', 'truckEngine', 'trackClatter', 'airSiren'], loop = E.loop, names = [];
  E.loop = (name, ...how) => { const h = loop(name, ...how); if (h && lasting.includes(name)) names.push(name); return h; };
  const pass = (secs) => { made.length = names.length = 0; for (let t = 0; t < secs; t += 0.1) { E.ac.tick(0.1); update(); } };
  Object.assign(p, { x: works.dozers[0].x, y: works.dozers[0].y });
  Object.assign(smith, { state: 'work', pose: 3, x: p.x + 100, y: p.y });
  const heard = () => made.some((v) => v.x === smith.x && v.y === smith.y);
  pass(5);
  assert.ok(heard());
  audio.play({ type: 'shot', x: p.x, y: p.y, mode: 'mech', gun: 'cannon' });
  audio.play({ type: 'siren', x: site.x, y: site.y, t: 5 });
  pass(1);
  pass(5);
  assert.ok(!heard() && !names.includes('truckEngine'));
  pass(SOUND.still.quiet + 3);
  assert.ok(heard() && names.includes('truckEngine'));
  audio.dispose();
});

test('the falls of the dam are heard near the ground, not from high up', async () => {
  const world = createWorld(4, { seed: 5 });
  startOpening(world, 0);
  const { audio, E, update } = await listen(world), loop = E.loop, roars = [];
  E.loop = (name, ...how) => { const h = loop(name, ...how); if (h && name === 'damRoar') roars.push(h); return h; };
  update();
  assert.equal(roars.length, 0);
  world.opening = null;
  update();
  assert.equal(roars.length, 1);
  audio.dispose();
});

test('rain is low on the way down, nothing in the clouds, and fades again on the ride home', async () => {
  const world = createWorld(5, { seed: 5 }), { player: p } = world, { above } = SOUND.ambience;
  assert.ok(isClosed(world.map));
  startOpening(world, 0);
  const { audio, E, update } = await listen(world), bed = E.bed, beds = {};
  E.bed = (name, o) => (beds[name] = bed(name, o));
  const heard = () => { for (let t = 0; t < 1; t += 0.25) { E.ac.tick(0.25); update(); } return beds.rainBed?.g.gain.value ?? 0; };
  const at = (height) => { world.opening.t = timeAtHeight(height); return heard(); };
  assert.equal(at(OPENING.clouds.low.at + 100), 0);
  const high = at(5000);
  assert.equal(beds.rainMetal?.g.gain.value ?? 0, 0);
  world.opening = null;
  const full = heard();
  assert.ok(Math.abs(high / full - above.high.rain) < 0.01);
  p.z = 5000;
  assert.ok(Math.abs(heard() / full - above.high.rain) < 0.01);
  audio.dispose();
});
