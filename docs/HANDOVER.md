# Handover, version 0.20.0

For whoever takes the code over to make it faster and move it to TypeScript. [ARCHITECTURE.md](ARCHITECTURE.md) says how the parts fit together, [DEVELOPMENT.md](DEVELOPMENT.md) how to build and where each number is, [test/README.md](../test/README.md) what the tools do. This file says what is new, what was measured, what is only believed, and what must stay as it is.

## Start

Node.js 22 or later.

```
npm ci
npm test                 # 837 tests, about 2 minutes on 4 cores
node build.mjs --min     # dist/index.html, 3.7 MB, one file
node test/dev-headless.mjs                         # the built game on a stand-in browser; plays every night and mode
node test/dev-headless.mjs campaign-a campaign-b   # the whole story in one visit, once for each place of the second night, 5 to 7 minutes each
```

`dev-headless.mjs` builds the source by itself unless `PAGE=` names a page. Run it before and after every larger change.

A test of time slices in `units.test.mjs` ("short slices") can fail while the machine is busy. Run it alone before you believe it.

## New since 0.19.10

| What | Where |
|---|---|
| The tide: up to 40,000 machines on their way in, each at a place that follows from a clock. Near the town or the player one becomes a real enemy at the same spot | `sim/tide.js`, `sim/combat/tidal.js`, `render/tide.js`, `config/tide.js` |
| High ground over a plain, for nights 1 and 7 | `core/plateau.js`, `special.plateau` in `config/worldgen.js` |
| The fortress: whole on night 1, where its outer wall is worn down piece by piece and the fight goes back to a shelter before the town, and wrecked on night 7. The top of the whole wall is ground one walks on | `config/rampart.js`, `sim/director/rampart.js`, `sim/terrain/crown.js` |
| What wears the outer wall down: the colossi's beams, chargers, bombers, the crowd's teeth and the player's own strikes. Nothing falls by the clock; armour comes off where it was hit | `sim/director/wallwear.js`, `sim/director/cutters.js`, `RAMPART.wear`, `RAMPART.cutters`, `render/props/wallscars.js` |
| Dawn on night 1: half of the tide still comes, the rest turns back over the horizon | `turnBack` in `sim/tide.js`, `presses` in `missions.js` |
| The settlement inside the fortress, whose people leave by bus | `config/quarters.js`, `sim/worldgen/quarters.js`, `sim/director/evacuation.js` |
| Great guns on its walls that fire by themselves over their front, at a giant first, otherwise rather at what is large, thick and far off (`favours`), at giants from as far off as they reach, silent until the first of these is that near or, on night 1, until the order comes (`RAMPART.calls`). When their line is given up they go on alone | `sim/siegeguns.js`, `sim/director/mounts.js`, `DEFENCE.turrets.siege` |
| Plates around every mounted gun: they are hurt, come off, then the gun smokes, burns and is a wreck. What night 1 cost stands patched on night 7 (ink `guns_lost`, `mods.gunsLost`) | `sim/combat/plates.js`, `RAMPART.patched`, `render/units/mounts.js`, `render/models/mounts.js`, `render/effects/mounts.js`, `VISUALS.sentries`, `FX.mounts` |
| Whom a giant's beams, barrages and volleys are for: guns, gates, allies, walls and now and then the player | `sim/enemies/marks.js`, `ENEMY_AI.marks` |
| A giant's beam is one straight ray that ends at the first thing it meets. Its foot runs along the marked line, or comes after the player, and only what it touches is hurt; a gate, a wall or a great gun it was aimed at holds it there | `sim/enemies/beams.js`, `beamPass`, `beamRun` in `ENEMY_AI` |
| What they do not get through | `sim/terrain/cover.js`, `ENEMY_AI.cover` |
| Where the giants walk and stand: on the floor of a valley, never on rock; one before a gate and the others in rows behind it; they go for the player once near or hurt by them, else for the gate. No more than two or three at once anywhere but on the last night: the nights are hard by the mass of small ones | `sim/nav/wide.js`, `NAV.wide`, `sim/enemies/stands.js`, `ENEMY_AI.stands`, `bosses` and `events` in `missions.js` |
| Whoever lives through the breakthrough comes down again at the start of the last night, in the village behind the walls and the big ones first; with fewer than 44 back the ship fills up to that, and sends a tank where none came back. Nobody comes after that: the player's side only dwindles until the fleet (ink `tanks_left`, `walkers_left`, `launchers_left`, `troopers_left`; `mods.returned`) | `sim/director/returned.js`, `core/reserve.js`, `FINALE.returned` |
| On the last night nobody of the player's side goes with them: all but the crews at the guns take places along the line, spread over all of it, the tanks where they see far out, and stay there until they fall, giving ground a little where something is on top of them. Whatever comes within some 90 m they fight as they see fit, no farther than 9 m before their places | `sim/director/stands.js`, `FINALE.stands`, `ALLY_AI.stepOut.stand` |
| The last night in stages, one line and nothing behind it, giants that walk in from the horizon | `config/finale.js`, `sim/director/finale.js`, `TIDE.giants` |
| The fleet and the ark: they jump in, planes and rail guns save the player, the one beacon sets off shells and ark, they strike band before band, the rail guns with the volley of the player's own every 10 s, shells and planes at the giants above all. From dawn on nobody new sets out; the fleet sweeps up all who are left, then the night is won and the carrier comes (`sweeps`) | `sim/fleet.js`, `sim/fleet/`, `core/fleet.js`, `core/fleetplanes.js`, `core/ark.js`, `render/sky/ark.js`, `ARMADA`, `config/ark.js` |
| Echo's song on the last night: the whole swarm hardly moves and listens, then comes on as before until the fleet is called | `sim/director/lullaby.js`, `sim/enemies/trance.js`, `config/lullaby.js`, `render/sky/hush.js`, `src/audio/files/echo-song.mp3` |
| The city behind the story's nights | `core/capital.js`, `render/sky/capital/`, `config/capital.js` |
| Two places for night 2, a valley with flood doors for mission 4 (the third night), a longer convoy on night 5, an open pit with a roof on night 6 | `config/outskirts.js`, `config/valley.js`, `config/convoy.js`, `sim/roof.js`, `PIT_SITE` |
| Mission 3 in a narrow canyon under closed ash: the drop through it, nests in three grades, a carpet of growth, calls for help from one house that has to be looked into once the last nest has fallen | `config/canyon.js`, `config/ashpall.js`, `config/nests.js`, `sim/director/nests.js`, `sim/combat/scutes.js`, `render/sky/ashpall.js` |
| The power complex of night 2 as a building site: an outer wall of scrap to hold, crews at work inside, who run when it breaks | `config/works.js`, `sim/director/works.js`, `sim/worldgen/works.js`, `render/props/works.js`, `render/props/worksite.js` |
| Where no strike may fall (its cores all night, the rest until the outer line breaks), and the people one can lose | `sim/ward.js`, `sim/people.js`, `config/ward.js` |
| One rule for whom the swarm goes for, on every night: the player in its sight (280 m), unless somebody else of the player's side is within 50 m of the machine and nearer; beyond it the nearest ally, turret, gate or carrier. The giants (colossus 200 m, massif 1 km) and what is rooted keep a sight of their own. Whoever the player shoots at turns on them, with its neighbours. Whoever stands right in its way comes first | `sim/quarry.js`, `sim/enemies/senses.js`, `sim/grudge.js`, `ENEMY_AI.sight`, `near`, `grudge` |
| Whoever has bitten or shot at something of the player's side, or at a wall that bars its way, stays with it until it is gone, 8 s have passed without a bite, or the player is within 20 m (30 m for those who strike from afar) and no wall lies between. Whoever is after the player so lets go beyond 60 m. The others change whom they go for only for somebody less than half as far | `sim/grip.js`, `ENEMY_AI.grip`, `ENEMY_AI.swap` |
| Nobody mends anything in the field: gates, walls, the shelter, the station, the plant and the carriers keep what harm they took until dawn. Only energy shields recover by themselves, and a supply station repairs whoever stands in it | `sim/director/care.js`, `sim/director/works.js` |
| The outer wall of the power complex goes sooner the more press from behind on those who bite it | `WORKS.press`, `sim/director/holdout.js` |
| On mission 3 the ship sends a squad and two gun turrets down with the player by itself | `sim/director/landing.js`, `LANDING` in `config/nests.js`, `landing` of the mission |
| A nest or base that is hit swells for a second and pours out a pack after the player. Then it rests for a while, each for itself (`rest` of its pack); one whose shield burst or half of which is gone goes once more without a hit. A crowd sleeps around every nest of the canyon. Thorns and mortars aim at where one walks to | `sim/director/hives.js`, `HIVES`, `burst.lead`, `leads` |
| The horde: 1000 out of each of two places (one on story), and as many as die come after them until all are spent | `sim/director/horde.js`, `HORDE`, `DIFFICULTY.mouths` |
| A second flow field, toward everything of the player's side | `sim/nav.js` `toOurs` |
| The player's own strikes hurt their own side in full. What ground a strike marks, how a blast thins out, whom of ours it would hit and whether anything stands in its way are each asked in one place | `sim/marks.js`, `core/falloff.js`, `sim/underfire.js`, `sim/combat/ownfire.js`, `sim/reach.js`, `sim/places.js`, `sim/prey.js`, `sim/planes.js` |
| Every energy dome, the player's and the swarm's, is worn and recovers by one rule and is gone for good once it is broken; one stands over each gate of night 6 and its furnaces and has to be shot down first | `sim/domehull.js`, `sim/shields.js`, `sim/director/breach.js`, `render/effects/energydome.js`, `render/effects/gatedomes.js` |
| The station from orbit is a stronghold under a dome that the swarm has to break; one EMP in place of three strikes that slowed | `sim/domes.js`, `sim/overcharge.js`, `render/effects/stationdome.js` |
| Night 5: a road shut by heaps, bases beside it that feed the crowds, carriers that follow the player and get out of the way of strikes | `sim/director/convoy/`, `sim/director/flight.js`, `config/convoy.js` |
| Doors at the dam that come down behind whoever falls back, a pilot who is thrown out and leaps | `sim/director/defence.js`, `sim/player/slope.js`, `DEFENCE.fallBack` |
| The fall from the ship and the ride home on every night, through clouds that stay over the battle | `core/opening.js`, `sim/director/lift.js`, `render/sky/clouddeck.js` |
| Squads in reserve during sieges but at the dam, where one comes down behind the next line for each that is lost (`fresh` in MISSIONS): three, seven in the breakthrough (five on hard); one comes for each squad's worth that falls, one is ready again every 40 s, in the breakthrough every 30 s, where it brings up to two tanks along, out of a stock of four (one more every 60 s), while fewer than three stand, from the second broken wall on five | `sim/director/relief.js`, `RESERVES` |
| Where the breakthrough's squads and tanks come down: at a camp of the foremost line that the swarm has not taken back, drawn from those it has; never behind the first wall | `sim/director/camps.js`, `BREACH.hold` |
| The squads that push by themselves in the breakthrough: four at once, five with the first open gate; and the three that the player may call, on every night | `BREACH.squads`, `ALLY_AI.called`, `sim/squad/room.js` |

