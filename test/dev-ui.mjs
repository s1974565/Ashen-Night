// Pictures of the menus and the HUD. usage: node test/dev-ui.mjs [scene ...] → out/ui/<scene>.png
// scenes: title replay settings controls pause results endless prep[:parts] prepmap[:night[:parts]] prepagain (from the replays, as prepmap) skirmish[:biome] loadout defence breach defenceloadout defenceresults[:lost] loading:<percent|ready|fail>
//   parts: what the player owns, poor | broke | rich | some | all | long (CAMPAIGNS in test/pages/ui.js)
//   HUD over a fake view: mech calling armed pilot pilotready boss convoy nests hold (the three lines) break (the swarm's) lock perf hudmap[:biome[:side]] tacmap[:biome[:side]] (side of the arena, 5000)
//   HUD over the real renderer: live[:biome[:weather[:time[:tab]]]]
//   HUD states go behind '+', one picture each: live:township:rain:night+feel+side (LIVE_STATES in test/pages/ui.js)
// env: PROFILE=1 prints what the HUD costs per frame (hudmap, tacmap)
import { launch, openTab, finish } from './lib/browser.mjs';
import { buildUiPage } from './lib/ui-page.mjs';

const USUAL = ['title', 'skirmish:ashplain', 'skirmish:metro', 'skirmish:frost', 'loadout', 'endless', 'prepmap', 'hudmap', 'mech', 'settings'];
const scenes = process.argv.length > 2 ? process.argv.slice(2) : USUAL;

const { out, open } = await buildUiPage(scenes);
const browser = await launch(), failures = [];
for (const scene of scenes) {
  const [base, ...states] = scene.split('+'), name = base.replaceAll(':', '-');
  const { page, errors } = await openTab(browser);
  page.on('console', (m) => m.text().startsWith('dev:') && console.log(m.text()));
  const shoot = async (file) => {
    await page.screenshot({ path: `${out}/${file}.png` });
    console.log(`${out}/${file}.png`);
  };
  await open(page, scene);
  if (process.env.PROFILE) console.log(name, await page.evaluate(() => window.__profile?.()));
  if (!states.length) await shoot(name);
  for (const state of states) {
    await page.evaluate((s) => window.__show(s), state);
    await page.waitForTimeout(200);
    await shoot(`${name}-${state}`);
  }
  failures.push(...errors.map((e) => `${scene}: ${e}`));
  await page.close();
}
await browser.close();
finish(failures);
