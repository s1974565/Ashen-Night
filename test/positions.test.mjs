// The old positions of the canyon (sim/director/positions.js, sim/lure.js): asleep until the player has held their switch, then guns and machines with what hull and rounds they have left, which draw a part of the swarm.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALLY_AI, POSITIONS as P, SIDES, SIDE_RULES, STRIKES } from '../src/config/index.js';
import { startSide } from '../src/sim/director/sides.js';
import { spawnAlly } from '../src/sim/allies.js';
import { spawnEnemy } from '../src/sim/enemies.js';
import { lureOf } from '../src/sim/lure.js';
import { refill } from '../src/sim/sentries.js';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.js';
import { dt, watch } from './lib/battle.mjs';

const KINDS = Object.keys(P.places), night = (seed = 5) => createWorld(3, { seed });

/** Nobody of the swarm is about while the player stands in the circle of `kind` until it is awake; returns [position, events]. */
function wake(w, kind) {
  watch(w, dt); // the jobs open with the first step
  const s = w.sides.find((q) => q.kind === kind), pos = w.positions.find((q) => q.kind === kind), said = [], p = w.player;
  Object.assign(p, { x: s.x, y: s.y + 40 });
  watch(w, 40, (ev, { enemies }) => { for (const e of enemies) if (!e.objective) e.dead = true; said.push({ ...ev }); return pos.state === 'awake'; });
  return [pos, said];
}

test('they are in the canyon and nowhere else, with all their guns and machines, on free ground', () => {
  for (const id of [2, 4, 7]) assert.equal(createWorld(id, { seed: 5 }).positions, null);
  for (const seed of [1, 5, 9]) {
    const { positions, map } = night(seed);
    assert.deepEqual(positions.map((q) => q.kind), KINDS);
    for (const q of positions) {
      const { guns, crew, r } = P.places[q.kind], near = map.obstacles.filter((o) => o.piled && Math.hypot(o.x - q.x, o.y - q.y) < r && !map.emplacements.some((g) => Math.hypot(o.x - g.x, o.y - g.y) < 90));
      assert.ok(q.guns.length === guns.length && q.crew.length === crew.length, `${seed} ${q.kind}: ${q.guns.length} guns, ${q.crew.length} machines`);
      assert.ok(near.length >= 2 && near.every((o) => o.damage >= P.barricade.damage[0] - 0.1), `${seed} ${q.kind}: ${near.length} pieces of barricades, all of them broken`);
    }
  }
});

test('every way to a switch stays open for a mech', () => {
  for (const seed of [2, 7]) {
    const w = night(seed), p = w.player, start = [p.x, p.y], inp = emptyInput();
    for (const { box, kind } of w.positions) {
      [p.x, p.y] = start;
      const way = w.nav.toward(box);
      let t = 0;
      for (; t < 45 && Math.hypot(box.x - p.x, box.y - p.y) > SIDES[kind].r; t += dt) {
        w.enemies.length = w.enemyShots.length = w.hazards.length = 0;
        way.ready(p.x, p.y);
        [inp.mx, inp.my] = way.dir(p.x, p.y);
        stepWorld(w, inp, dt);
        w.events.drain();
      }
      assert.ok(t < 45, `${seed} ${kind}: got to ${p.x | 0}, ${p.y | 0}`);
    }
  }
});

test('asleep they are no part of the fight; their switches are on the map from the start, without a clock', () => {
  const w = night();
  watch(w, 1);
  assert.deepEqual(w.sides.map((s) => s.kind), KINDS);
  assert.ok(w.sides.every((s) => s.state === 'active' && s.total === 0 && s.name === SIDES[s.kind].name));
  assert.equal(new Set(w.sides.map((s) => s.name)).size, KINDS.length);
  const { x, y } = w.positions[0];
  assert.ok(!w.sentries.some((s) => Math.hypot(s.x - x, s.y - y) < 330) && w.positions.every((q) => !q.holds && !q.members.length));
  watch(w, 5);
  assert.ok(w.enemies.every((e) => !e.lure));
});

test('one who walks into a machine at rest is held up by it', () => {
  const w = night(), [c] = w.positions[1].crew, p = w.player;
  Object.assign(p, { x: c.x + 5, y: c.y });
  watch(w, dt);
  assert.ok(Math.hypot(p.x - c.x, p.y - c.y) > p.radius);
});

test('once the switch has been held they wake one after another, worn, and hold their place', () => {
  const w = night(), [pos, said] = wake(w, 'quarryWest'), woke = said.filter((e) => e.type === 'positionWakes'), on = said.filter((e) => e.type === 'positionOn');
  assert.ok(on.length === 1 && on[0].first && on[0].kind === 'quarryWest');
  assert.equal(woke.length, 13);
  assert.ok(pos.holds && pos.guns.every((g) => g.gun) && pos.crew.every((c) => c.awake));
  for (const { t, kind } of pos.members) {
    assert.ok(t.hp / t.maxHp < P.hull[1] + 0.01, `${t.hp / t.maxHp}`);
    if (kind === 'sentry') assert.ok(t.ammo / t.maxAmmo < P.rounds[1] + 0.01 && t.place === pos.name);
    else assert.ok(t.mode === 'hold' && t.crew);
  }
  assert.ok(new Set(pos.guns.map((g) => g.hull)).size === pos.guns.length, 'none like the other');
  const [, later] = wake(w, 'outpost');
  assert.ok(!later.find((e) => e.type === 'positionOn').first);
});

