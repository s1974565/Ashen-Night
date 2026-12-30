// The power complex on night 2 and what both places of that night share: strikes that are refused or asked back for (sim/ward.ts), the people one can lose (sim/people.ts), the wall and the works (sim/director/works.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DESTRUCTION, ENEMIES, GAME, PEOPLE, WARD, WORKS } from '../src/config/index.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { explode } from '../src/sim/combat.ts';
import { addPerson, createPeople, scatter, setExits } from '../src/sim/people.ts';
import { updateWorks } from '../src/sim/director/works.ts';
import { judge, setupWard, spare } from '../src/sim/ward.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const DT = GAME.fixedDt;
const complex = (difficulty = 'normal', seed = 5) => createWorld(2, { seed, difficulty, mods: { defendTarget: 'generator' }, loadout: ['strafe', 'barrage', 'napalm', 'sentry'] });
/** Steps for `t` s, or until stop(); returns the events that came. */
function run(w, t, { input = emptyInput, stop = () => false, each = () => {} } = {}) {
  const seen = [];
  for (let k = 0; k < t / DT && !stop(); k++) {
    each();
    stepWorld(w, input(), DT);
    seen.push(...w.events.drain());
  }
  return seen;
}
/** Throws strike `id` at (x, y) from 500 beside it, with `more` input. */
function throwAt(w, id, x, y, more = {}) {
  Object.assign(w.player, { x: x - 500, y, vx: 0, vy: 0, hp: w.player.maxHp });
  w.call.ready = id;
  stepWorld(w, Object.assign(emptyInput(), { ax: x, ay: y, tx: x, ty: y, throwPressed: true, ...more }), DT);
  return w.events.drain().filter((ev) => ev.type.startsWith('strike') || ev.type === 'throw');
}
const quiet = (w) => { w.enemies.length = 0; };

test('a wall all around, crews at work behind it, and nothing of it in anybody\'s way', () => {
  const w = complex(), { works, people, structures } = w, { ring } = w.map.anchors.works;
  assert.equal(works.pieces.length, WORKS.ring.pieces);
  for (const { o } of works.pieces) assert.ok(Math.abs(Math.hypot(o.x - ring.x, o.y - ring.y) - ring.r) < 3 && o.gnawed && o.seals);
  assert.deepEqual(structures.map((s) => s.kind), WORKS.core.map(([kind]) => kind));
  assert.equal(people.list.filter((p) => p.state !== 'aboard').length, WORKS.crews.reduce((n, c) => n + c.work, 0));
  assert.ok(w.ward.inside(w.player.x, w.player.y), 'the player begins behind it');
  for (const [x, y] of w.heads) assert.ok(!w.ward.inside(x, y), 'the swarm climbs out beyond it');
});

test('those who press from behind wear the wall too, the more of them the harder, and nobody mends it', () => {
  const lost = (n) => {
    const w = complex(), { ring } = w.map.anchors.works, { o } = w.works.pieces[0], crowd = [];
    quiet(w);
    for (let k = 0; k < n; k++) crowd.push(spawnEnemy(w, 'mite', ring.x + (k % 8 - 4) * 12, ring.y - ring.r - 100)); // out of reach of the wall itself
    for (const e of crowd) Object.assign(e, { z: 0, emerge: 0 });
    updateWorks(w, DT);
    const harm = o.maxHp - o.hp;
    quiet(w);
    run(w, 12, { each: () => quiet(w) });
    assert.equal(o.maxHp - o.hp, harm, 'nobody mends it');
    return harm;
  };
  const few = lost(10), many = lost(40);
  assert.ok(few > 0 && many > 6 * few, `${few} ${many}`);
});

test('the works go on while the wall stands: plates come up, and a turret that is finished fires', () => {
  const w = complex(), guns = w.sentries.length, stowed = w.map.stowed.length, share = w.works.share;
  const seen = run(w, 40, { each: () => { quiet(w); if (!w.works.crews[0].at && w.works.crews[0].done < 0.9) w.works.crews[0].done = 0.9; } });
  assert.ok(w.works.share > share && w.map.stowed.length < stowed);
  assert.ok(seen.some((ev) => ev.type === 'worksGun') && w.sentries.length === guns + 1);
  assert.ok(w.works.dozers.every((d) => Number.isFinite(d.x + d.y)));
});

