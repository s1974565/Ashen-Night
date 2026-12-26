// Everything between two fights: free-play setup, performance display, pause, quality change in a mission, restart, a lost graphics
// context. Programs may only be linked behind a loading screen. usage: node test/flow.mjs [outdir] (env: see page.mjs)
import { openGame, drop } from './page.mjs';
import { finish } from './lib/browser.mjs';
import { checks, shots } from './lib/checks.mjs';
import { withWrap } from './lib/webgl.mjs';

function countLinks(wrap) {
  window.__links = 0;
  wrap('linkProgram', function (link, args) { window.__links++; return link.apply(this, args); });
}

const { browser, page, errors } = await openGame({ quality: 'low', width: 640, height: 360, init: withWrap(countLinks) });
const press = (text) => page.locator('.btn', { hasText: text }).first().click();
const shot = shots(page, process.argv[2] || 'out/flow'), check = checks(errors);
const links = () => page.evaluate(() => window.__links);

async function play(name) {
  const loading = await links();
  await drop(page);
  const ready = await links();
  await page.evaluate(() => {
    const { loop, explode } = window.__ashen, p = loop.world.player;
    explode(p.x + 200 * Math.cos(p.aim), p.y + 200 * Math.sin(p.aim), 90, 60);
  });
  await page.waitForTimeout(3000);
  check(await links() === ready, `${name}: ${ready - loading} programs linked while waiting, none in play`);
  check(/FPS/.test(await page.locator('dl.perf').innerText()), `${name}: performance display shows`);
  await shot(name);
}

const paused = () => page.locator('.panel h2', { hasText: '일시 정지' }).waitFor();

async function pause() {
  await page.keyboard.press('KeyP');
  await paused();
}

await press('설정');
await page.locator('label', { hasText: '성능 표시' }).locator('input').check();
check(!(await page.locator('.set-row', { hasText: '난이도' }).count()), 'no difficulty to set without a story');
await shot('1-settings');
await press('확인');
await press('자유 전투');
check(await page.evaluate(() => document.activeElement.matches('.btn:enabled')), 'the setup opens with a button in focus while the map is being built');
await page.locator('.btn:enabled', { hasText: '폭격 고르기' }).waitFor();
await shot('2-setup');
await press('폭격 고르기');
await press('출격');
await play('3-first');

await pause();
await press('성능 기록 복사');
const record = await page.evaluate(async () => document.querySelector('.perf-text').value);
console.log(record);
check(/\[불러오기\]/.test(record), 'performance record');

await press('다시 시작');
await play('4-restart');

await page.evaluate(() => { window.__loss = document.getElementById('game').getContext('webgl2').getExtension('WEBGL_lose_context'); window.__loss.loseContext(); });
await paused();
check(true, 'a lost graphics context pauses the mission');
await page.evaluate(() => window.__loss.restoreContext());
await press('계속하기');
await page.locator('.overlay.loading').waitFor();
await paused();
await press('계속하기');
await page.waitForTimeout(2000);
check(await page.evaluate(() => window.__ashen.renderer.intact() && window.__ashen.renderer.stats().calls > 5), 'the scene comes back with the context');
await shot('5-restored');

await pause();
await press('설정');
await page.locator('.seg button, .btn', { hasText: '보통' }).first().click();
await press('확인');
await page.locator('.overlay.loading').waitFor();
await paused();
check((await page.evaluate(() => window.__ashen.input.settings.quality)) === 'medium', 'quality changed in a mission');
await press('처음 화면으로');
check(await page.locator('h1.title').isVisible(), 'back at the title');
await browser.close();
finish(errors);
