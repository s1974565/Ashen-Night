// The light of a night's end (render/dawn.ts): the look's values go over to the dawn's and back, the key light changes sides in the dark.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RENDER, TIME_OF_DAY, WEATHER } from '../src/config/index.ts';
import { colorDial, createDawn, dial } from '../src/render/dawn.ts';

/** A small stand-in for the scene: one value of each kind. */
function scene() {
  const sun = { intensity: 0, x: 0, y: 0, z: 0 }, fog = { r: 0, g: 0, b: 0 };
  let turns = 0;
  const apply = (look) => {
    const [x, y, z] = look.key.dir;
    Object.assign(sun, { intensity: look.key.intensity, x, y, z });
    Object.assign(fog, { r: (look.fogColor >> 16) & 255, g: (look.fogColor >> 8) & 255, b: look.fogColor & 255 });
  };
  const dawn = createDawn({ dials: [dial(sun, 'intensity', 'dip'), dial(sun, 'x y z', 'swap'), colorDial(fog)], apply, turned: () => { turns++; } });
  return { sun, fog, dawn, apply, turns: () => turns };
}

test('every night turns to dawn: smoothly, the key light out while it changes sides, and back for the next map', async () => {
  const { resolveLook } = await import('../src/render/look.ts');
  for (const time of TIME_OF_DAY) for (const kind of WEATHER) {
    const map = { biome: 'township', time, weather: { kind, intensity: 0.7 } }, look = resolveLook(map);
    const s = scene();
    s.dawn.measure(map, look);
    const night = { sun: { ...s.sun }, fog: { ...s.fog } };
    s.dawn.update(null);
    assert.deepEqual({ sun: s.sun, fog: s.fog }, night);
    let last = s.fog.r, side = s.sun.x;
    for (let t = 0; t <= RENDER.dawn.seconds + 1; t += 1 / 60) {
      s.dawn.update({ t });
      assert.ok(Math.abs(s.fog.r - last) < 2, 'the fog changes little by little');
      if (s.sun.x !== side) assert.ok(s.sun.intensity < 0.05 * night.sun.intensity, 'the light turns while it is out');
      last = s.fog.r;
      side = s.sun.x;
    }
    assert.ok(s.fog.r > night.fog.r && s.sun.intensity > 0.5 && s.sun.x > 0);
    assert.equal(s.turns(), 1);
    s.dawn.update(null);
    assert.deepEqual({ sun: s.sun, fog: s.fog }, night);
  }
});
