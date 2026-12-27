// Browser check of the menus' and the HUD's layout at many window sizes: no text squeezed into a sliver of a column, nothing wider than
// its card, its panel or the window. usage: node test/layout.mjs [scene ...] (scenes and HUD states as in dev-ui.mjs)
// env: SIZES=1280x720,… instead of the usual ones, SHOTS=dir saves a picture of every scene at every size
import fs from 'node:fs';
import { launch, openTab, finish } from './lib/browser.mjs';
import { buildUiPage } from './lib/ui-page.mjs';

const USUAL = ['title', 'replay', 'settings', 'controls', 'pause', 'results', 'endless', 'skirmish', 'loadout', 'defence', 'defenceloadout', 'defenceresults', 'defenceresults:lost', 'prep:poor', 'prep:all', 'prepmap:2:poor', 'prepmap:2:broke', 'prepmap:2:rich', 'prepmap:2:some',
  'prepmap:2:all', 'prepagain:4:all', 'prepmap:2:long', 'mech+support', 'armed+support+loading+loaded', 'pilot+support', 'hudmap+support+side+picks+extract', 'hudmap+bases+dawn+giant', 'hudmap+titan', 'hold+gates+heads+fallback+ready'];
const SIZES = process.env.SIZES?.split(',') ?? ['800x900', '1024x768', '1280x720', '1366x768', '1536x864', '1920x1080', '2560x1080'];
const MIN_CHARS = 4; // a text at least this long gets lines at least this wide

const scenes = process.argv.length > 2 ? process.argv.slice(2) : USUAL, { SHOTS } = process.env;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

/** Runs in the page: what is wrong with the layout, as readable lines. */
function faults(minChars) {
  const found = new Set(), name = (el) => `${el.className || el.tagName} "${el.textContent.trim().slice(0, 24)}"`;
  const seen = (el) => el.checkVisibility({ opacityProperty: false, visibilityProperty: true });
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let node; (node = walker.nextNode());) {
    const text = node.data.trim(), el = node.parentElement;
    if (!text || !el.closest('#screen, #hud, .perf') || !seen(el)) continue;
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0), em = parseFloat(getComputedStyle(el).fontSize);
    const lines = new Set(rects.map((r) => Math.round(r.top))).size;
    let block = el;
    while (getComputedStyle(block).display === 'inline') block = block.parentElement;
    const css = getComputedStyle(block), room = block.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    if (text.length >= minChars && lines > 1 && room < minChars * em) found.add(`squeezed to ${Math.round(room)}px: ${name(el)}`);
    const right = Math.max(...rects.map((r) => r.right)), left = Math.min(...rects.map((r) => r.left));
    if (left < -0.5 || right > innerWidth + 0.5) found.add(`leaves the window: ${name(el)}`);
    for (let box = el; box && box.id !== 'screen' && box.id !== 'hud'; box = box.parentElement) {
      const edge = box.getBoundingClientRect(), style = getComputedStyle(box);
      const holds = box.matches('.card, .btn, .panel, .strike, .chip, .figure') || (style.overflowX !== 'visible' && style.textOverflow !== 'ellipsis');
      if (holds && (right > edge.right + 0.5 || left < edge.left - 0.5)) found.add(`leaves its ${box.classList[0]}: ${name(el)}`);
    }
  }
  for (const el of document.querySelectorAll('#screen *, #hud *')) {
    if (seen(el) && /auto|scroll/.test(getComputedStyle(el).overflowX) && el.scrollWidth > el.clientWidth) found.add(`scrolls sideways by ${el.scrollWidth - el.clientWidth}px: ${name(el)}`);
  }
  return [...found];
}

const { open } = await buildUiPage(scenes), browser = await launch(), failures = [];
for (const scene of scenes) {
  const [base, ...states] = scene.split('+');
  const { page, errors } = await openTab(browser);
  let resizes = false; // a menu follows the window; the dev page's HUD is made for one size
  for (const size of SIZES) {
    const [width, height] = size.split('x').map(Number), before = failures.length;
    await page.setViewportSize({ width, height });
    if (!resizes) {
      await page.goto('about:blank');
      await open(page, scene);
      resizes = await page.evaluate(() => !document.body.classList.contains('in-mission'));
    }
    for (const state of states.length ? states : [null]) {
      if (state) await page.evaluate((s) => window.__show(s), state);
      const what = [base.replaceAll(':', '-'), state, size].filter(Boolean).join('-');
      failures.push(...(await page.evaluate(faults, MIN_CHARS)).map((f) => `${what}: ${f}`));
      if (!SHOTS) continue;
      await page.screenshot({ path: `${SHOTS}/${what}.png` });
      if (await page.evaluate(() => { const panel = document.querySelector('.panel'); return panel?.scrollTo(0, panel.scrollHeight), panel?.scrollTop > 0; })) await page.screenshot({ path: `${SHOTS}/${what}-end.png` });
      await page.evaluate(() => document.querySelector('.panel')?.scrollTo(0, 0));
    }
    console.log(failures.length > before ? 'FAIL' : 'ok  ', base, size);
  }
  failures.push(...errors.map((e) => `${scene}: ${e}`));
  await page.close();
}
await browser.close();
console.log(failures.join('\n'));
finish(failures);
