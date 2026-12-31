// A shot meets a large machine in the shape it is drawn with, in the pose it has in that moment, and nothing beside it: rays from all round against the triangles as the screen has them (lib/drawn.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES, GAME } from '../src/config/index.ts';
import { plantTree } from '../src/core/mesh.ts';
import { bodiesOf } from '../src/models/swarm.ts';
import { SHELL, WEAK, isShaped } from '../src/models/figure.ts';
import { MODE } from '../src/models/kit.ts';
import { nearestWeak } from '../src/models/exposure.ts';
import { weakDistance } from '../src/sim/combat/shapes.ts';
import { meetAt } from '../src/sim/combat.ts';
import { drawn, firstMet, standing } from './lib/drawn.mjs';

const SHAPED = Object.keys(ENEMIES).filter((type) => isShaped(ENEMIES[type])), DT = GAME.fixedDt;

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

/** What a massif holds: its mouth shut, or open for a beam. */
const FIRES = { state: 'beam', st: 1, stT: 2, fires: true };

test('a blast reaches only the visible portion of a weak face, even when its nearest point is covered', () => {
  // The shell at x=5 ends at y=1. Its shadow on the weak face at x=10 ends at y=2.
  const tree = plantTree(Float32Array.of(
    10, -5, -5, 10, -5, 5, 10, 6, 0,
    5, 1, -10, 5, 1, 10, 5, -10, 0
  ), Uint8Array.of(WEAK, SHELL));
  const figure = { parts: [{ tree, mode: MODE.body, pivot: [0, 0, 0], weak: [WEAK] }], samples: [] };
  const distance = (radius, up = 0, visible) => nearestWeak(figure, {}, new Map(), 0, [0, up, 0], 1, 1, radius, -Infinity, Infinity, visible);
  assert.equal(distance(10.1), Infinity);
  assert.ok(Math.abs(distance(11) - Math.hypot(10, 2)) < 1e-4);
  assert.ok(Math.abs(distance(11, 0, (_, y) => y >= 3) - Math.hypot(10, 3)) < 0.01, 'a second layer hides more of this face');
  assert.equal(distance(50, -5), Infinity, 'the entire weak face is hidden from below');
});

test('the colossus throat moves into blast range and the massif belt opens only while firing', () => {
  const throat = [600, 0, 160, 375], belt = [410, 0, 820, 45];
  for (const [type, burst] of [['colossus', throat], ['massif', belt]]) {
    const shut = standing(type), open = standing(type, FIRES);
    assert.equal(weakDistance(shut, ...burst), Infinity, type);
    assert.ok(weakDistance(open, ...burst) < burst[3], type);
    assert.equal(weakDistance(open, ...burst, () => false), Infinity, type);
  }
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
