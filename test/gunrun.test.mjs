// The gun run of a strike is heard as its rounds are seen to land (audio/strikes/flyby.js), however far away that is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AudioStandIn } from './lib/headless/audio.mjs';
import { createAudio } from '../src/audio/index.js';
import { GUN_RUN } from '../src/audio/strikes/samples.js';
import { STRIKES } from '../src/config/index.js';
import { launchStrike } from '../src/sim/calls.js';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.js';

const DT = 1 / 60, SOON = 0.05; // s apart that neither eye nor ear tells

test('every pass of a gun run rips from its first round to its last, and each round is heard as it lands', async () => {
  for (const far of [200, 900, 2200]) {
    const context = new AudioStandIn(), audio = createAudio({ context }), w = createWorld(1, { seed: 3, loadout: ['strafe'] }), p = w.player, runs = [], rounds = [], lands = [];
    await context.resume();
    context.tick(1);
    audio.resume();
    const { E } = audio.debug, { sample } = E;
    E.sample = (v, name, at, o) => {
      if (name === 'gatling') runs.push([at, at + GUN_RUN.rounds / GUN_RUN.rate / o.rate]);
      if (name === 'blastCrack') rounds.push(at);
      return sample(v, name, at, o);
    };
    launchStrike(w, 'strafe', p.x, p.y - far, 0, -1);
    for (let t = 0; t < 9; t += DT) {
      p.hp = p.maxHp;
      w.enemies.length = w.allies.length = w.sentries.length = 0;
      stepWorld(w, emptyInput(), DT);
      for (const ev of w.events.drain()) {
        if (ev.type === 'strafe') lands.push(context.currentTime);
        if (ev.type === 'jet' || ev.type === 'strafe') audio.play(ev, { x: p.x, y: p.y, yaw: -Math.PI / 2 });
      }
      audio.update(w, { x: p.x, y: p.y, yaw: -Math.PI / 2 }, DT);
      context.tick(DT);
    }
    const { count, passes: { n } } = STRIKES.strafe;
    assert.deepEqual([runs.length, lands.length], [n, n * count]);
    runs.forEach(([from, to], k) => {
      assert.ok(Math.abs(from - lands[k * count]) < SOON && Math.abs(to - lands[(k + 1) * count - 1]) < SOON + STRIKES.strafe.interval, `${far} units off: heard ${from} to ${to}, seen ${lands[k * count]} to ${lands[(k + 1) * count - 1]}`);
    });
    assert.ok(rounds.length && rounds.every((at) => lands.some((seen) => Math.abs(at - seen) < SOON)));
    audio.dispose();
  }
});
