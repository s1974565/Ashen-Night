import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DESTRUCTION, GAME, WARD } from '../src/config/index.ts';
import { explode } from '../src/sim/combat.ts';
import { addPerson, createPeople, setExits } from '../src/sim/people.ts';
import { judge, setupWard } from '../src/sim/ward.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const DT = GAME.fixedDt;
const complex = () => createWorld(2, { seed: 5, mods: { defendTarget: 'generator' }, loadout: ['barrage'] });

function run(w, t) {
  for (let k = 0; k < t / DT; k++) {
    w.enemies.length = 0;
    stepWorld(w, emptyInput(), DT);
    w.events.drain();
  }
}

function throwAt(w, x, y) {
  Object.assign(w.player, { x: x - 500, y, vx: 0, vy: 0, hp: w.player.maxHp });
  w.call.ready = 'barrage';
  stepWorld(w, Object.assign(emptyInput(), { ax: x, ay: y, tx: x, ty: y, throwPressed: true }), DT);
  return w.events.drain().filter((ev) => ev.type.startsWith('strike') || ev.type === 'throw');
}

test('a refused strike stays armed and the core remains protected after a breach', () => {
  const w = complex();
  run(w, 1);
  const { jobs: [job] } = w.works.crews.at(-1), [, turbine] = w.structures;
  for (const [at, why] of [[job, 'works'], [turbine, 'plant']]) {
    const seen = throwAt(w, at.x, at.y);
    assert.deepEqual(seen.map((ev) => ev.type), ['strikeDenied']);
    assert.equal(seen[0].why, why);
    assert.ok(w.call.ready === 'barrage' && !w.call.cooldowns.barrage && !w.beacons.length, 'it stays armed');
  }
  w.ward.broken = true;
  w.ward.brokenAt = { x: job.x, y: job.y, t: w.time };
  for (const p of w.people.list) p.state = 'gone';
  assert.ok(!judge(w, 'barrage', job, 1, 0).barred, 'the inside is open');
  assert.ok(judge(w, 'barrage', turbine, 1, 0).barred, 'the core is not');
  assert.ok(throwAt(w, job.x, job.y).some((ev) => ev.type === 'throw'));
});

test('a strike over civilians requires confirmation that expires', () => {
  const w = createWorld(1, { seed: 4, loadout: ['barrage'] }), x = w.player.x + 700, { y } = w.player;
  w.people = createPeople();
  setupWard(w, { cores: [], inside: () => false });
  setExits(w, [{ x: x + 900, y }]);
  const p = addPerson(w, { x, y, state: 'wait' });
  assert.equal(throwAt(w, x, y)[0].type, 'strikeAsk');
  assert.equal(throwAt(w, x, y).length, 0, 'one click is not two');
  run(w, WARD.ask.time + 0.2);
  assert.equal(w.call.ask, null);
  p.x = x; p.y = y;
  throwAt(w, x, y);
  run(w, WARD.ask.least + 0.1);
  assert.ok(throwAt(w, x, y).some((ev) => ev.type === 'throw'));
});

test('environmental deaths count as losses without blaming the player', () => {
  const w = complex(), [a, b] = w.people.list.filter((p) => p.state === 'work'), blast = (p, owner) => explode(w, p.x, p.y, 4, 10, { friendly: true, owner });
  blast(a, DESTRUCTION.envOwner);
  assert.ok(a.dead && w.stats.peopleLost >= 1);
  assert.equal(w.stats.peopleStruck, 0);
  blast(b);
  assert.ok(b.dead && w.stats.peopleStruck >= 1 && w.ward.struck === w.stats.peopleStruck);
});

test('two pieces of the core gone, and the plant stands still', () => {
  const w = complex(), [plant, turbine, transformer] = w.structures;
  run(w, 0.5);
  turbine.hp = 0;
  run(w, 0.1);
  assert.ok(plant.hp > 0);
  transformer.hp = 0;
  run(w, 0.3);
  assert.equal(plant.hp, 0);
});