test('a gun without rounds goes dark and stays; a supply station fills it and it wakes again', () => {
  const w = night(), [pos] = wake(w, 'outpost'), s = pos.members[0].t, told = [];
  s.ammo = 0;
  watch(w, 0.2, (ev) => { told.push(ev.type); });
  assert.ok(s.empty && !s.dead && !s.target && !s.firing && w.sentries.includes(s) && told.includes('gunEmpty'));
  refill(s, P.again / 2);
  watch(w, 0.2);
  assert.ok(s.empty, 'not for a handful of rounds');
  const def = w.arsenal.resupply ?? STRIKES.resupply;
  w.pickups.push({ kind: 'resupply', x: s.x + 30, y: s.y, life: 30, maxLife: 30, def });
  const hull = s.hp;
  watch(w, 8, (ev) => { told.push(ev.type); });
  assert.ok(!s.empty && told.includes('gunRefilled') && s.ammo > s.maxAmmo * 0.4, `${s.ammo} of ${s.maxAmmo}`);
  assert.ok(s.hp > hull || s.hp === s.maxHp, 'and it is mended');
});

test('it is lost with the last of them, and holds nobody up who could not fight anyway', () => {
  const w = night(), [pos] = wake(w, 'outpost');
  for (const { t } of pos.members) t.ammo = 0;
  watch(w, 0.2);
  assert.ok(!pos.holds && pos.state === 'awake', 'all of them empty: nobody is drawn there');
  for (const { t } of pos.members) t.hp = 0;
  let lost = 0;
  watch(w, 0.2, (ev) => { lost += ev.type === 'positionLost'; });
  assert.ok(pos.state === 'lost' && lost === 1);
});

test('awake, one draws about a third of who turns up near it, never those with somebody in mind', () => {
  const w = night(), [pos] = wake(w, 'outpost'), n = 1500;
  w.enemies.length = 0;
  for (let i = 0; i < n; i++) spawnEnemy(w, 'mite', pos.x + 500 + (i % 40), pos.y - 700);
  const drawn = w.enemies.filter((e) => e.lure === pos).length / w.enemies.length;
  assert.ok(Math.abs(drawn - P.lure.share) < 0.05, `${drawn}`);
  assert.ok(!spawnEnemy(w, 'mite', pos.x, pos.y - 700, { grudge: 20 }).lure, 'what an attacked nest pours out goes for the player');
  assert.equal(lureOf(w, pos.x, pos.y + P.lure.reach + 10), null);
});

test('who is drawn goes there, and forgets it once the position has fallen', () => {
  const w = night(), [pos] = wake(w, 'outpost'), p = w.player;
  w.enemies.length = 0;
  Object.assign(p, { x: pos.x - 1000, y: pos.y + 900 });
  const e = spawnEnemy(w, 'beetle', pos.x, pos.y - 450), far = Math.hypot(e.x - pos.x, e.y - pos.y), alone = (_, { enemies }) => { for (const o of enemies) if (o !== e && !o.objective) o.dead = true; };
  Object.assign(e, { lure: pos, hp: 1e9 });
  w.allies.length = 0; // none of those that came down with the player
  w.sentries = w.sentries.filter((s) => pos.members.some(({ t }) => t === s));
  const last = pos.guns.filter((g) => g.kind === 'light').sort((a, b) => b.y - a.y)[0];
  for (const g of pos.guns) if (g !== last) g.gun.ammo = 0; // only the farthest still fires: the others would throw it back
  watch(w, 4, alone);
  assert.ok(e.target && (e.tk === 'wall' || pos.members.some(({ t }) => t === e.target)), 'for one of the guns, or at the barricade before them');
  assert.ok(Math.hypot(e.x - pos.x, e.y - pos.y) < far - 30, 'and it is on its way');
  for (const { t } of pos.members) t.hp = 0;
  watch(w, 1, alone);
  assert.ok(!e.dead && (!e.lure || e.tk === 'wall')); // at a wall it looks round once it is through
});

test('before anything is awake nobody is drawn, and nothing is drawn from the random numbers of the night', () => {
  const w = night(), next = w.rng.next;
  let calls = 0;
  w.rng.next = () => { calls++; return next(); };
  assert.equal(lureOf(w, 2500, 2150), null);
  assert.equal(calls, 0);
});

test('the stopped machines of other nights: fourteen join, also on a field that is full, but not without end', () => {
  const { force } = SIDES.survivors.reward, all = Object.values(force).reduce((a, n) => a + n, 0);
  assert.ok(all === 14 && ALLY_AI.spare === all);
  const w = createWorld(2, { seed: 5 }), p = w.player;
  while (spawnAlly(w, 'trooper', p.x, p.y, { mode: 'follow' }));
  const done = () => {
    const s = startSide(w, 'survivors'), had = w.allies.length;
    let said = null;
    Object.assign(p, { x: s.x, y: s.y });
    watch(w, SIDE_RULES.hold + 1, (ev) => { Object.assign(p, { x: s.x, y: s.y }); if (ev.type === 'sideDone') said = ev.reward; return !!said; });
    return [w.allies.length - had, said];
  };
  const [first] = done(), [second] = done();
  assert.ok(first >= all - 2 && second <= w.allies.length - ALLY_AI.maxAlive, `${first}, then ${second}`);
});
