// Counts what stays on the GPU after each of several battles in one sitting (draws skipped). The counts must level off.
// usage: node test/leaks.mjs (env: see page.mjs)
import { openGame, drop, skipDrawing } from './page.mjs';

const ROUNDS = 4;

/** Runs in the page before any game code: live WebGL objects by kind. */
function countObjects() {
  const P = WebGL2RenderingContext.prototype, live = (window.__live = {});
  for (const kind of ['Buffer', 'Texture', 'Framebuffer', 'Renderbuffer', 'Program', 'VertexArray', 'Shader', 'Query', 'Sync']) {
    const seen = new Set(), create = kind === 'Sync' ? 'fenceSync' : `create${kind}`, made = P[create], gone = P[`delete${kind}`];
    P[create] = function (...a) { const o = made.apply(this, a); seen.add(o); live[kind] = seen.size; return o; };
    P[`delete${kind}`] = function (o) { seen.delete(o); live[kind] = seen.size; return gone.call(this, o); };
  }
}

const { browser, page, errors } = await openGame({ quality: 'low', width: 480, height: 270, init: skipDrawing });
await page.addInitScript(countObjects);
await page.reload();
const press = (text) => page.locator('.btn:enabled', { hasText: text }).first().click();
await press('자유 전투');
await press('폭격 고르기');
await press('출격');
for (let round = 1; round <= ROUNDS; round++) {
  await drop(page);
  await page.waitForTimeout(1500);
  const heap = await page.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 2 ** 20));
  console.log(round, JSON.stringify(await page.evaluate(() => window.__live)), `heap ${heap} MB`);
  if (round === ROUNDS) break;
  await page.evaluate(() => { window.__ashen.loop.world.player.hp = 1e6; });
  await page.keyboard.press('KeyP');
  await page.locator('.panel h2', { hasText: '일시 정지' }).waitFor();
  await press('다시 시작');
}
if (errors.length) console.log(errors);
await browser.close();
process.exitCode = errors.length ? 1 : 0;
