# Tests and tools

Run everything from the root of the repository, after `npm install`. Pictures and reports go to `out/`. Each tool explains its arguments at the top of its file.

## While developing

Run the files relevant to the change. For example, `node --test test/codes.test.mjs test/triggers.test.mjs` covers movement, input methods, strike cancellation and firing. Use `node --test test/story.test.mjs` for story branches. Add `--watch` after `--test` to rerun a selection as you edit.

Keep regression coverage focused on failures that are hard to catch in play. Check balance, presentation and timing experiments separately. Run `node test/dev-bench.mjs scene units` on an idle machine to compare build times, longest steps and unit frame costs.

## Full checks before a release

| Command | What it checks |
| --- | --- |
| `npm run typecheck` | Strict checking of every game module in `src/`. |
| `npm test` | Game rules, maps, saves, theme compilation, and the runtime and type dependencies in [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md). |
| `node build.mjs && node test/dev-headless.mjs` | The main check. Plays the whole built game with keys and mouse on a stand-in for the browser, and fails on errors, on `NaN` in what is drawn and on screens that do not go on. |

`node test/dev-headless.mjs list` names the scenarios (menus, every night, free play, the lost gates of night 4 and the breakthrough of night 6 step by step, going on with a save, quality changes, a large crowd), and any of them can be run alone: `node test/dev-headless.mjs menus skirmish`. `trial` plays the trial page (`node build.mjs --trial`) and runs only when it is named. It draws nothing, so it cannot see shader errors or how things look.

## Release comparisons

Use Node.js 24 for both checkouts. `node test/dev-trace.mjs 7 3` plays night 7 with seed 3. An optional third argument selects the source checkout. Compare stdout from the same script against both versions. Each checkpoint covers inputs, player state, event order and scalar payloads. Once a second the trace samples combatants, structures, vehicles, statistics and the tide. A hash mismatch narrows inspection to the first different 30-second interval.

For the crowd scenario, set `PAGE` to a built HTML file, `REPLAY_SEED=37` and `CROWD=1950`. Set `CROWD_NIGHT=7` for the natural final wave after two minutes, or `CROWD_QUALITY` to low, medium or high. The upload counter sums WebGL `bufferSubData` byte ranges. It excludes initial buffers and texture transfers. Times are CPU measurements with a stand-in WebGL context.

## Numbers, without a browser

- `dev-balance.mjs nights human` runs the bot with paced aiming, trigger holds, movement, jumps and support codes. Set `WARY=1` to check friendly fire before throwing. The timings approximate one recorded convoy run. The bot still uses simulation state to pick threats and navigate. Compare the same seeds and kits when testing a change. Use `perfect` for instant aiming.
- `dev-radio.mjs`: a bot plays the nights one after the other and counts what the radio says, by kind; `LINES=1` prints it all.
- `dev-giant.mjs strikes`, `dev-giant.mjs night 4`: what each strike takes off the giant, and when it shows, comes in and falls.
- `dev-firepower.mjs`: what each weapon, strike and ally does to the same crowd and the same boss.
- `dev-allies.mjs breach 300`: how many of the allies have something to shoot at, how many stand idle, and how wide and deep they stand.
- `dev-bench.mjs terrain units`: CPU time of single parts, one file each in `bench/`.

`TUNE='{"WEAPONS.gatling.damage":25}'` tries other numbers in the first two without editing the config.

## A page to look at the strikes

`node test/dev-strikes.mjs` builds `out/strikes/index.html`, one file to open in any browser: the game's own simulation and renderer, a button for every strike and one for the fleet of the last night (`lib/fleet.js` plays the simulation's part), slow motion, pause, and night, snow and day. `pages/strikes/palettes.js` holds colours to show beside those of the config.

## A page to watch the song

`node test/dev-song.mjs` builds `out/song/index.html`, one file like the one above: Echo's song on the last night, from the radio before it to the ark after it, from the ship or from the town, with the sound.

## Tools that open a browser

They need Playwright and Chromium, which are not dependencies of this project: install them yourself, and set `PLAYWRIGHT` (path of its `index.mjs`) and `CHROME` (path of the browser) if they are not found. Set `VIEW=480x270` to run in a smaller window.

Browser checks request hardware acceleration by default. Windows uses ANGLE with Direct3D 11. Set `ASHEN_GL=software` to use SwiftShader for a comparison or on a machine without a working GPU. Software rendering can take much longer than game time. These options only affect the test browser.

From the source:

- `dev-stage.mjs row='s=lineup&q=low'`: pictures of staged scenes in the real renderer. The scenes are listed in `pages/stage.js` and `pages/stage/`.
- `dev-textures.mjs lit=`: pictures of the materials on tiles.
- `dev-map.mjs 3 metro`: generated maps seen from above.
- `dev-ui.mjs hudmap settings`: pictures of the menus and the HUD.
- `dev-audio.mjs events shot`: renders the sounds offline and measures loudness, clipping and voices.
- `layout.mjs` opens menus and HUD scenes at seven sizes by default. Set `GAME_LANGUAGE` to `ko`, `en` or `ja` and `SIZES` to `800x900,1024x768,1280x720,1366x768,1536x864,1920x1080,2560x1080,2560x1440,3840x2160` to repeat the release layout check.

From the built game (`node build.mjs` first):

- `smoke.mjs` (`npm run smoke` builds first): from the title to the results of the first night, with sound.
- `flow.mjs`: free-play setup, pause, restart, quality change in a mission, a lost graphics context.
- `sweep.mjs`: fights in many places with every strike; reports errors, slow frames and shaders compiled in a fight.
- `shots.mjs metro:rain:night fight collapse`: pictures of real play, with frame times.
- `measure.mjs dist/index.html`: loading time and frame cost in combat.
- `probe-programs.mjs`: shaders the page had to wait for inside a draw. There should be none.
- `leaks.mjs`: counts what stays on the graphics card over four battles in a row.

## The rest

`page.mjs` opens and drives the built game, `bot.mjs` is the automatic player, `lib/` holds shared parts (`lib/headless/` is the stand-in browser), `pages/` is the code that runs inside the browser tools, `fixtures/` holds a hand-made map and a stand-in for the DOM.
