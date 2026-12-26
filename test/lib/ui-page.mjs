// The dev page of the menus and the HUD (test/pages/ui.js), for dev-ui.mjs and layout.mjs.
import fs from 'node:fs';
import { buildPage } from './stage.mjs';

/** Only live scenes need the renderer; without it the others also run while it does not build. */
const noRenderer = { name: 'no-renderer', setup: (b) => b.onLoad({ filter: /renderer3d\.js$/ }, () => ({ contents: 'export const createRenderer = null;' })) };

/** Builds the page for these scenes; resolves { out, open(page, scene) }. */
export async function buildUiPage(scenes) {
  const { out, url } = await buildPage('test/pages/ui.js', {
    html: fs.readFileSync('src/ui/page.html', 'utf8'), format: 'iife', plugins: scenes.some((s) => s.startsWith('live')) ? [] : [noRenderer],
  });
  return { out, async open(page, scene) {
    await page.goto(`${url}#${scene}`);
    await page.waitForFunction(() => window.__ready);
    await page.waitForTimeout(500);
  } };
}