test('no strike on the works while the wall stands, nor on the core at any time; it costs nothing', () => {
  const w = complex();
  run(w, 1, { each: () => quiet(w) });
  const { jobs: [job] } = w.works.crews.at(-1), [, turbine] = w.structures;
  for (const [at, why] of [[job, 'works'], [turbine, 'plant']]) {
    const seen = throwAt(w, 'barrage', at.x, at.y);
    assert.deepEqual(seen.map((ev) => ev.type), ['strikeDenied']);
    assert.equal(seen[0].why, why);
    assert.ok(w.call.ready === 'barrage' && !w.call.cooldowns.barrage && !w.beacons.length, 'it stays armed');
  }
  w.ward.broken = true;
  w.ward.brokenAt = { x: job.x, y: job.y, t: w.time };
  for (const p of w.people.list) p.state = 'gone';
  assert.ok(!judge(w, 'barrage', job, 1, 0).barred, 'the inside is open');
  assert.ok(judge(w, 'barrage', turbine, 1, 0).barred, 'the core is not');
  assert.ok(throwAt(w, 'barrage', job.x, job.y).some((ev) => ev.type === 'throw'));
});

test('a strike may graze a core with a tenth of its ground; what lands on our side may come down anywhere; and a round for a core comes down beside it', () => {
  const w = complex(), [{ x, y, r }] = w.ward.cores, { spread, splash } = w.arsenal.barrage;
  let near = Infinity;
  for (let d = 0; d < 900; d += 5) if (!judge(w, 'barrage', { x, y: y + d }, 0, 1).barred) { near = d; break; }
  assert.ok(near > r && near < r + spread + splash, `open from ${near}`);
  assert.ok(judge(w, 'barrage', { x, y: y + near }, 0, 1).share > 0, 'generous: it still touches');
  assert.ok(!judge(w, 'sentry', { x, y }, 1, 0).barred);
  const [sx, sy] = spare(w, x + 10, y);
  assert.ok(Math.abs(Math.hypot(sx - x, sy - y) - r - WARD.edge) < 1e-6);
  assert.deepEqual(spare(w, x + r + 5, y), [x + r + 5, y]);
});

test('over people outside a core the caller is asked back: a second throw calls it, sirens send them off; the question lapses', () => {
  const w = createWorld(1, { seed: 4, loadout: ['barrage'] }), x = w.player.x + 700, { y } = w.player;
  w.people = createPeople();
  setupWard(w, { cores: [], inside: () => false });
  setExits(w, [{ x: x + 900, y }]);
  const p = addPerson(w, { x, y, state: 'wait' });
  assert.equal(throwAt(w, 'barrage', x, y)[0].type, 'strikeAsk');
  assert.equal(throwAt(w, 'barrage', x, y).length, 0, 'one click is not two');
  run(w, WARD.ask.time + 0.2, { each: () => quiet(w) });
  assert.equal(w.call.ask, null);
  p.x = x; p.y = y;
  throwAt(w, 'barrage', x, y);
  run(w, WARD.ask.least + 0.1, { each: () => quiet(w) });
  assert.deepEqual(throwAt(w, 'barrage', x, y).map((ev) => ev.type).sort(), ['strikeSirens', 'throw']);
  run(w, 3, { each: () => quiet(w) });
  assert.equal(p.state, 'run');
});

test('people run at the pace of people, and one touch of the weakest machine is the end of whoever it reaches', () => {
  assert.ok(PEOPLE.run[1] < ENEMIES.mite.speed * 0.45);
  const w = complex(), { ring } = w.map.anchors.works, { x } = ring, y = ring.y - 980; // between the wall and the works: open ground
  Object.assign(w.player, { x, y: y - 100 });
  w.works = null;
  w.people = createPeople();
  setupWard(w, { cores: [], inside: () => false }).broken = true; // otherwise they turn back once it is calm
  setExits(w, [{ x: x + 700, y }]);
  const caught = addPerson(w, { x: x + 100, y, state: 'wait' }), away = addPerson(w, { x: x + 400, y, state: 'wait' });
  scatter(w, { x, y });
  let fastest = 0;
  const seen = run(w, 26, { each: () => {
    w.enemies = w.enemies.filter((e) => e.own);
    fastest = Math.max(fastest, away.v);
    if (w.time > 3 && !w.enemies.length && !caught.dead) spawnEnemy(w, 'mite', caught.x, caught.y).own = true;
    if (caught.dead) quiet(w);
  } });
  assert.ok(caught.dead && caught.state === 'down');
  assert.ok(fastest > 0 && fastest <= PEOPLE.run[1]);
  assert.equal(away.state, 'gone');
  assert.equal(w.people.lost, 1);
  assert.equal(seen.filter((ev) => ev.type === 'personDown').length, 1);
});

