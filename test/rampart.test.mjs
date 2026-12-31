import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, emptyInput } from '../src/sim/world.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { damageStructure } from '../src/sim/combat.ts';
import { impactAt, ram } from '../src/sim/enemies/attacks.ts';
import { judge } from '../src/sim/ward.ts';
import { wearWall } from '../src/sim/director/wallwear.ts';
import { ENEMIES, RAMPART } from '../src/config/index.ts';
import { dt, watch } from './lib/battle.mjs';

const middle = ({ arena: { w, h } }) => [RAMPART.middle[0] * w, RAMPART.middle[1] * h];

/** Night 1 without the crowd: only the colossi come. */
function alone() {
  const w = createWorld(1, { seed: 7 });
  w.rampart.flood.length = 0;
  w.prelude.stage = 'over';
  return w;
}
const piece = (w, k) => w.rampart.pieces.find((p) => p.k === k);

test('nobody up on the wall is met by a run or a blast at its foot, whoever stands there is', () => {
  const hit = (type, r) => {
    const w = alone(), p = piece(w, 1), [mx, my] = middle(w), at = (d) => ({ x: mx + Math.cos(p.aim) * d, y: my + Math.sin(p.aim) * d });
    Object.assign(w.player, at(r), { mode: 'mech', iframes: 0 });
    const { x, y } = at(type === 'charger' ? r + 40 : RAMPART.outer.r + 110), e = spawnEnemy(w, type, x, y), { hp } = w.player;
    if (type === 'charger') ram(w, e, ENEMIES.charger, 50, 0);
    else impactAt(w, { kind: 'circle', x: e.x, y: e.y, r: 105 }, 50, 0, type);
    return w.player.hp < hp;
  };
  for (const type of ['charger', 'bomber']) {
    assert.ok(!hit(type, RAMPART.outer.r + RAMPART.crown.rail - RAMPART.outer.hh - 2), type);
    assert.ok(hit(type, RAMPART.outer.r + 150), type);
  }
});

test('no strike falls on the town or the shelter all night, whatever has become of the wall, but the land outside is open', () => {
  const w = alone(), [mx, my] = middle(w), [refuge] = w.structures;
  const why = (x, y) => judge(w, 'barrage', { x, y }, 0, 1).why;
  for (const broken of [0, 4]) {
    w.rampart.broken = broken;
    assert.equal(why(mx, my - 100), 'homes');
    assert.equal(judge(w, 'airstrike', refuge, 0, 1).why, 'homes');
    assert.ok(!judge(w, 'barrage', { x: mx, y: my - 2800 }, 0, 1).barred);
  }
});

test('a piece without a hull falls with its guns and leaves a slope one can walk down and up again', () => {
  const w = alone(), input = emptyInput(), [mx, my] = middle(w), p = w.player, down = [-2, 0, 1];
  let falls = 0;
  for (const k of down) wearWall(w, piece(w, k), 1, piece(w, k).x, piece(w, k).y, 'ram');
  watch(w, 0.2, (ev) => { if (ev.type === 'wallBreaks') falls++; });
  assert.equal(falls, down.length);
  for (const q of w.rampart.pieces) {
    assert.equal(!!q.wall.dead, down.includes(q.k), `piece ${q.k}`);
    if (down.includes(q.k)) assert.ok(q.guns.every((s) => s.dead));
  }
  for (const k of down) {
    const a = k * RAMPART.outer.each, spot = (r) => [mx + Math.sin(a) * r, my - Math.cos(a) * r];
    [p.x, p.y] = spot(2180);
    for (const r of [2900, 2180]) {
      const [x, y] = spot(r), there = () => Math.hypot(x - p.x, y - p.y) < 60;
      for (let i = 0; i < 6 * 60 && !there(); i++) {
        Object.assign(input, { mx: (x - p.x) / Math.hypot(x - p.x, y - p.y), my: (y - p.y) / Math.hypot(x - p.x, y - p.y) });
        w.enemies.length = w.bigEnemies.length = 0;
        watch(w, dt / 2, () => {}, input);
      }
      assert.ok(there(), `piece ${k}, ${r > 2500 ? 'out' : 'back'}`);
    }
  }
});

test('losing the shelter at dawn still loses the night', () => {
  const w = createWorld(1, { seed: 7 }), [refuge] = w.structures;
  w.rampart.flood.length = 0;
  for (const k of [2, 0, -1, 1]) {
    wearWall(w, piece(w, k), 1, piece(w, k).x, piece(w, k).y, 'ram');
    watch(w, 1);
  }
  w.time = w.mission.duration;
  spawnEnemy(w, 'mite', refuge.x, refuge.y - 1200);
  watch(w, 0.1);
  assert.ok(w.dawn && w.status === 'running');
  refuge.guard = Infinity;
  damageStructure(w, refuge, refuge.hp);
  watch(w, 0.1);
  assert.equal(w.status, 'lost');
});