## Where the time goes

**Measured, in Node on a shared 4-core cloud machine.** Good for comparing before and after on one machine, not as frame times of a player.

The simulation alone, played by the bot, ms a step (a step is 1/60 s):

| Night | Mean | 95% under | Worst |
|---|---|---|---|
| 1 | 2.0 | 7.2 | 45 |
| 2 | 2.3 | 7.1 | 30 |
| 3 | 0.6 | 1.1 | 16 |
| 4 | 1.4 | 4.8 | 37 |
| 5 | 1.3 | 2.2 | 28 |
| 6 | 1.6 | 3.2 | 20 |
| 7 | 2.6 | 4.4 | 22 |

Two or three runs shared the machine, so the worst steps are partly its noise. Nobody has looked at each of them.

The whole frame on the stand-in browser (`dev-headless.mjs crowd`). WebGL is a stand-in too: its own cost is in `render`, and the graphics card's is in nothing.

| Scene | Frame | Sim | Render | UI | Draws | Instances | Triangles |
|---|---|---|---|---|---|---|---|
| Night 1, 592 enemies | 8.0 ms | 1.3 | 5.6 | 0.5 | 299 | 40,700 | 2.1 M |
| Night 1, 1,937 enemies, an older state, as the two rows below | 14.1 ms | 3.4 | 9.1 | 0.8 | 284 | 44,500 | 3.4 M |
| Night 7 after 118 s, 1,906 enemies and 12,000 in the tide | 15.8 ms | 4.5 | 10.1 | 1.0 | 430 | 62,000 | 4.0 M |
| Night 7 after 268 s, 1,940 enemies and 14,600 in the tide, other tests running beside it for a part | 22.5 ms | 5.9 | 15.7 | 1.1 | 422 | 58,900 | 4.4 M |

