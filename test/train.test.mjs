// Newfield Station: its trains (sim/director/train.js), those who leave with them (exodus.js, sim/residents.js) and the barricades around it (outerline.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, stepWorld, emptyInput } from '../src/sim/world.js';
import { explode } from '../src/sim/combat.js';
import { spawnEnemy } from '../src/sim/enemies.js';
import { nearestOfOurs } from '../src/sim/quarry.js';
import { judge } from '../src/sim/ward.js';
import { residentsIn, warnResidents } from '../src/sim/residents.js';
import { missionResult, stillWaiting } from '../src/sim/director.js';
import { EXODUS, OUTER_LINE, RESIDENTS, TRAIN } from '../src/config/index.js';

const station = (o = {}) => createWorld(2, { seed: 7, mods: { defendTarget: 'clinic' }, ...o });
/** So many s with nobody of the swarm there; what was emitted. */
function quiet(w, seconds, each = () => {}) {
  const seen = [];
  for (let i = 0; i < seconds * 60; i++) {
    w.enemies = w.enemies.filter((e) => e.kept);
    w.player.hp = w.player.maxHp;
    stepWorld(w, emptyInput(), 1 / 60);
    seen.push(...w.events.drain());
    each();
  }
  return seen;
}

test('train after train takes people away from every line; everybody is somewhere all the time', () => {
  const w = station(), all = w.exodus.total, seen = quiet(w, 130, () => {
    const aboard = w.trains.reduce((n, t) => n + (t.state === 'stand' || t.state === 'out' ? t.aboard : 0), 0);
    if (w.trains.every((t) => t.state !== 'out')) assert.equal(w.exodus.hall + aboard + w.exodus.tonight + w.residents.list.length, all);
  });
  assert.deepEqual(new Set(seen.filter((e) => e.type === 'trainOut').map((e) => e.line)), new Set([0, 1, 2, 3]));
  assert.ok(w.exodus.tonight > 6 * TRAIN.seats * 0.8, `${w.exodus.tonight} away`);
  assert.equal(stillWaiting(w), all - w.exodus.tonight);
  assert.ok(w.residents.list.length <= RESIDENTS.most && w.residents.dead === 0);
  assert.equal(createWorld(2, { seed: 7, mods: { defendTarget: 'generator' } }).trains.length, 0);
});

test('a train runs over the machines on its track', () => {
  const w = station(), t = w.trains[3], e = spawnEnemy(w, 'mite', t.x, t.nose + 900);
  Object.assign(e, { stun: 1e3, kept: true });
  quiet(w, TRAIN.first + 3 * TRAIN.stagger + TRAIN.run + 1);
  assert.ok(e.dead);
});

test('a train takes a few hits and no more; its wreck shuts its line and the others go on', () => {
  const w = station();
  quiet(w, 2);
  const [t] = w.trains, { aboard } = t;
  assert.ok(t.state === 'stand' && aboard > 0);
  for (let k = 0; k < 6; k++) explode(w, t.x, t.y, 125, 240, { friendly: true });
  assert.ok(t.hp > 0, 'half a dozen shells are not enough');
  for (let k = 0; k < 40 && t.hp > 0; k++) explode(w, t.x, t.y, 125, 240, { friendly: true });
  const seen = quiet(w, 100);
  assert.ok(seen.some((e) => e.type === 'trainDown' && e.line === 0 && e.open === 3));
  assert.ok(t.state === 'wreck' && w.stats.peopleLost >= aboard);
  assert.ok(!seen.some((e) => e.type === 'trainIn' && e.line === 0) && seen.some((e) => e.type === 'trainOut' && e.line === 2));
});

