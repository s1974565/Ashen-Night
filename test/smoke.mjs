// Browser smoke test of the built page: title → story → prep → night 1 in first person → strike → results, with sound on.
// usage: node test/smoke.mjs [outdir] (env: see page.mjs)
import { openGame, loaded, drop, toFirstNight } from './page.mjs';
import { finish, viewSize } from './lib/browser.mjs';
import { shots } from './lib/checks.mjs';

const BARRAGE = ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowDown'];

/** Keeps the page's AudioContexts, to see that the engine is alive. */
function keepContexts() {
  const Real = window.AudioContext;
  window.__contexts = [];
  window.AudioContext = class extends Real { constructor(o) { super(o); window.__contexts.push(this); } };
}

const { browser, page, errors } = await openGame({ quality: 'medium', init: keepContexts });
const shot = shots(page, process.argv[2] || 'out/smoke');
const { width, height } = viewSize();

await page.waitForTimeout(800);
await shot('1-title');
await toFirstNight(page, (i) => i === 20 && shot('2-story'));
await page.waitForTimeout(1500);
await shot('3-loading');
await loaded(page);
await shot('4-ready');
await drop(page);

await page.keyboard.down('KeyW');
await page.mouse.down();
await page.waitForTimeout(2500);
await page.keyboard.up('KeyW');
await page.mouse.up();
await page.keyboard.down('KeyA'); // the call is made while walking
for (const key of BARRAGE) { await page.keyboard.press(key); await page.waitForTimeout(90); }
await page.keyboard.up('KeyA');
await page.mouse.click(width / 2, height * 0.55);
await page.evaluate(() => { window.__ashen.loop.world.time = 60; });
await page.waitForTimeout(3000);
await shot('5-combat');
console.log('mission state', await page.evaluate(() => {
  const { enemies, allies, stats, player } = window.__ashen.loop.world;
  return { enemies: enemies.length, allies: allies.length, strikes: stats.strikesCalled, kills: stats.kills, mode: player.mode };
}));
await page.mouse.down();
await page.waitForTimeout(4000);
await page.mouse.up();
await shot('6-combat2');

await page.evaluate(() => { const p = window.__ashen.loop.world.player; p.iframes = 0; p.hp = 1; });
await page.waitForTimeout(2500);
await shot('7-eject');
const sound = await page.evaluate(() => window.__contexts.map((c) => c.state));
console.log('sound', sound);
if (!sound.includes('running')) errors.push('no running AudioContext');
await page.evaluate(() => { const w = window.__ashen.loop.world; w.time = w.mission.duration - 0.5; });
await page.waitForFunction(() => window.__ashen.loop.world.dawn);
await shot('8-dawn');
// The first night now ends aboard the carrier. Wait for the real results button, not a HUD message.
await page.waitForFunction(() => {
  const game = window.__ashen, world = game.loop.world;
  world.player.hp = world.player.maxHp;
  if (world.lift?.state === 'waiting') {
    Object.assign(world.player, { x: world.lift.x, y: world.lift.y, vx: 0, vy: 0 });
    return true;
  }
  if (!world.after) {
    for (const enemy of world.bigEnemies.slice()) if (!enemy.dead) game.explode(enemy.x, enemy.y, 60, 1e6);
    world.dawn.quiet = 1e3;
  }
  return false;
});
const proceed = page.getByRole('button', { name: '계속', exact: true });
await proceed.waitFor();
await shot('9-results');
await proceed.click();
await page.waitForTimeout(800);
await browser.close();
finish(errors);
