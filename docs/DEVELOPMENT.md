# Development

The game uses strict TypeScript modules, three.js for rendering and ink for the story. esbuild packs everything into one HTML file. How the parts fit together is in [ARCHITECTURE.md](ARCHITECTURE.md), what was measured and what must not change in [HANDOVER.md](HANDOVER.md), the tests and tools are in [test/README.md](../test/README.md).

## Build and check

Use Node.js 24 or Node.js 22.18+ with native type stripping. The build and tests import the source directly. Use explicit `.ts` extensions and erasable syntax.

```
npm ci
npm run typecheck   # strict TypeScript check, no emitted files
npm run build       # writes dist/index.html; `node build.mjs --min` makes it smaller
npm test            # rules, maps, saves, module layers
npm run headless    # builds, then plays the whole game without a browser
```

`node build.mjs --trial` (with `--min` if you like) writes `dist/trial.html`, a page to try everything on: every night and mode is open from the title, with nothing bought and parts for all there is, and what it stores is kept apart from the game's (`trial.mjs`, `src/config/trial.ts`). The story in it is that of the game.

`node build.mjs --min --record` builds `dist/record.html` with separate trial saves. Opt in before a drop, then download the JSON after the battle, on restart or on return to the title. Each input row represents one fixed step, numbered from 1. The log includes the loadout and seed, aim samples, combat events and convoy positions. A shot counts once if any pellet touches an enemy, including armour. Optional silent WebM captures only the 3D canvas and stops at 384 MiB. Closing the tab discards unsaved data.

`play/ashen-night.html` is the build people download. To refresh it: `node build.mjs --min && cp dist/index.html play/ashen-night.html`. Do that once per version, since every copy stays in the history.

Work happens on the `next` branch. `main` gets one commit per version, with the version raised in `package.json` and `src/config/game.ts` and the download refreshed.

Every copy of the game in circulation reads `package.json` on `main` when it starts and says on its title that a newer version is out, with a link to the page in `play/` (`src/config/project.ts`, `src/app/release.ts`). So the version goes up on `main` only together with the refreshed download, and the file keeps its place and its `version`.

## Jump straight in

Add these to the address of the page. They work even for modes that are still locked.

- `?night=3`: a night of the story by its id, 1 to 7: 4 is the dam, the third night, and 3 the valley, the fourth. The story goes on from there and is stored in place of the one that was begun
- `?skirmish=township:rain:night&seed=3`: free play on a given map (`biome:weather:time:size`, the ids are in `src/config/world/catalog.ts`, sizes are `small`, `medium` and `large`)
- `?debug`: logs shader errors, loads slower

`window.__ashen` in the console gives access to the running game. Settings has a performance display and a button that copies the numbers.

**Performance check** is offered once per browser storage area and can be repeated under Settings → Display. Each candidate renders a fresh, silent copy of the last stand behind an opaque panel, from just before the fleet appears through the first shock front. The director controls the fleet and reinforcement drops. The benchmark stages the opening ranks and scripts the player's calls. Keep the window at the intended play size. Each run measures about 22 seconds of battle at the same native resolution used during play. Map loading, shader preparation, the first second of play and time in a hidden tab are excluded. A paused mission rebuilds its own scene after the check.

The first run uses medium quality at ×1.0 population. An average of at least 54 FPS qualifies a setting for the 60 FPS target. The slowest four seconds are shown for reference only. If medium qualifies, the game tries high at the same population. Otherwise average simulation, CPU drawing and available GPU timings guide which setting to lower first. Each change gets a new run. If no run qualifies, the game recommends the highest measured average. Only accepting the recommendation changes settings.

For a slower CPU, use Chrome DevTools → Performance → Capture settings → CPU. This leaves GPU speed unchanged. To repeat the first prompt without losing a save, remove only `ashen-night-benchmark-offered` from local storage and reload. The trial uses its own key.

Compare presets at the same population and viewport. Every preset renders at 100% of the canvas size in physical pixels, including the browser’s device pixel ratio. Frame time never changes the resolution. Low combines tone mapping and colour grading in one pass. Medium retains bloom and nearby shadows, refreshing its shadow map once per simulation tick. High adds 4× MSAA, ambient occlusion, light shafts and full-rate shadows. The display refresh rate and CPU work can limit the FPS gain from reducing GPU load.