test('people run out of a strike they are warned of, at a human pace; whoever is still there dies of one hit', () => {
  const w = station(), [x, y] = w.map.anchors.camps[0], r = 110, before = residentsIn(w, x, y, r);
  assert.ok(before > 10);
  warnResidents(w, x, y, r, 1e9);
  const at = new Map(w.residents.list.map((p) => [p, [p.x, p.y]]));
  quiet(w, 1);
  for (const [p, [px, py]] of at) assert.ok(Math.hypot(p.x - px, p.y - py) < RESIDENTS.run * 1.3 + 40);
  quiet(w, 2.5);
  const left = residentsIn(w, x, y, r);
  assert.ok(left < before * 0.6, `${left} of ${before} still there`);
  explode(w, x, y, r, 1, { friendly: true });
  assert.equal(w.stats.peopleStruck, w.residents.dead);
  assert.ok(w.residents.list.every((p) => !p.child || p.dead || !p.kin?.dead || !p.lift), 'nobody is carried by the dead');
});

test('the swarm goes for whoever is armed first, and for people and trains only where nobody is', () => {
  const w = station(), p = w.residents.list.find((q) => !q.child && q.tag?.spot);
  w.allies = [];
  w.sentries = [];
  assert.equal(nearestOfOurs(w, p.x + 4, p.y).kind, 'resident');
  const other = station(), q = other.residents.list.find((r) => !r.child && r.tag?.spot);
  Object.assign(other.allies[0], { x: q.x + 200, y: q.y });
  assert.equal(nearestOfOurs(other, q.x + 4, q.y).kind, 'ally');
});

test('the line holds against a few and breaks for good under many; then those before the hall run inside', () => {
  const w = station(), [x, y] = w.map.anchors.station, inside = (n) => { for (let k = 0; k < n; k++) Object.assign(spawnEnemy(w, 'mite', x - 500 + (k % 10) * 12, y + 500 + Math.floor(k / 10) * 12), { stun: 1e3, kept: true }); };
  w.allies = [];
  w.sentries = [];
  inside(10);
  quiet(w, OUTER_LINE.long * 2);
  assert.equal(w.ward.broken, false);
  inside(OUTER_LINE.many.normal);
  const seen = quiet(w, OUTER_LINE.long + 12), out = w.residents.list.filter((p) => !p.dead && p.y < y - 90).length;
  assert.equal(seen.filter((e) => e.type === 'stationBroken').length, 1);
  assert.ok(out < EXODUS.forecourt * 0.2, `${out} still before the hall`);
});

test('the barricades keep machines out until they have bitten their way through', () => {
  const w = station(), [x, y] = w.map.anchors.station, wall = w.map.obstacles.find((o) => o.gnawed && o.y < y - 300 && Math.abs(o.x - x) < 700);
  const bitten = () => w.map.obstacles.filter((o) => o.gnawed && o.hp < o.maxHp).length;
  w.allies = [];
  w.sentries = [];
  const e = spawnEnemy(w, 'mite', wall.x, wall.y - 60), target = { x: wall.x, y: wall.y + 90, radius: 30, hp: 1e9, maxHp: 1e9 };
  for (let t = 0; t < 6 && bitten() === 0; t += 1 / 60) {
    Object.assign(e, { target, tk: 'site', retarget: 1, hp: e.maxHp });
    stepWorld(w, emptyInput(), 1 / 60);
  }
  assert.ok(bitten() > 0);
});

test('an abandoned car burns out, some with a small blast, and never does a whole road go up', () => {
  const w = station(), left = () => w.map.obstacles.filter((o) => o.fuel).length, all = left(), [x, y] = w.map.anchors.station;
  const o = w.map.obstacles.filter((c) => c.fuel && c.kind === 'car').sort((a, b) => a.y - b.y)[3];
  const e = spawnEnemy(w, 'beetle', o.x + 20, o.y - 20);
  Object.assign(e, { stun: 1e3, kept: true });
  assert.ok(o.y < y && Math.abs(o.x - x) < 2500);
  explode(w, o.x, o.y, 60, 200, { own: true, friendly: true });
  const { hp } = e;
  quiet(w, 8);
  const gone = all - left();
  assert.ok(gone >= 1 && gone < 25, `${gone} of ${all}`);
  assert.ok(e.dead || e.hp < hp, 'the fire burns what stands in it');
});

