// What engines whirl up off the ground (render/effects/stir.ts): how thick by the ground, and how long it dims the view.
// node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FX, RENDER } from '../src/config/index.ts';
import { createStir } from '../src/render/effects/stir.ts';

const DT = 1 / 60, SNOW = [0.6, 0.65, 0.7];
/** A stir over ground of one surface, with the eye at the place itself. */
function over(surface, { wet = 0, settled = null, far = 0 } = {}) {
  const env = { wet, stir: { share: 0, color: [0, 0, 0] }, look: { B: { settled } } };
  const dust = () => ({ c: SNOW });
  return { env, stir: createStir({ env, camPos: { x: far, y: 40, z: 0 }, surface: () => surface, surfaceDust: () => SNOW, blastDust: dust }) };
}
/** Lands there after 1.5 s of engines; returns how thick the veil was, per frame since the landing. */
function land({ env, stir }, share = 1) {
  for (let t = 1.5; t > 0; t -= DT) { stir.raise(0, 0, t * 60, 1, share); stir.update(DT); }
  stir.burst(0, 0, share);
  return Array.from({ length: 300 }, () => { stir.update(DT); return env.stir.share; });
}
const { settled } = RENDER.places.ashvalley, most = (list) => Math.max(...list);

test('a landing whirls up what lies there: ash most, snow less, dry earth a little, a wet road hardly any', () => {
  const [ash, snow, dirt, road] = [land(over('dirt', { settled })), land(over('snow')), land(over('dirt')), land(over('asphalt', { wet: 1 }))].map(most);
  assert.ok(ash > 0.95 && ash > snow && snow > dirt * 1.5 && dirt > road * 5);
  assert.ok(road < 0.02);
});

test('the view is dim for one to two seconds and free again within four, whatever the ground', () => {
  const veil = land(over('dirt', { settled })), at = (s) => veil[Math.round(s / DT) - 1];
  assert.ok(at(0.5) > 0.9);
  assert.ok(at(2) < 0.5);
  assert.ok(at(4) < 0.08);
});

test('what lands or hovers without the player on it hardly dims the view, and nothing does from far off', () => {
  assert.ok(most(land(over('dirt', { settled }), FX.stir.others)) <= FX.stir.others + 1e-9);
  assert.equal(most(land(over('dirt', { settled, far: FX.stir.reach[1] + 1 }))), 0);
});
