# Development

Plain JavaScript modules, no framework. three.js draws, ink tells the story, esbuild packs it all into one HTML file. How the parts fit together is in [ARCHITECTURE.md](ARCHITECTURE.md), the tests and tools are in [test/README.md](../test/README.md).

## Build and check

Needs a recent Node.js (22 or later).

```
npm ci
npm run build       # writes dist/index.html; `node build.mjs --min` makes it smaller
npm test            # rules, maps, old saves, module layers
npm run headless    # builds, then plays the whole game without a browser
```

`play/ashen-night.html` is the build people download. To refresh it: `node build.mjs --min && cp dist/index.html play/ashen-night.html`. Do that once per version, since every copy stays in the history.

Work happens on the `next` branch. `main` gets one commit per version, with the version raised in `package.json` and `src/config/game.js` and the download refreshed.

## Jump straight in

Add these to the address of the page. They work even for modes that are still locked.

- `?night=3`: a night of the story, 1 to 7
- `?skirmish=township:rain:night&seed=3`: free play on a given map (`biome:weather:time:size`, the ids are in `src/config/catalog.js`, sizes are `small`, `medium` and `large`)
- `?defence`, `?defence=hard`, `?breach`, `?breach=hard`: the two gate modes, `&seed=` works here too
- `?debug`: logs shader errors, loads slower

`window.__ashen` in the console gives access to the running game. Settings has a performance display and a button that copies the numbers.

## Changing numbers

Every number of the game is in `src/config/`. Change it and build again.

| What | File | Name |
|---|---|---|
| Enemy health, armour, speed, attacks | `enemies.js` | `ENEMIES.<enemy>` |
| Most enemies alive at once | `enemies.js` | `ENEMY_AI.maxAlive` (from about 3,500 on, raise `capacity.mite` in `visuals.js` too) |
| How many come each night | `missions.js` | `MISSIONS[1]` to `[7]`: `phases`, `pack`, `events` |
| The last assault | `missions.js`, `swarm.js` | `horde.count`, `HORDE` |
| Free play | `endless.js` | `ENDLESS` |
| The two gate modes | `defence.js`, `breach.js`, `missions.js` | `DEFENCE`, `BREACH`, `MISSIONS.defence`, `MISSIONS.breach` |
| The giant: when it comes, how far off it shows, its strikes | `giant.js` | `GIANT`; its health is `ENEMIES.massif` |
| Difficulty levels | `game.js` | `DIFFICULTY` |
| Enemy bases | `swarm.js` | `BASES.sizes` |
| The player | `game.js` | `PLAYER`; the most one hit may take is in `FAIRNESS` |
| Main guns | `weapons.js` | `WEAPONS` |
| Strikes and turrets | `strikes.js` | `STRIKES`, upgrades in `STRIKE_GROWTH` and `STRIKE_LEVELS` |
| The ship: its size, its guns, how far they reach and how fast it swings | `ship.js` | `SHIP.scale`, `SHIP.guns`, `SHIP.swing` |
| Most allies alive at once | `allies.js` | `ALLY_AI.maxAlive` |
| Allies, town guns | `allies.js`, `emplacements.js` | `ALLIES`, `MISSION_ALLIES`, `GUN`, `EMPLACEMENTS` |
| The building of night 2: its health, barricades and guns | `game.js`, `emplacements.js`, `maps.js` | `STRUCTURES`, `STRONGPOINT`, `OBSTACLE_TUNING.wall.styles.barricade` |
| Prices and rewards | `economy.js`, `missions.js`, `enemies.js`, `sides.js` | `UPGRADES`, `KILL_PAY`, `cost`, `reward`, `salvage` |
| Colours, light, effects, sound | `visuals.js`, `render.js`, `fx.js`, `audio.js` | |
| Colours of the strikes | `STRIKE_COLORS` in `strikes.js` | the hue says what a strike does; look at them with `node test/dev-strikes.mjs` |

Good to know:

- Armour is a level. A weapon whose `ap` is above the target's `armor` does full damage, an equal one does 65 %, a lower one bounces off. An aimed hit on a weak spot meets the armour there and does double damage, whoever fires. There are no other multipliers by enemy or by weapon: to make something tougher or stronger, change its health, `armor`, `ap` or damage.
- The smallest machine (`mite`) should die to one round of the starting gun on every difficulty. The size of the crowds depends on it.
- Numbers inside descriptions do not follow the config. Fix the text in `src/text/` as well.

## Changing or adding text

Everything the player reads is in `src/text/ko/` and `src/text/en/`: `world.js` (names of things), `hud.js`, `screens.js`, `radio.js` and `story.ink`.

1. Add the same key to both languages. A text with a value in it is a function in both: `wave: (n) => ...`.
2. Read it where it is shown, as `T.hud.events.wave(3)`, with `T` from `src/text/index.js`. Not at the top of a file: the language can change later.
3. A new enemy, strike or weapon gets its name and `desc` in `world.js` under its id. The config finds them there, so `STRIKES.napalm.name` works.
4. In `story.ink`, lines, choices, knots and tags stay in the same order in both languages, or saves would not fit.

The build stops and names the text when one language lacks something. Keep texts short: they have to fit the HUD in both languages. Never save a text or use one as a key.

Try a language without a browser: `GAME_LANGUAGE=en node test/dev-headless.mjs night1`.

## Saves

Progress lives in the browser's localStorage. Old saves have to keep loading: strike ids, ink variables and knot names stay as they are, and `src/story/resume.js` moves saves from the shorter story to the right night. `test/fixtures/` has two old saves to check against.