## Changing numbers

Every number of the game is in `src/config/`. Change it and build again.

| What | File | Name |
|---|---|---|
| Enemy health, armour, speed, attacks | `combat/enemies.ts` | `ENEMIES.<enemy>` |
| How near the player has to be to draw a machine, and who else it goes for | `combat/enemies.ts` | `ENEMY_AI.sight` and `near`, `sight` of one type; the rule is in `src/sim/quarry.ts` |
| Most enemies alive at once | `combat/enemies.ts` | `ENEMY_AI.maxAlive` (from about 3,500 on, raise `capacity.mite` in `presentation/visuals.ts` too) |
| Spawn budgets and [formation rules](SPAWN-PLAN.md) | `combat/swarm.ts`, `game.ts` | `CROWDS`, `HIVES.out`, `DIFFICULTY.mites` |
| How many come each night | `missions/campaign.ts` | `MISSIONS[1]` to `[7]`: `phases`, `pack`, `events` |
| Night 1, the fortress: what comes, what wears the wall down, its guns | `missions/campaign.ts`, `missions/rampart.ts`, `missions/defence.ts` | `MISSIONS[1].flood`, `RAMPART.wear`, `RAMPART.cutters`, `DEFENCE.turrets.siege` |
| Night 2, the power complex: how much its outer wall takes, how soon the works are done, its crews | `missions/works.ts` | `WORKS` (by difficulty) |
| Where no strike may fall, and how much of one may lie over it | `missions/ward.ts` | `WARD.share` |
| People one can lose: how fast they run, when they take fright, who freezes, trips or hides | `missions/ward.ts` | `PEOPLE` |
| Night 5, the convoy | `missions/convoy.ts` | `CONVOY.stages` |
| Night 7: its stages, its rings, the fleet and the ark | `missions/finale.ts`, `fleet/ark.ts` | `FINALE`, `RINGS`, `ARMADA`, `ARK` |
| The crowd on the horizon and the giants that walk in | `missions/tide.ts` | `TIDE` |
| Squads that replace fallen ones in a siege | `combat/allies.ts`, `missions/campaign.ts`, `missions/breach.ts` | `RESERVES`, `relief`, `BREACH.squads` |
| The last assault | `missions/campaign.ts`, `combat/swarm.ts` | `horde.budget`, `HORDE` |
| Free play | `missions/endless.ts` | `ENDLESS` |
| Nights 4 and 6: the dam's three lines and the breakthrough | `missions/defence.ts`, `missions/breach.ts`, `missions/campaign.ts` | `DEFENCE`, `BREACH`, `MISSIONS.defence`, `MISSIONS.breach` |
| The giant: when it comes, how far off it shows, its strikes | `combat/giant.ts` | `GIANT`; its health is `ENEMIES.massif`, the same on every night |
| Difficulty levels | `game.ts` | `DIFFICULTY` |
| Enemy bases | `combat/swarm.ts` | `BASES.sizes` |
| The player | `game.ts` | `PLAYER`; the most one hit may take is in `FAIRNESS` |
| Main guns | `combat/weapons.ts` | `WEAPONS` |
| Strikes and turrets | `combat/strikes.ts` | `STRIKES`, upgrades in `STRIKE_GROWTH` and `STRIKE_LEVELS` |
| The ship: its size, its guns, how far they reach and how fast it swings | `fleet/ship.ts` | `SHIP.scale`, `SHIP.guns`, `SHIP.swing` |
| Most allies alive at once | `combat/allies.ts` | `ALLY_AI.maxAlive`; called squads `ALLY_AI.called` |
| Allies, town guns | `combat/allies.ts`, `missions/emplacements.ts` | `ALLIES`, `MISSION_ALLIES`, `GUN`, `EMPLACEMENTS` |
| The building of night 2: its health, barricades and guns | `game.ts`, `missions/emplacements.ts`, `world/maps.ts` | `STRUCTURES`, `STRONGPOINT`, `OBSTACLE_TUNING.wall.styles.barricade` |
| Prices and rewards | `economy.ts`, `missions/campaign.ts`, `combat/enemies.ts`, `missions/sides.ts` | `UPGRADES`, `KILL_PAY`, `cost`, `reward`, `salvage` |
| Colours, light, effects, sound | `presentation/visuals.ts`, `presentation/render.ts`, `presentation/fx.ts`, `presentation/audio.ts` | |
| Colours of the strikes | `STRIKE_COLORS` in `combat/strikes.ts` | the hue says what a strike does; look at them with `node test/dev-strikes.mjs` |
| Echo's song on the last night | `missions/lullaby.ts`; `SOUND.song`, `RENDER.atmosphere.hush` | watch it with `node test/dev-song.mjs` |