test('no strike on the hall, the platforms and their tracks all night, none before the hall until the line gives way, and one is asked first over people', () => {
  const w = station(), [x, y] = w.map.anchors.station, at = (dx, dy) => judge(w, 'barrage', { x: x + dx, y: y + dy }, 0, -1), track = w.trains[1].x - x;
  assert.ok(at(track, 700).barred && at(track, 700).why === 'platform');
  assert.ok(at(0, 30).barred && at(0, -200).barred && at(0, -200).why === 'station');
  assert.ok(!at(0, -1000).barred && !at(1500, 0).barred && !at(-1000, -800).barred, 'free outside');
  assert.ok(!judge(w, 'strafe', { x: x - 300, y: y - 510 }, 1, 0).barred, 'and along the barricades themselves');
  Object.assign(w.ward, { broken: true, brokenAt: { x, y: y - 500, t: w.time } });
  assert.ok(at(track, 700).barred && at(0, 30).barred);
  const fire = judge(w, 'airstrike', { x: x - 450, y: y - 330 }, 1, 0);
  assert.ok(!fire.barred && fire.people > 0, 'open, but there are people');
});

test('children are with somebody, are taken up when it comes to running, and prams stay behind', () => {
  const w = station(), kids = w.residents.list.filter((p) => p.child), prams = w.residents.list.filter((p) => p.pram).length;
  assert.ok(kids.length > 80 && kids.every((c) => c.kin && !c.kin.child) && prams > 8, `${kids.length} children, ${prams} prams`);
  Object.assign(w.ward, { broken: true, brokenAt: { x: 0, y: 0, t: 0 } });
  quiet(w, 1);
  assert.ok(w.residents.prams.length > prams * 0.4);
  for (const c of w.residents.list) if (c.child && c.kin && !c.dead) assert.ok(Math.hypot(c.x - c.kin.x, c.y - c.kin.y) < 40, 'close by');
});

test('after the night people come out of the hall, and the last trains stand there', () => {
  const w = station();
  quiet(w, 20);
  w.dawn = { t: 0, left: 1, quiet: 0 };
  const keep = spawnEnemy(w, 'mite', 60, 60);
  Object.assign(keep, { stun: 1e3, kept: true });
  quiet(w, 45, () => { w.dawn.quiet = 0; });
  const out = w.residents.list.filter((p) => p.after && !p.dead);
  assert.ok(out.length > 100 && out.some((p) => p.waves), `${out.length} came out`);
  assert.ok(w.trains.some((t) => t.state === 'stand'));
});

test('the night counts as held when enough are away and a line is open', () => {
  const w = station();
  assert.equal(missionResult(w).structureAlive, false);
  w.exodus.tonight = Math.ceil(EXODUS.held * w.exodus.total);
  assert.equal(missionResult(w).structureAlive, true);
  for (const t of w.trains) t.state = 'wreck';
  assert.equal(missionResult(w).structureAlive, false);
});

test('a mech does not get into the hall nor stay on a roof or a train, and is told so', () => {
  const w = station(), [x, y] = w.map.anchors.station, { player: p } = w;
  quiet(w, 26, () => { Object.assign(p, { x: 600, y: 900 }); });
  const t = w.trains.find((q) => q.state === 'stand');
  for (const [dx, dy, z] of [[10, 5, 260], [300, 0, 200], [90, 500, 200], [0, 830, 120], [t.x - x + 2, t.y - y, 90]]) {
    Object.assign(p, { x: x + dx, y: y + dy, z, vx: 0, vy: 0, vz: 0, air: true, perch: null });
    const seen = quiet(w, 5);
    assert.ok(seen.some((e) => e.type === 'roofBarred') && !p.air && p.z < 5, `from ${dx}, ${dy}: ${p.z}`);
  }
  Object.assign(p, { x, y: y - 200, z: 0 });
  for (let i = 0; i < 120; i++) { p.y += 5; stepWorld(w, emptyInput(), 1 / 60); }
  assert.ok(p.y < y, 'stopped before the hall');
});