The night 7 rows come from a changed copy of that scenario (`?night=7`, the player unhurt, no crowd added). They are over the 16.7 ms of 60 frames a second or close to it, so the last night is the one to watch.

**Never measured:** anything on a real graphics card in this version. No frame rate, no fill rate, no memory, no shader compile times, no loading time in a real browser. The fleet's bombardment at the end of night 7 was not measured apart from the rest.

**Where to look first (believed, not proven):**
- `render` is about two thirds of the processor's time in every row. Profile it in a real browser first, since the stand-in distorts it.
- The two flow fields grow by up to `NAV.cellsPerStep` cells each in one step, and both start over when obstacles break.
- `nearestOfOurs` looks through every ally, turret, gate and carrier for each enemy that chooses anew (every 1.5 to 3 s). `standInTheWay` asks the grid around each of them in every step.
- The glow and smoke of the bombardment and of the city's haze are overdraw. Only a real card can tell what they cost.

## What must not change

- **One HTML file.** `dist/index.html` runs from the disk, without a server and without a network. It asks for one thing only, whether a newer version is out (`src/app/release.js`), and says nothing when there is no answer.
- **The same seed gives the same fight.** `sim/` uses `world.rng` and never `Math.random`, no clock and no DOM. A call more or less to `world.rng`, or another order of the lists it walks, changes every fight after it. Many tests fix a seed and count on it. If that has to break, do it alone in one commit and look at the tests that move.
- **A fixed step.** `GAME.fixedDt` is 1/60 s. Drawing never decides anything.
- **Saves, but for a new key.** Strike ids, upgrades, ink variables and knot names are in them. Whoever changes one raises the number in `GAME.saveKey` (`ashen-night-save-v3`), and older saves are not seen any more; nothing converts them. Words may change without that: `reading.test.mjs` goes on from every night with another text, and `dev-headless.mjs save-pending save-won` plays on from two.
- **The layers.** `test/structure.test.mjs` reads the imports and holds the order in ARCHITECTURE.md. It understands `.js` files and relative imports only, so teach it `.ts` first.
- **Texts.** Korean and English have the same keys, and the ink files the same order of choices. The build checks both.
- **Nothing new in a fight, nothing waits for the graphics card.** See Performance in ARCHITECTURE.md. No visual setting is to be lowered for speed.

