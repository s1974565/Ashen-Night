// The look whether a newer version is out (app/release.js): what it says of the versions there are, and that nothing it meets disturbs the game.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { newerRelease } from '../src/app/release.js';
import { GAME, RELEASE } from '../src/config/index.js';
import { isLater } from '../src/core/version.js';

const [major, minor, patch] = GAME.version.split('.').map(Number);

/** What newerRelease() says while fetch is this. */
async function told(t, answer) {
  const asked = t.mock.method(globalThis, 'fetch', answer);
  try { return { says: await newerRelease(), asked: asked.mock.calls }; } finally { asked.mock.restore(); }
}

test('a version is later by its first part that differs, as a number', () => {
  for (const [a, b] of [['0.20.1', '0.20.0'], ['0.100.0', '0.20.9'], ['1.0.0', '0.99.99'], ['0.20.10', '0.20.9']]) {
    assert.ok(isLater(a, b), `${a} after ${b}`);
    assert.ok(!isLater(b, a), `${b} before ${a}`);
  }
  for (const a of ['0.20.0', '', 'next', '0.21', '<b>1.0.0</b>', null, undefined, 21]) assert.ok(!isLater(a, '0.20.0'), `${a}`);
});

test('only a later version than this one is told of', async (t) => {
  const released = (version) => async () => Response.json({ version });
  const later = `${major}.${minor + 1}.0`;
  assert.equal((await told(t, released(later))).says, later);
  assert.equal((await told(t, released(GAME.version))).says, null);
  assert.equal((await told(t, released(`${major}.${minor - 1}.${patch + 9}`))).says, null);
});

test('no network, a refusal and an answer that is none are passed over in silence', async (t) => {
  const answers = [async () => { throw new TypeError('Failed to fetch'); }, async () => new Response('404: Not Found', { status: 404 }), async () => new Response('<html>'), async () => Response.json(null), async () => Response.json({})];
  for (const answer of answers) assert.equal((await told(t, answer)).says, null);
});

test('it asks once, gives up in time, and sends nothing along', async (t) => {
  const { asked: [{ arguments: [address, how] }, ...more] } = await told(t, async () => Response.json({}));
  assert.equal(address, RELEASE.source);
  assert.equal(more.length, 0);
  assert.ok(how.signal instanceof AbortSignal);
  assert.deepEqual({ ...how, signal: null }, { signal: null, credentials: 'omit', referrerPolicy: 'no-referrer' });
});

test('package.json, which the pages in circulation read, names the version of the game', () => {
  assert.equal(JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version, GAME.version);
});
