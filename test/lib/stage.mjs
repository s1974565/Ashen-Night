// Runs a dev page (test/pages/*.js) once per scenario and saves pictures. Such a page sets window.__info when it is finished.
import fs from 'node:fs';
import path from 'node:path';
import { bundle, inline } from '../../bundle.mjs';
import { launch, openTab, finish, viewSize, WITH_SOUND } from './browser.mjs';

const CANVAS_PAGE = `<!DOCTYPE html><meta charset="utf-8">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}canvas{width:100%;height:100%;display:block}</style>
<canvas id="c"></canvas>
<script>for (const type of ['error', 'unhandledrejection']) addEventListener(type, (e) => { window.__info = { failed: String((e.reason ?? e.error)?.stack ?? e.message) }; });</script>
<script type="module">/*BUNDLE*/</script>`;

/** Bundles a page into its own folder out/<name>; resolves { out, url }. html: the page around the code. */
export async function buildPage(entry, { html = CANVAS_PAGE, ...options } = {}) {
  const out = path.resolve('out', path.basename(entry, '.js')), file = path.join(out, 'index.html');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(file, inline(html, await bundle(entry, { format: 'esm', target: ['esnext'], ...options })));
  return { out, url: `file://${file}` };
}

/** Opens a page for every "name=query" argument, prints its window.__info and saves out/<page>/<name>.png. view: its usual size. */
export async function shootScenarios(entry, args, { view, ...options } = {}) {
  const { out, url } = await buildPage(entry, options), browser = await launch(), failures = [];
  for (const arg of args) {
    const [name, ...query] = arg.split('=');
    const { page, errors } = await openTab(browser, { warnings: true, ...viewSize(view) });
    await page.goto(`${url}?${query.join('=')}`, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__info);
    const info = await page.evaluate(() => window.__info), file = path.join(out, `${name}.png`);
    await page.screenshot({ path: file });
    console.log(file, JSON.stringify(info));
    failures.push(...[info.failed, ...errors].flat().filter(Boolean).map((e) => `${name}: ${e}`));
    await page.close();
  }
  await browser.close();
  finish(failures);
}

/** Opens a page without pictures, for its functions on window; resolves { browser, page, errors, out }. */
export async function openPage(entry) {
  const { out, url } = await buildPage(entry), browser = await launch(WITH_SOUND);
  const tab = await openTab(browser, { warnings: true });
  await tab.page.goto(url);
  return { browser, out, ...tab };
}