For TypeScript: esbuild takes `.ts` as it is, so files can move one at a time. The tests import source files directly in Node and name them with `.js`, so either the names or the way they are run has to follow. The shapes worth typing first are in ARCHITECTURE.md: the world, the events, the map. An event's payload must never have a field called `type`.

## Known rough spots

- **Difficulty is not judged by a person.** Normal is what counts; hard is meant to be really hard. The bot of middling aim, careful with its own strikes, with the upgrades one can afford by then, won all 21 of its last runs on normal (three of each night). They took it 4:42 to 5:27 on night 1, 4:15 on night 2, 16 to 18 minutes at the dam (that bot leaves the massif alone until it is close by), 8:43 to 10:00 in the canyon, 6:00 to 8:05 with the convoy, 11 to 16 minutes in the pit and about 9 on the last night. Before the station had its dome it won 21 of 24.
- On easy it won every night, on hard nights 2, 5 and 7 of one run each; it lost nights 1, 3, 4 and 6 there.
- `dev-balance.mjs` may print `running` for a night that is won: the bot walks straight at the carrier that takes it home and stops at whatever is in the way.
- The sound was mixed by measured loudness, not by ear in play.
- Pictures were checked in a software renderer that leaves out some smoke and halos.
- `sentry` is a turret, `truck` a carrier, `colossus` and `massif` the giants: more such names are under Words in ARCHITECTURE.md.

## Left for later

- **Speed.** `rampart.js` looks at every machine each step where the grid could be asked. `tideAt` and `thickest` walk 40,000 places a look; a coarse count would do. `board()` in `exodus.js` walks all residents up to three times a step. Crowds upload their whole buffers every frame (`prefixUploader`).
- **Files that want to be two:** `sim/calls.js`, `render/props/newfield.js`, `render/effects/arkblast.js`, `render/sky/ark.js`, `ui/mapview.js`, `config/ui.js`.
- **What two places do:** `sim/people.js` and `sim/residents.js`; a point beside and behind another on a ring, in five generators; `strideIn` in `giant.js` and `ways.js`; the road helpers of `flight.js` and `sim/director/convoy/road.js`.
- **Tests that are missing:** the same seed and the same fight, by a hash; unused imports; names in the docs.
- `?night=N` writes over the real save.

## Easier or harder

