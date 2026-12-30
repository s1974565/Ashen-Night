# Tests and tools

Run everything from the root of the repository, after `npm install`. Pictures and reports go to `out/`. Each tool explains its arguments at the top of its file.

## Before you commit

| Command | What it checks |
| --- | --- |
| `npm test` | The rules of the game, the maps, saves, and that the module layers in [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) hold. Takes about two minutes. |
| `node build.mjs && node test/dev-headless.mjs` | The main check. Plays the whole built game with keys and mouse on a stand-in for the browser, and fails on errors, on `NaN` in what is drawn and on screens that do not go on. |

`node test/dev-headless.mjs list` names the scenarios (menus, every night, free play, the lost gates of night 4 and the breakthrough of night 6 step by step, going on with a save, quality changes, a large crowd), and any of them can be run alone: `node test/dev-headless.mjs menus skirmish`. `trial` plays the trial page (`node build.mjs --trial`) and runs only when it is named. It draws nothing, so it cannot see shader errors or how things look.

## Numbers, without a browser

- `dev-balance.mjs nights human`: a bot plays the nights, the walled battles or free play and prints who won and what killed what; `WARY=1` makes the bot mind its own side before it throws.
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

They need Playwright and Chromium, which are not dependencies of this project: install them yourself, and set `PLAYWRIGHT` (path of its `index.mjs`) and `CHROME` (path of the browser) if they are not found. `VIEW=480x270` makes the window smaller and the run faster.

From the source:

- `dev-stage.mjs row='s=lineup&q=low'`: pictures of staged scenes in the real renderer. The scenes are listed in `pages/stage.js` and `pages/stage/`.
- `dev-textures.mjs lit=`: pictures of the materials on tiles.
- `dev-map.mjs 3 metro`: generated maps seen from above.
- `dev-ui.mjs hudmap settings`: pictures of the menus and the HUD.
- `dev-audio.mjs events shot`: renders the sounds offline and measures loudness, clipping and voices.
- `layout.mjs`: opens the menus and the HUD at seven window sizes and looks for squeezed or overflowing text.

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
