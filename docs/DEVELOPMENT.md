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
| Most enemies alive at once | `enemies.js` | `ENEMY_AI.maxAlive` (from about 2,500 on, raise `capacity.mite` in `visuals.js` too) |
| How many come each night | `missions.js` | `MISSIONS[1]` to `[7]`: `phases`, `pack`, `events` |
| The last assault | `missions.js`, `swarm.js` | `horde.count`, `HORDE` |
| Free play | `endless.js` | `ENDLESS` |
| The two gate modes | `defence.js`, `breach.js`, `missions.js` | `DEFENCE`, `BREACH`, `MISSIONS.defence`, `MISSIONS.breach` |
| Difficulty levels | `game.js` | `DIFFICULTY` |
| Enemy bases | `swarm.js` | `BASES.sizes` |
| The player | `game.js` | `PLAYER`; the most one hit may take is in `FAIRNESS` |
| Main guns | `weapons.js` | `WEAPONS` |
| Strikes and turrets | `strikes.js` | `STRIKES`, upgrades in `STRIKE_GROWTH` and `STRIKE_LEVELS` |
| Allies, town guns | `allies.js`, `emplacements.js` | `ALLIES`, `MISSION_ALLIES`, `GUN`, `EMPLACEMENTS` |
| Prices and rewards | `economy.js`, `missions.js`, `enemies.js`, `sides.js` | `UPGRADES`, `cost`, `reward`, `salvage` |
| Colours, light, effects, sound | `visuals.js`, `render.js`, `fx.js`, `audio.js` | |

Good to know:

- Armour is a level. A weapon whose `ap` is above the target's `armor` does full damage, an equal one does 65 %, a lower one bounces off.
- The smallest machine (`mite`) should die to one round of the starting gun on every difficulty. The size of the crowds depends on it.
- Numbers inside descriptions do not follow the config. Fix the `desc` next to the value as well.

## Saves

Progress lives in the browser's localStorage. Old saves have to keep loading: strike ids, ink variables and knot names stay as they are, and `src/story/resume.js` moves saves from the shorter story to the right night. `test/fixtures/` has two old saves to check against.