test('whoever a car or a tank takes along as it goes up is lost, but not to a strike of the player\'s', () => {
  const w = complex(), [a, b] = w.people.list.filter((p) => p.state === 'work'), blast = (p, owner) => explode(w, p.x, p.y, 4, 10, { friendly: true, owner });
  blast(a, DESTRUCTION.envOwner);
  assert.ok(a.dead && w.stats.peopleLost >= 1);
  assert.equal(w.stats.peopleStruck, 0);
  blast(b);
  assert.ok(b.dead && w.stats.peopleStruck >= 1 && w.ward.struck === w.stats.peopleStruck);
});

test('nobody gets behind the wall before it breaks; then the crews drop everything and run', () => {
  const w = complex('hard', 7), seen = [];
  let before = 0;
  seen.push(...run(w, 140, { stop: () => w.ward.broken, each: () => {
    Object.assign(w.player, { x: 2200, y: 1700, vx: 0, vy: 0, hp: w.player.maxHp });
    if (!w.works.holes) before += w.enemies.some((e) => !e.dead && !(e.emerge > 0) && e.type === 'mite' && w.ward.inside(e.x, e.y));
  } }));
  assert.equal(before, 0, 'squeezed through or out of the ground');
  assert.ok(w.ward.broken && w.works.holes > 0);
  const types = seen.map((ev) => ev.type);
  assert.ok(types.indexOf('outerHole') < types.indexOf('outerBroken'));
  run(w, 0.4);
  const { list } = w.people;
  assert.ok(w.works.stopped && !list.some((p) => ['work', 'haul', 'back', 'aboard'].includes(p.state)), 'everybody has seen it');
  assert.ok(w.works.cranes.length, 'and those at the cranes come down');
  run(w, 2.4);
  const up = list.filter((p) => !p.dead && p.state !== 'gone'), from = up.map((p) => [p.x, p.y]);
  run(w, 1);
  const on = up.filter((p, i) => p.dead || p.state === 'gone' || p.trip || p.cover || Math.hypot(p.x - from[i][0], p.y - from[i][1]) > 20).length;
  assert.ok(on >= up.length * 0.8, `${on} of ${up.length} are on their way`);
});

test('two pieces of the core gone, and the plant stands still', () => {
  const w = complex(), [plant, turbine, transformer] = w.structures;
  run(w, 0.5, { each: () => quiet(w) });
  turbine.hp = 0;
  assert.equal(run(w, 0.1).find((ev) => ev.type === 'coreLost').left, 1);
  assert.ok(plant.hp > 0);
  transformer.hp = 0;
  const seen = run(w, 0.3);
  assert.equal(plant.hp, 0);
  assert.equal(seen.filter((ev) => ev.type === 'coreLost').length, 1);
  assert.ok(seen.some((ev) => ev.type === 'structureDown' && ev.kind === 'generator'));
});

test('everything low enough can be climbed, any roof holds whoever gets above it, but nobody stands on what the night is about or on a stand under a gun', () => {
  const w = complex(), p = w.player, { obstacles } = w.map, calm = () => { quiet(w); p.hp = p.maxHp; };
  const from = (o, z) => Object.assign(p, { x: o.x, y: o.y, z, vz: 0, vx: 0, vy: 0, air: true, perch: null });
  run(w, 0.5, { each: calm });
  for (const kind of ['truck', 'factory', 'tank']) {
    const o = obstacles.find((q) => q.kind === kind);
    from(o, o.height + 40);
    run(w, 1.2, { each: calm });
    assert.ok(p.perch === o && Math.abs(p.z - o.height) < 1, `${kind} bears it`);
  }
  const vital = obstacles.filter((o) => o.vital);
  assert.equal(vital.length, WORKS.core.length + WORKS.crewed.length + WORKS.crews.flatMap((c) => c.jobs).filter(([kind]) => kind === 'pit').length);
  for (const o of vital) {
    from(o, o.height + 90);
    let step = 0, [x, y] = [p.x, p.y];
    const seen = run(w, 2.5, { each: () => { calm(); step = Math.max(step, Math.hypot(p.x - x, p.y - y)); [x, y] = [p.x, p.y]; } });
    assert.equal(seen.filter((ev) => ev.type === 'roofBarred').length, 1);
    assert.ok(!p.air && p.z < 10 && step < 6, 'it slides off, and is not thrown');
  }
});
