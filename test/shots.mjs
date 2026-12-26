// Pictures of the built game being played, its frame times and draw calls.
// usage: node test/shots.mjs <night 1..7 | defence | biome[:weather[:time[:size]]]>[&seed=N] [action ...] → out/shots/<place>-<action>.png
// actions, in order: still (default) | fight: a horde arrives, every strike is called | fire:<pitch>: a burst aimed up or down
//   (radians, e.g. fire:-0.7) | collapse: the nearest big building comes down
// env: HORDE = machines that arrive for `fight` (default 120), and those of page.mjs.
import fs from 'node:fs';
import { openGame, drop, launchButton } from './page.mjs';
import { finish } from './lib/browser.mjs';

const OUT = 'out/shots', HORDE = +(process.env.HORDE || 120);
const FIRE_PITCH = -0.1, STRIKES = 4, FRAMES = 12;
const [place = '2', ...actions] = process.argv.slice(2);
const night = !Number.isNaN(parseInt(place, 10));

fs.mkdirSync(OUT, { recursive: true });
const query = place.startsWith('defence') ? place : `${night ? 'night' : 'skirmish'}=${place}`;
const { browser, page, errors } = await openGame({ query });
if (night) await launchButton(page).click();
await drop(page);

async function shoot(name) {
  const file = `${OUT}/${place.replace(/[^\w-]+/g, '-')}-${name}.png`, t = Date.now();
  await page.screenshot({ path: file });
  console.log(file, `${Date.now() - t} ms`);
}

/** Turns the player to the machines around, if there are any. */
const face = (pitch) => page.evaluate((pitch) => {
  const { input, loop: { world: { enemies, player: p } } } = window.__ashen, near = enemies.filter((e) => Math.hypot(e.x - p.x, e.y - p.y) < 1000);
  const mean = (key) => near.reduce((sum, e) => sum + e[key], 0) / near.length;
  if (near.length) input.state.yaw = Math.atan2(mean('y') - p.y, mean('x') - p.x);
  input.state.pitch = pitch;
}, pitch);

/** A picture in the middle of a burst. */
async function burst(name, pitch, seconds) {
  await page.mouse.down();
  for (let t = 0; t < seconds; t += 0.3) { await face(pitch); await page.waitForTimeout(300); }
  await shoot(name);
  await page.mouse.up();
}

const ACTIONS = {
  still: () => shoot('still'),
  fire: (pitch = FIRE_PITCH) => burst(`fire${pitch}`, +pitch, 0.9),
  async fight() {
    await page.evaluate((horde) => {
      const w = window.__ashen.loop.world;
      w.time = 80;
      w.packs.pool = horde;
    }, HORDE);
    for (let k = 0; k < STRIKES; k++) {
      await face(FIRE_PITCH);
      await page.evaluate((k) => {
        const { call } = window.__ashen.loop.world, id = call.loadout[k % call.loadout.length];
        call.cooldowns[id] = 0;
        call.ready = id;
      }, k);
      await page.mouse.click(1, 1); // throws the beacon
      await burst(`fight${k}`, FIRE_PITCH, 2.7);
    }
  },
  async collapse() {
    const target = await page.evaluate(() => {
      const TALL = 60, { input, loop: { world: { map, player: p } } } = window.__ashen, distance = (o) => Math.hypot(o.x - p.x, o.y - p.y);
      const o = map.obstacles.filter((x) => x.shape === 'box' && x.height > TALL && x.hp < Infinity).sort((a, b) => distance(a) - distance(b))[0];
      Object.assign(input.state, { yaw: Math.atan2(o.y - p.y, o.x - p.x), pitch: 0.05 });
      return { id: o.id, kind: o.kind, style: o.style, x: o.x, y: o.y, distance: Math.round(distance(o)) };
    });
    await shoot('collapse0');
    await page.evaluate(({ x, y }) => window.__ashen.explode(x, y, 220, 20000), target);
    for (const [k, ms] of [600, 1200, 3000].entries()) {
      await page.waitForTimeout(ms);
      await shoot(`collapse${k + 1}`);
    }
    const stands = await page.evaluate((id) => window.__ashen.loop.world.map.obstacles.some((o) => o.id === id), target.id);
    console.log(stands ? 'still stands:' : 'came down:', target);
  },
};

for (const action of actions.length ? actions : ['still']) {
  const [name, argument] = action.split(':');
  await ACTIONS[name](argument);
}
console.log(await page.evaluate(async (count) => {
  const { loop: { world: w }, renderer } = window.__ashen, frame = () => new Promise(requestAnimationFrame), times = [await frame()];
  for (let i = 0; i < count; i++) times.push(await frame());
  return { time: Math.round(w.time), enemies: w.enemies.length, allies: w.allies.length, kills: w.stats.kills, hp: Math.round(w.player.hp), mode: w.player.mode,
    frameMs: times.slice(1).map((t, i) => Math.round(t - times[i])).join(' '), ...renderer.stats() };
}, FRAMES));
await browser.close();
finish(errors);
