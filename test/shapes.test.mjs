// A shot meets a large machine in the shape it is drawn with, in the pose it has in that moment, and nothing beside it: rays from all round against the triangles as the screen has them (lib/drawn.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES, GAME, GIANT, VISUALS } from '../src/config/index.js';
import { bodiesOf } from '../src/models/swarm.js';
import { isShaped } from '../src/models/figure.js';
import { hitFactor, markOn, meetAt, spawnBullet } from '../src/sim/combat.js';
import { spawnEnemy } from '../src/sim/enemies.js';
import { heightAt } from '../src/sim/terrain.js';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.js';
import { drawn, firstMet, middleOf, standing, toward } from './lib/drawn.mjs';

const C = ENEMIES.colossus, M = ENEMIES.massif, SHAPED = Object.keys(ENEMIES).filter((type) => isShaped(ENEMIES[type])), DT = GAME.fixedDt;

/** The eye, the way and the unit of it over the ground of a ray from a random place around a machine to a random one in it. */
function rays({ radius, height }) {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return () => {
    const a = rnd() * 6.283, far = radius * (1.5 + rnd() * 5), from = [Math.cos(a) * far, rnd() * height * 1.4 + 10, Math.sin(a) * far];
    const way = [(rnd() - 0.5) * 2.6 * radius, rnd() * height * 1.05, (rnd() - 0.5) * 2.6 * radius].map((v, k) => v - from[k]), flat = Math.hypot(way[0], way[2]);
    return [from, way.map((v) => v / flat)];
  };
}
/** meetAt for a ray from `from` along `way` (its way over the ground is 1 long): {at, part}. */
const shoot = (e, from, way) => meetAt(e, -from[0], -from[2], way[0], way[2], from[1], way[1]);

/** The poses a machine takes: standing, walking, and with its head up, its forelegs up or both. */
const posesOf = ({ speed, slam, quake, beam }) => [[{}], [{ vx: speed * 0.8, vy: speed * 0.6, facing: 0.6435 }, 2.3], [{ stun: 1 }], [{ rapt: 1 }],
  ...(beam ? [[{ state: 'beam', st: 1, stT: 2, fires: true }]] : []), ...(slam ? [[{ state: 'slam' }, slam.windup * 0.5], [{ state: 'slam' }, slam.windup - 0.05]] : []), ...(quake ? [[{ state: 'quake' }, quake.windup * 0.5]] : [])];

test('a shot meets a large machine where it is drawn and passes where nothing is, from all round, whatever it is doing', () => {
  assert.ok(SHAPED.length >= 12);
  for (const type of SHAPED) {
    const def = ENEMIES[type];
    for (let id = 0; id < bodiesOf(type); id++) for (const [more, held] of posesOf(def)) {
      const e = standing(type, { id, facing: 1.2, ...more }, held), triangles = drawn(e), next = rays(def), what = `${type} ${id} ${JSON.stringify(more)}`;
      let met = 0;
      for (let i = 0; i < 40; i++) {
        const [from, way] = next(), real = firstMet(triangles, from, way), { at, part } = shoot(e, from, way);
        if (!real) { assert.equal(at, Infinity, `${what}: nothing is drawn there`); continue; }
        met++;
        assert.ok(Math.abs(at - real.at) < 0.5, `${what}: ${at} for ${real.at}`);
        if (def.weak?.lit) assert.equal(part === 'weak', real.q.light > 0, `${what}: what glows is weak`);
        else if (!def.weak) assert.equal(part, 'shell');
      }
      assert.ok(met > 5, what);
    }
  }
});

test('whatever of its lights one sees of a colossus, a round at it counts, from the ground, a wall and a bridge, near and far, all round and in whatever pose it is', () => {
  for (const [more, held] of posesOf(C)) {
    const e = standing('colossus', more, held), triangles = drawn(e), lit = triangles.filter(({ light }) => light);
    let seen = 0;
    for (const high of [45, 150, 300]) for (const far of [180, 300, 700, 1500]) for (let a = 0.1; a < 6.3; a += 0.7) {
      const eye = [Math.cos(a) * far, high, Math.sin(a) * far];
      for (let i = 0; i < lit.length; i += 31) {
        const to = toward(eye, middleOf(lit[i])), flat = Math.hypot(to[0], to[2]), way = to.map((v) => v / flat);
        if (!firstMet(triangles, eye, way)?.q.light) continue;
        seen++;
        assert.ok(hitFactor(e, 3, shoot(e, eye, way).part).crit, `${JSON.stringify(more)}, from ${eye}`);
      }
    }
    assert.ok(seen > 100, `${seen}`);
  }
});