Good to know:

- Armour is a level. A weapon whose `ap` is above the target's `armor` does full damage, an equal one does 65 %, a lower one bounces off. An aimed hit on a weak spot meets the armour there and does double damage, whoever fires. There are no other multipliers by enemy or by weapon: to make something tougher or stronger, change its health, `armor`, `ap` or damage.
- The smallest machine (`mite`) should die to one round of the starting gun on every difficulty. The size of the crowds depends on it.
- Numbers inside descriptions do not follow the config, but for `orders.ts`, which reads them. Fix the text in `src/text/` as well.

## Changing colors and type

Edit the relevant values in `src/theme/` and rebuild. Lightness is a fraction, chroma is nonnegative and hue is an angle in degrees. For example, `effects.ts` defines `tuskRed` and `config/presentation/visuals.ts` assigns it to the charger. Changing that assignment leaves other units alone.

| Source | Use |
| --- | --- |
| `color.ts` | Shared HUD pigments, CSS output and sRGB conversion |
| `interface.ts` | Semantic colors for the page, menus and HUD |
| `typography.ts` | Embedded font stacks, weights, size roles and Canvas fonts |
| `canvas.ts` | Radar, map, compass and frame colors |
| `materials.ts` | Packed colors for lights, props, surfaces and sky |
| `effects.ts` | Hex colors for units, strikes and VFX, plus backdrop and texture colors |

The shared bundle step inlines CSS at `/*THEME*/`. Only CSS consumes `oklch()` strings directly. Palette modules export plain data so the browser bundle can use precomputed constants. Keep dynamic opacity and lighting calculations in their consumers. Run `node --test test/theme.test.mjs test/font.test.mjs` after editing and use the layout check for every language.

## Changing or adding text

Everything the player reads is in `src/text/ko/`, `src/text/en/` and `src/text/ja/`: `world.ts` (names of things), `hud.ts`, `screens.ts`, `orders.ts` (what the loading screen tells of a mission), `radio.ts` and `story.ink`.

1. Add the same key to every language. A text with a value in it is a function in all of them: `wave: (n) => ...`.
2. Read it where it is shown, as `T.hud.events.wave(3)`, with `T` from `src/text/index.ts`. Not at the top of a file: the language can change later.
3. A new enemy, strike or weapon gets its name and `desc` in `world.ts` under its id. The config finds them there, so `STRIKES.napalm.name` works.
4. In `story.ink`, lines, choices, knots and tags stay in the same order in every language, or saves would not fit.
5. Japanese has fixed voices, names and terms: [JAPANESE.md](JAPANESE.md).

The page carries its own fonts (`src/ui/fonts/`): a part of Pretendard for everything, and the letters of the title from Noto Serif KR for the title on the start screen. When a text needs a character that is in neither, `test/font.test.mjs` names it and `src/ui/fonts/subset.py` makes them anew. Kana and kanji stand in two files of their own, parts of Pretendard JP and Noto Serif JP, with only the characters in use: a new kanji nearly always needs `subset.py --ja`.

The build stops and names the text when one language lacks something. Keep texts short: they have to fit the HUD in every language. Never save a text or use one as a key.

Try a language without a browser: `GAME_LANGUAGE=en node test/dev-headless.mjs night1`.

## Saves

Progress lives in the browser's localStorage, under `GAME.saveKey`. Nothing converts a save of another format. After a change to strike ids, upgrades, ink variables, knot names or what a night means, give the key the next number: old saves are then not seen, and a new game begins. Words of the story may change without that: `src/story/resume.ts` picks such a save up at its night.
