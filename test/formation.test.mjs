// The bombers' formation (STRIKES.airstrike.formation): what each level of the upgrade adds falls on the same ground, one wave after the other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STRIKE_LEVELS } from '../src/config/index.ts';
import { strikeAt } from '../src/core/campaign/arsenal.ts';
import { createRng } from '../src/core/rng.ts';
import { laneHalf, landsAt, offsetOf, passStarts, planSalvo, rowRuns, salvoCount } from '../src/sim/salvo.ts';
import { T } from '../src/text/index.ts';

const LEVELS = [0, 1, 2, 3], at = (level) => strikeAt('airstrike', level), all = (def) => [...Array(salvoCount(def)).keys()];
const BEACON = { x: 1000, y: 2000, dirX: 1, dirY: 0 };

test('two bombers, then three, then one and then two more behind the three', () => {
  assert.deepEqual(LEVELS.map((level) => at(level).formation.waves.map((wave) => wave.length)), [[2], [3], [3, 1], [3, 2]]);
  for (const def of LEVELS.map(at)) assert.equal(salvoCount(def), def.count * def.formation.waves.flat().length);
});

test('the pair at the top level flies in the gaps of the three before it, from the same start', () => {
  const def = at(3), run = { x0: 0, y0: 0, x1: 1000, y1: 0, dur: 1, lead: 0.2 }, [first, second] = [0, 1].map((pass) => rowRuns(def, run, pass).map((plane) => plane.y0).sort((a, b) => a - b));
  assert.deepEqual(second, [0, 1].map((k) => (first[k] + first[k + 1]) / 2));
  assert.deepEqual(passStarts(def), [0, def.formation.follow]);
});

test('bombs come down in the order of their numbers, the second wave once the first has dropped all', () => {
  for (const def of LEVELS.map(at)) {
    const times = all(def).map((n) => landsAt(def, n)), wave = def.count * def.formation.waves[0].length;
    for (let n = 1; n < times.length; n++) assert.ok(times[n] >= times[n - 1], `bomb ${n}`);
    if (times.length > wave) assert.ok(Math.abs(times[wave] - def.formation.follow) < 1e-9);
  }
});

test('no level strikes wider or longer than three abreast do', () => {
  const [, three, one, two] = LEVELS.map(at), rng = createRng(5);
  for (const def of [one, two]) {
    assert.equal(laneHalf(def), laneHalf(three));
    const half = three.formation.gap, stray = three.stray * three.length / (three.count - 1);
    planSalvo(rng, BEACON, def).forEach(([x, y], n) => {
      assert.ok(Math.abs(y - BEACON.y - offsetOf(def, n) * def.formation.gap) < 1e-6 && Math.abs(y - BEACON.y) <= half + 1e-6);
      assert.ok(x > BEACON.x - stray && x < BEACON.x + def.length + stray);
    });
  }
});

test('every level has its words on the card', () => {
  const words = STRIKE_LEVELS.costs.map((_, level) => T.growth.bombers(undefined, level));
  assert.ok(words.every(Boolean) && new Set(words).size === words.length);
});
