// The tray of strikes: what the battle offers beside the loadout stands out, and what is closed is grey.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWorld } from '../src/sim/world.ts';
import { createCallTray } from '../src/ui/hud/calltray.ts';
import { installDom } from './fixtures/dom.js';

installDom();

test('the fleet\'s card stands out and all others are grey until it is thrown; for a pilot the new mech alone stands out', () => {
  const w = createWorld(7, { seed: 3, loadout: ['strafe', 'barrage'] }), tray = createCallTray(), row = tray.el.childNodes[1];
  const seen = () => {
    tray.update(w);
    return row.children.map((el) => ['special', 'closed'].filter((c) => el.classList.contains(c)).join() || 'plain');
  };
  assert.deepEqual(seen(), ['plain', 'plain']);
  w.fleet = { firing: true, called: false };
  const [first] = row.children;
  assert.deepEqual(seen(), ['closed', 'closed', 'special']);
  assert.equal(row.children[0], first, 'a card that stays is the same one');
  const fleet = row.children[2];
  w.player.mode = 'pilot';
  assert.deepEqual(seen(), ['closed', 'closed', 'special', 'plain']);
  assert.ok(row.children[2] !== fleet && row.children[3] === fleet, 'the mech comes before it');
  w.player.mode = 'mech';
  w.fleet.called = true;
  assert.deepEqual(seen(), ['plain', 'plain']);
});