test('shots pass between the legs of a colossus and under the head it raises, and its closed mouth is no weak spot', () => {
  const e = standing('colossus'), from = (side, up) => shoot(e, [700, up, side], [-1, 0, 0]);
  assert.equal(from(0, 25).at, Infinity, 'between its legs');
  const mouth = (state) => { // how many of a net of level shots at its muzzle, between the eyes, find something weak
    const one = standing('colossus', state);
    let n = 0;
    for (let up = 90; up < 230; up += 4) for (const side of [-8, -4, 0, 4, 8]) if (shoot(one, [900, up, side], [-1, 0, 0]).part === 'weak') n++;
    return n;
  };
  const open = mouth({ state: 'beam', st: 1, stT: 2 }), shut = mouth({});
  assert.ok(open > 20 && shut < open / 5, `${open} open, ${shut} shut`);
});

/** Every level shot of a net from in front of a massif and from both its sides that meets it: {part, spot: where, in model units}. */
function* net(e) {
  const unit = e.stance.sx, step = M.radius * 0.1;
  for (const a of [0, 0.7, -0.7, 1.5, -1.5]) for (let side = -M.radius * 1.3; side < M.radius * 1.3; side += step) for (let up = M.height * 0.3; up < M.height; up += step) {
    const c = Math.cos(a), n = Math.sin(a), from = [c * 3000 - n * side, up, n * 3000 + c * side], { at, part } = shoot(e, from, [-c, 0, -n]);
    if (at < Infinity) yield { part, spot: [(from[0] - c * at) / unit, (up - e.stance.over) / e.stance.sy, (from[2] - n * at) / unit] };
  }
}

/** What a massif holds: its mouth shut, or open for a beam. */
const SHUT = {}, FIRES = { state: 'beam', st: 1, stT: 2, fires: true };

test('a massif is weak in its glowing belt alone, as wide as its mouth is open, however many slabs it has lost; where one fell its shell is torn, and only there', () => {
  const { band, shut } = M.weak, { palette } = VISUALS.enemies.massif, { top, wounds: { at: wounds, r } } = VISUALS.giants.massif;
  const lamp = drawn(standing('massif')).filter((q) => q.light && (middleOf(q)[1] < band[0] * M.height || middleOf(q)[1] > band[1] * M.height));
  assert.ok(lamp.length > 0 && lamp.every(({ light }) => light < 0.6), `${Math.max(...lamp.map(({ light }) => light))}: outside it there are only its faint work lights (${palette.lamp})`);
  assert.deepEqual([wounds.length, VISUALS.enemies.massif.scorched.length, GIANT.slabs.pack.n.length], Array(3).fill(GIANT.slabs.at.length));
  for (const [holds, belt, soft] of [[SHUT, shut, 0.02], [FIRES, band, 0.03]]) for (let slabs = 0; slabs <= wounds.length; slabs++) {
    const [lo, hi] = belt.map((share) => share * top), seen = wounds.map(() => 0);
    let whole = 0; // what is not of its hull hangs before a wound or runs through it
    for (const { part, spot } of net(standing('massif', { ...holds, slabs }))) {
      const inBelt = spot[1] >= lo - soft && spot[1] <= hi + soft, wound = wounds.findIndex((w, i) => i < slabs && Math.hypot(...w.map((v, k) => v - spot[k])) < r - 0.01);
      if (part === 'weak') assert.ok(inBelt);
      if (part === 'torn') assert.ok(!inBelt || Math.min(Math.abs(spot[1] - lo), Math.abs(spot[1] - hi)) < 2 * soft);
      if (part === 'torn') seen[wounds.findIndex((w, i) => i < slabs && Math.hypot(...w.map((v, k) => v - spot[k])) < r + 0.01)]++;
      if (part === 'shell' && wound >= 0 && !inBelt) whole++;
    }
    assert.ok(seen.every((n, i) => (i < slabs ? n > 25 : n === 0)), `${slabs} gone: ${seen}`);
    assert.ok(whole <= seen.reduce((a, b) => a + b, 0) / 4, `${slabs} gone: ${whole} of ${seen} not torn`);
  }
});

test('a massif holds its mouth partly shut: from in front there is about a third as much to be hit in it as while it fires, from the side less too, and never nothing', () => {
  const weakOf = (holds, a) => { // of a net of shots from someone on the ground before it, or at its side
    const e = standing('massif', holds), c = Math.cos(a), n = Math.sin(a), far = M.radius * 4;
    let weak = 0;
    for (let side = -M.radius * 1.3; side < M.radius * 1.3; side += 15) for (let up = M.height * 0.3; up < M.height * 0.8; up += 15) {
      const way = [-c * far - n * side, up - 30, -n * far + c * side], flat = Math.hypot(way[0], way[2]);
      if (shoot(e, [c * far, 30, n * far], way.map((v) => v / flat)).part === 'weak') weak++;
    }
    return weak;
  };
  const front = weakOf(SHUT, 0) / weakOf(FIRES, 0), side = weakOf(SHUT, 1.57) / weakOf(FIRES, 1.57);
  assert.ok(front > 0.2 && front < 0.35, `${front} of it from in front`);
  assert.ok(side > 0.4 && side < 0.85, `${side} of it from the side`);
});

