// The built game in headless Chromium, for the scripts that drive it (smoke, probes, shots).
// env: PAGE = built page (default dist/index.html), Q = quality preset (the script's own choice without it), and those of lib/browser.mjs.
import path from 'node:path';
import { launch as openBrowser, openTab, WITH_SOUND } from './lib/browser.mjs';
import { SETTINGS } from '../src/config/presentation/controls.ts';

/** Opens the game. quality: preset saved before it starts; init: function (or init script, lib/webgl.mjs) that runs in the page first. Collects page errors. */
export async function openGame({ query = '', quality, init, ...viewport } = {}) {
  const browser = await openBrowser(WITH_SOUND), { page, errors } = await openTab(browser, viewport);
  const preset = process.env.Q || quality;
  if (preset) await presetQuality(page, preset);
  if (init) await page.addInitScript(init);
  await page.goto(`file://${path.resolve(process.env.PAGE || 'dist/index.html')}${query && `?${query}`}`);
  return { browser, page, errors };
}

/** Saves a quality preset, and all modes open, before the game reads its settings. */
export const presetQuality = (page, quality) => page.addInitScript(([key, benchmark, q]) => {
  localStorage.setItem(key, JSON.stringify({ quality: q, allModes: true }));
  localStorage.setItem(benchmark, 'true');
}, [SETTINGS.storageKey, SETTINGS.benchmarkKey, quality]);

/** Waits until the loading screen asks for the click to drop. */
export async function loaded(page) {
  await page.waitForSelector('.overlay.loading:is(.asking, .failed)');
  if (await page.locator('.overlay.loading.failed').count()) throw new Error('the loading screen says that loading failed');
}

/** Waits for the loading screen to finish and clicks to drop. The pointer lock is only pretended (openTab). */
export async function drop(page) {
  await loaded(page);
  await page.locator('.overlay.loading.asking').click();
  await page.waitForFunction(() => window.__ashen.loop.world);
  await takeSeat(page);
  await page.waitForFunction(() => window.__ashen.loop.world.player.mode === 'mech'); // the opening drop is over
}

/** The mission runs as if the pointer were locked; stray mouse movement of the headless browser does not turn the view. */
export const takeSeat = (page) => page.evaluate(() => { const a = window.__ashen; a.input.state.locked = true; a.input.settings.sensitivity = 0; });

/** From the title to the first night, which loads without a preparation. onStep(i) runs between the lines of the story. */
export async function toFirstNight(page, onStep) {
  await page.getByText('이야기 시작').click();
  await page.locator('.btn', { hasText: '처음이라면' }).click();
  for (let i = 0; i < 200 && !(await page.locator('.overlay.loading').count()); i++) {
    const choice = page.locator('.choices .btn');
    if (await choice.count()) await choice.first().click();
    else await page.keyboard.press('Space');
    await page.waitForTimeout(i < 2 ? 1600 : 60);
    await onStep?.(i);
  }
}

const launchButton = (page) => page.getByRole('button', { name: '출격', exact: true });

/** From the address of a night into its loading: through the preparation, which the first night does not have. */
export async function launch(page) {
  await launchButton(page).or(page.locator('.overlay.loading')).waitFor();
  if (await launchButton(page).count()) await launchButton(page).click();
}

/** init function for openGame: the draws are dropped, so loading and long battles pass quickly. */
export function skipDrawing() {
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[n] = () => {};
}
