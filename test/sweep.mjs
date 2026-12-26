// Every place and every strike: loads each map and fights there without the drawing itself, so minutes of battle pass quickly. Looks
// for page errors, shader programs linked in a fight and frames that take long. usage: node test/sweep.mjs [query ...] (env: see page.mjs)
import { STRIKES } from '../src/config/strikes.js';
import { openGame, drop, launchButton } from './page.mjs';
import { withWrap } from './lib/webgl.mjs';

const SECONDS = +(process.env.FIGHT || 60); // of battle per place
const QUALITY = process.env.QUALITY || 'low';
const PLACES = process.argv.length > 2 ? process.argv.slice(2) : [
  'night=1', 'night=2', 'night=3', 'night=4', 'night=5',
  'skirmish=metro:storm:night&seed=5', 'skirmish=frost:snow:predawn&seed=6', 'skirmish=badlands:ash:dusk&seed=7', 'skirmish=farmland:fog:night&seed=8', 'skirmish=industrial:clear:dusk&seed=9',
];

/** Runs in the page before any game code: counts linked programs and, once window.__dry is set, drops the draws. */
function hook(wrap) {
  window.__links = [];
  wrap('linkProgram', function (o, a) { window.__links.push(new Error().stack.split('\n').slice(3, 9).map((l) => l.trim().split(' ')[1]).join(' < ')); return o.apply(this, a); });
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'clear', 'blitFramebuffer']) wrap(n, function (o, a) { return window.__dry ? undefined : o.apply(this, a); });
}

/** Runs in the page: `seconds` of battle at 30 frames a second with both triggers held, a strike every few seconds. */
async function fight({ seconds, strikes }) {
  const { loop, input } = window.__ashen, w = loop.world, advance = loop.onFrame, before = window.__links.length;
  loop.onFrame = () => {};
  window.__dry = true;
  for (const button of [0, 2]) window.dispatchEvent(new MouseEvent('mousedown', { button }));
  const times = [], slow = [];
  let frames = 0, most = 0;
  for (; frames < seconds * 30 && loop.world === w && w.status === 'running'; frames++) {
    const p = w.player;
    input.state.locked = true;
    input.state.yaw += 0.02;
    p.hp = p.maxHp;
    if (frames % 60 === 30) {
      const id = strikes[Math.floor(frames / 60) % strikes.length], x = p.x + Math.cos(p.aim) * 260, y = p.y + Math.sin(p.aim) * 260;
      w.beacons.push({ id, x, y, tx: x, ty: y, dirX: 1, dirY: 0, landed: true, timer: 0.02, t: 0 });
    }
    const t = performance.now();
    advance(1 / 30);
    const ms = performance.now() - t;
    times.push(ms);
    if (ms > 40) slow.push([Math.round(ms), +(frames / 30).toFixed(1)]);
    most = Math.max(most, w.enemies.length);
    await new Promise((r) => setTimeout(r, 0)); // without a break the page waits for the GPU's queue, which then counts as a slow frame
  }
  return { seconds: Math.round(frames / 30), status: w.status, enemies: most, cpu: +(times.reduce((s, x) => s + x, 0) / frames).toFixed(1),
    p99: +times.sort((a, b) => a - b)[Math.ceil(frames * 0.99) - 1].toFixed(1), kills: w.stats?.kills, slow: slow.sort((a, b) => b[0] - a[0]).slice(0, 6), linked: window.__links.slice(before) };
}

let bad = 0;
for (const query of PLACES) {
  const { browser, page, errors } = await openGame({ query, quality: QUALITY, width: 480, height: 270, init: withWrap(hook) });
  try {
    if (query.startsWith('night')) await launchButton(page).click();
    await drop(page);
    const { linked, ...seen } = await page.evaluate(fight, { seconds: SECONDS, strikes: Object.keys(STRIKES) });
    if (linked.length || errors.length) bad++;
    console.log(query, JSON.stringify(seen), linked.length ? `LINKED ${linked.length}: ${[...new Set(linked)].join('\n   ')}` : 'nothing linked', errors.length ? `ERRORS ${errors.slice(0, 3).join('\n')}` : '');
  } catch (err) { bad++; console.log(query, 'FAILED', String(err).slice(0, 300), errors.slice(0, 3)); }
  await browser.close();
}
process.exitCode = bad ? 1 : 0;