test('a weak spot counts where its shell is painted to glow', () => {
  for (const type of SHAPED.filter((t) => ENEMIES[t].weak && !ENEMIES[t].weak.lit && t !== 'massif')) {
    const e = standing(type), triangles = drawn(e), next = rays(ENEMIES[type]);
    let weak = 0, same = 0, n = 0;
    for (let i = 0; i < 400; i++) {
      const [from, way] = next(), real = firstMet(triangles, from, way);
      if (!real || real.q.light) continue;
      const { part } = shoot(e, from, way);
      n++;
      if (part === 'weak') weak++;
      if ((part === 'weak') === real.q.weight >= 0.5) same++;
    }
    assert.ok(weak > 5 && same > n * 0.95, `${type}: ${weak} weak, ${same} of ${n} as painted`);
  }
});

test('those who aim for themselves aim at something that is there, on its body and on its weak spot, from all sides and whatever it is doing', () => {
  for (const type of SHAPED) for (const [more, held] of posesOf(ENEMIES[type])) {
    const { radius, weak } = ENEMIES[type], e = standing(type, { facing: 0.4, ...more }, held);
    for (const spot of ['body', ...(weak?.side === 'any' ? ['weak'] : [])]) {
      let hits = 0, right = 0;
      for (let i = 0; i < 16; i++) for (const high of [30, 200]) {
        const dx = -Math.cos(i * 0.393), dy = -Math.sin(i * 0.393), far = radius * 5, { x, y, up } = markOn(e, spot, -dx * far, -dy * far), { at, part } = shoot(e, [x - dx * far, high, y - dy * far], [dx, (up - high) / far, dy]);
        if (at > far + radius) continue;
        hits++;
        if (part === 'weak') right++;
      }
      assert.ok(hits >= 32 * 0.75, `${type} ${JSON.stringify(more)}, ${spot}: ${hits} of 32 meet it`);
      if (spot === 'weak') assert.ok(right >= hits * 0.5, `${type} ${JSON.stringify(more)}: ${right} of ${hits} in the weak spot`);
    }
  }
});

test('a round in flight ends on the drawn shape as well', () => {
  const world = createWorld(1, { seed: 11, loadout: [], giant: false }), { player: p } = world;
  world.enemies.length = world.allies.length = world.sentries.length = 0;
  const e = Object.assign(spawnEnemy(world, 'colossus', p.x, p.y - 900), { hp: 1e6, maxHp: 1e6, stun: 60 }), foot = heightAt(world.map, e.x, e.y);
  for (let t = 0; t < 3; t += DT) stepWorld(world, emptyInput(), DT);
  world.events.drain();
  for (const spot of ['weak', 'body']) for (const [dx, dy] of [[1, 0], [-1, 0], [0.6, 0.8]]) {
    const { x, y, up } = markOn(e, spot), from = [x - dx * 500, up, y - dy * 500], real = firstMet(drawn(e), from, [dx, 0, dy]);
    spawnBullet(world, { x: e.x + from[0], y: e.y + from[2], z: foot + up, vx: dx * 3000, vy: dy * 3000, damage: 1, ap: 9, life: 2, owner: 'ally' });
    let hit;
    for (let t = 0; t < 0.5 && !hit; t += DT) {
      stepWorld(world, emptyInput(), DT);
      hit = world.events.drain().find((ev) => ev.type === 'hit' && ev.enemy === 'colossus');
    }
    const at = hit && Math.hypot(hit.x - e.x - from[0], hit.y - e.y - from[2]);
    assert.ok(Math.abs(at - real?.at) < 1, `${spot}: ${at} for ${real?.at}`);
  }
});

test('a plate and a soft side of a simple body count where a round meets it, from steep above too', () => {
  const at = (type, side, far, high, ap) => { // from `high` over its foot at the middle of it
    const def = ENEMIES[type], e = { type, facing: 0, slabs: 0, bare: 0 };
    return hitFactor(e, ap, meetAt(e, -side * far, 0, -side, 0, high, (def.height * 0.5 - high) / far).part);
  };
  for (const type of ['beetle', 'charger']) for (const [far, high] of [[300, 40], [100, 45], [60, 45], [60, 200], [25, 300]]) {
    assert.ok(at(type, 1, far, high, 2).bounce, `${type}, its shell from the front, ${far} off and ${high} up`);
    assert.ok(at(type, -1, far, high, 2).crit, `${type}, its soft back, ${far} off and ${high} up`);
  }
});
