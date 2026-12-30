// Guns behind a barricade higher than their muzzle stand on a stand, of steel or, on the last night, of scrap (sim/worldgen/gunstand.js) and fire over it; the swarm still walks up to them, and nobody walks through the stand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENEMIES, STRIKE_RULES } from '../src/config/index.js';
import { oursOnFoot } from '../src/sim/quarry.js';
import { reachable } from '../src/sim/sentries.js';
import { heightAt, overlapsObstacle, wallBetween } from '../src/sim/terrain.js';
import { createWorld } from '../src/sim/world.js';

const PLACES = [['the power complex', 2, { defendTarget: 'generator' }, 'gunstand'], ['the station', 2, { defendTarget: 'clinic' }, 'gunstand'], ['the last night', 7, {}, 'scrapstand']];
const standing = (w) => w.sentries.filter((s) => s.town && s.stand);
const muzzleOf = (w, s) => heightAt(w.map, s.x, s.y) + s.up + (s.def.height ?? STRIKE_RULES.sentry[s.kind].height);

for (const [name, id, mods, style] of PLACES) {
  test(`${name}: a gun behind high cover looks over it from its stand`, () => {
    const w = createWorld(id, { seed: 5, mods }), guns = standing(w);
    assert.ok(guns.length >= 8, `${guns.length} of them`);
    for (const s of guns) {
      const cos = Math.cos(s.aim), sin = Math.sin(s.aim), z = muzzleOf(w, s), under = w.map.obstacles.find((o) => o.style === style && Math.hypot(o.x - s.x, o.y - s.y) < 1);
      assert.ok(under && Math.abs(under.height - s.up) < 1e-6 && overlapsObstacle(w.map, s.x, s.y, 1), 'it stands on something solid');
      const before = s.walls.filter((o) => wallBetween([o], s.x, s.y, 0, s.x + cos * 200, s.y + sin * 200, 0));
      for (const o of before) assert.ok(z > o.base + o.height + 20, `its barrel is well over the ${o.style} before it`);
      const x = s.x + cos * 240, y = s.y + sin * 240;
      if (id === 2) assert.ok(!wallBetween(s.walls, s.x, s.y, z, x, y, heightAt(w.map, x, y) + ENEMIES.mite.radius), 'and it hits a mite 24 m before it');
      assert.ok(reachable(w, s, s.x + cos * 60, s.y + sin * 60) && oursOnFoot(w).includes(s), 'and the swarm goes for it');
    }
  });
}