All in `src/config/`. Difficulty levels multiply these (`DIFFICULTY` in `game.js`): health, damage and numbers of the swarm; `mites` is the one number for who comes: the share of the points of every crowd that the mites get (0.8, 0.7, 0.6), while all others buy themselves in with the rest (`CROWDS` in `swarm.js`, `special` of a night in `missions.js`, `sim/kinds.js`), and a crowd is worth the same whatever it is. The player never waits longer for anything. Mechs in reserve are the same number on every night: 10, 7, 5.

| Night | Turn this | Now |
|---|---|---|
| All | `ENEMY_AI.sight`: smaller leaves the player alone more; `near`: larger has them go for allies more | 2800, 500 |
| Nests, bases | `HIVES.out`: how many pour out and how often; `HIVES.guard` | |
| All with a horde | `HORDE.each`, `deep` (how many at once), `horde.count` | 1000, 1.5 |
| 1, 4, 6, 7 | `RESERVES.charges`, `RESERVES.refill` in `allies.js` | 3 (`BREACH.squads` on night 6: 7, hard 5), 40 s (30 s) |
| 1, 4 | the squad that comes: `relief` in `missions.js` | 8 and 9 machines |
| 6 | `BREACH.squads`: how many squads push at once by the gates that are open, and what is in one | 4, then 5; 22 machines |
| 6 | `BREACH.tankAtStart`, `tanks` of a camp, `BREACH.squads.tanks`: tanks at the start, at the gates of a wall, and how many are kept standing by the walls that are broken, and the stock they come from | 2; 1, last wall 2; 3, then 5; 4, one more every 60 s |
| 6 | `ALLIES.tank`: `wide`, `through`, `skims`, `carries`: a tank's shell goes on through whoever it meets, over the ground, until a giant, a piece of a base or a steep slope stops it | 13 (the piercing gun's); 900 beyond its mark; some 20 bodies a shell into a pack of chargers |
| 6 | `ALLIES.*.keeps`, `ALLY_AI.give`: how far each kind stays from a giant in the breakthrough, and how a company that is pushed gives ground | troopers 300, launchers 600, walkers 450, tanks 700; 120 at a time, 360 at most |
| 6 | `BREACH.roof.fall`: how long a panel cracks before it comes down, and when it is heard to crack again | 7 s and 3 more until it lies; tanks leave earlier (`early`) |
| 6 | `BREACH.sizes.large`: the shield over the last base and what each great furnace takes of it; the radio tells who keeps at it to go for the furnaces (`RADIO_RATE.shieldFed`) | 1 000 000, 30 % |
| All | `ALLY_AI.flee`: how our machines find their way out of danger; the roof, what falls, the player's strikes and a giant's blows come before the swarm's shells (sim/squad/danger.js) | |
| All | `ALLY_AI.called`: squads of the player's that may stand at once | 3 |
| 1 | `MISSIONS[1].flood`: `n` of each send; from 88 s on pushes and waves of flyers follow on one another. The list is taken in its order. `presses` | 8,000 and 5,500 up to the wall, then 1,400 to 2,200 a push, 900 to 1,600 flyers a wave; 0.5 |
| 1 | `RAMPART.turrets.ready`: on which pieces a small gun stands on the first night | 20 in all; 50 on the last: 24 on the inner wall, 16 on the rubble, `RAMPART.wrecked.turrets` 11 on what is left of the outer one, and 12 more in the town |
| 1 | `STRUCTURES.refuge.hp` in `game.js`, `RAMPART.refuge.care.guard`: how soon the shelter falls | 22,000; 1.8 % a second at most |
| 1 | `RAMPART.wear`: what each blow takes of a piece, `hull`; `RAMPART.cutters`: when the colossi set off, how many together (`first`), how many at once after these (`atOnce`), `cut` of one shot. The great guns fell most of them on their way: with 6 at first on normal the wall is cut in nearly every run and the bot wins two of six, with 5 in one of three and it wins five of six. The first piece falls some 120 to 150 s into the night | see there; 104 s; 5, on hard 8; 1 or 2; 0.45 |
| 2 | `WORKS.hp`, `WORKS.press` in `works.js`: when the outer wall of the power complex first breaks, some 140 to 230 s into the night on normal, 95 to 150 s on hard | 52,000, 32,000, 21,000; 0.3 |
| All | `PLAYER.mech.hp`, `PLAYER.pilot.hp`, `PLAYER.recover` in `game.js` | 800, 170, 5 % a second after 3 s |
| 3 | `LANDING` in `nests.js`: what comes down with the player | a squad, two turrets until they fall |
| 2 | `rate` in `phases`, `horde.count` in `missions.js` | |
| 3 | `rate` in `phases`; no horde: it ends in quiet, at the house of the signal (`SIGNAL`) | |
| 4 | `rate` in `phases`, `colossi` (how many at once and in all, how long after a fall the next one comes); `hp` of `DEFENCE.lines` | 9700, 17300, 30200 |
| 4 | `guard` of `DAM` in `defence.js`: share of its hull a door loses to the crowd a second at most. On normal the first door falls after some 155 to 225 s to a good bot, the second after 300 to 530 s, the third after 485 to 795 s, and the last mast holds | 0.0055 |
| 4 | What makes hard harder than its × 1.2: `after` and `most` of `colossi`, the `count` of the chargers from 285 s on (`MISSIONS[4]`), `escort` (`GIANT.when[4]`), each by level. With 15 s in place of 20 the good bot, with two levels and the rail gun, won two of six | 20 s and 7 for 30 and 5; 6 for 3; 1 for 0.25 |
| 5 | `rate` and `assault.count` in `CONVOY.stages` | |
| 6 | `SIEGE` in `missions.js`, a stage per wall and one for the base: `rate`, `assault.count`, the groups of `big`; `surge`: so many on the field, and nothing more sets off until so few are left (the last stage never stops) | 48, 67, 86, 130 a second; 1200/580, 1550/740, 1800/900 |
| 6 | `BREACH.hold`: when the swarm has taken a camp, so that squads and tanks come down a line further back | 40 machines within 350, or a giant; won back after 6 s with 15 at most |
| 7 | `tide.rate` and `mix` of each stage in `FINALE.stages`; `count` and `around` in `GIANT.when[7]`: the great assault; `FINALE.press`: how often colossi and massifs follow it, `atOnce`; `FINALE.line`: the three steps in which the line gives way, row after row of RINGS: the song, the radio's words, the fleet (`from`, `latest`: the least and the most s for each), and when giants fill the horizon (`host`) | 650, then 1600 a second; 2 and 5; 15 and 55 s, 9; see there |
| 6 | `BREACH.colossi`: when the first one comes, then one every so often, how many at once, in which turns; `special` of the mission: how much of a crowd is more than mites | 30 s, 40 s, 3 (2, 4), 2 1 1; after the massifs `late`: 10 s, 25 s, 5 (4, 6), 3 2 2; 1.25 |
| 6 | `BREACH.roof.ahead`: how far the roof juts out before the first wall, so that no strike reaches its shields | 500 |
| 6 | `shield` of `BREACH.lines`: strength of the shield over each gate; `BREACH.furnace`: hull of each of its two furnaces | 15000, 17000, 19000; 10000 |
| 6 | The last base. `BREACH.sizes.large`: `shield.hp`, `takes`: what each great furnace takes of that along, `core.hp`: × `ENEMIES.nest.hp`; `ENEMIES.greatfurnace.hp` | 200000, a quarter each, never mending; 100000; 20000 |
| All | `DOME_HULL` in `strikes.js`: s without a hit until a dome recovers, share of its strength a second; both sides alike | 8, 0.008 |
| All | `STRIKES.resupply.dome.hp`: how long the stronghold holds | 40,000 |
| 1, 7 | `DEFENCE.turrets.siege`: `damage`, `blast`, `every`; `reach`. How hard they make it goes by who comes (`RAMPART.cutters`, `FINALE.press`) | 1000, 600, 6 s (8 when nearly gone, `worn`); 8800 |
| 1, 4, 6, 7 | `ENEMIES.colossus.hp`; `ARMOR.weak` (an aimed hit on what glows); `GIANT.slabs.torn`: level of the massif's shell where a slab broke off | 20000; 2; 4 |
| 7 | `RAMPART.patched.hull` | 0.5 |
| All | `ENEMY_AI.marks`: how often what a giant fires from afar is for the player (`player`), and for whom of the others (`share`); `maul` of `ENEMIES.colossus` and `massif`: what a great gun loses to one | 0.3; gun 0.35, gate 0.35, ally 0.15, wall 0.15 |
| All | `most` of `ENEMIES.colossus` and `massif`: share of full armour that one attack of theirs takes from the player | 0.33, 0.4 |
| 4, 6, 7 | `ENEMIES.massif.hp`, `GIANT.guard` (what all but the player's own guns take of it), `count` in `GIANT.when` | 170000; 0.16 and 0.003 a second; two on night 6 |

The breakthrough that only tests and tools play (`breach`) has the same stages.
