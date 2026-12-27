# Architecture

A first-person mech shooter in the browser, shipped as one self-contained HTML file (three.js, inkjs, esbuild). The simulation is a
2D ground-plane model in plain JS; the renderer draws it in 3D from the cockpit. This file holds what the parts promise each other.
When it and the code disagree, the code is right and this file needs a fix. How to run things: [DEVELOPMENT.md](DEVELOPMENT.md), [test/README.md](../test/README.md).

## Layers (imports only point downward)
```
config, core    constants; math, rng, step generators, events, performance log
sim, story      the battlefield; the ink story and its consequences (no DOM, no three.js)
render, audio   three.js; Web Audio
ui              DOM HUD and screens
app             start, frame loop, loading, playing a mission, input, the page's language
text            every word the player reads, below all of them
```

- `sim/` runs in Node: no DOM and never `Math.random` (use `world.rng`), so a seed always gives the same map and the same fight.
- `render/`, `audio/` and `ui/` read the world and call read-only helpers of `sim/` (`heightAt`, `surfaceAt`, `lineOfSight`,
  `muzzlePoint`, `dawnAt`…). They never change it, with one exception: the effects empty `world.decals`.
- `text/ko` and `text/en` hold the same tables and the same `story.ink` in two languages; `build.mjs` refuses a word or a choice that only one of them has.
  Read words from `T` when they are shown, never once at import: `setLanguage` swaps the table. Names inside config constants are written there by `worded`.
  Saves and keys hold ids, never words.
- Constants live in `config/`, one file per domain. The simulation (but for `worldgen/`) and the renderer import them through
  `config/index.js`; elsewhere a single file is fine, and what only the UI needs (`config/ui.js`) is not in the index. No tuning in logic.
- No import cycles. `test/structure.test.mjs` checks this list.
- Reuse `core/math.js`, `core/geom.js`, `core/rng.js`, `core/noise.js` before writing a helper.

## Folder map
```
src/text/       index (`T`, setLanguage, worded), ko/ and en/: world (names of things), hud, screens, radio, story.ink
src/config/     game, enemies, swarm, missions, opening, strikes, weapons, abilities, economy, allies, maps (collision, destruction, navigation), worldgen, catalog (shared ids),
                render, props, visuals (units), fx (effects), audio (SOUND), controls (keys, settings), ui, loading
src/core/       math, geom, rng, noise, heap, spatial (grid), events (queue), tasks (step generators), perf (log), storage, unlocks (which modes are open), campaign, arsenal (strikes at their upgrade levels), health (how hurt the player is), ship, opening (the path of the first drop)
src/sim/        world (create, step), player, finds (caches and places walked into), perks (and mechs in reserve), aim, combat, enemies, shields (over large bases), hull (the backs of large machines: what falls on one goes off up there), allies, squad/ (their minds; ranks: the line of battle that followers and companies on the push stand in, giants: keeping clear of what strides, danger: out of and round strikes and telegraphs), calls (strike codes and strikes), salvo (where and when what they drop lands),
                player/ (guns: main guns and rockets; jump), combat/ (armour, bullets, blasts, damage, burning),
                gunnery (the ship swings until its guns bear), sentries (turrets), wing (flying escorts), carriers (transports from the ship that set a heavy machine down), supply (stations, the replacement mech),
                sites (what has to be held), crowd (many climbing out together), salvage (the night's parts), spawn (where machines appear),
                terrain (what others import of terrain/), nav + nav/ (flow field: the ground, the spreading, the ways). `x.js` beside a folder `x/` is its front door: others import only that
src/sim/director/   objectives, packs, assault, garrison (what is dug in around a nest), ambush, bosses, bases, giant, endless, defence, care (of what is held), convoy, sides, picks, extract, storm, dawn, result
src/sim/enemies/    one file per way of fighting; senses (targets), body (states, timers), heavies (nest, colossus, giant)
src/sim/terrain/    obstacles (index and queries), collision, destruction, ground (heights, surfaces), walkable (nav raster, pocket repair)
src/sim/worldgen/   index (pipeline, skirmish recipes), plan, roads, water, heightfield, bases, country (hamlets, farms between the
                recipe's places), setpieces, landmarks, nature, hive (what the swarm grows on its own land)…, settlements/ (one file per type)
src/story/      story (ink runner), reader (lines, choices, tags), consequences (story <-> missions), radio (lines)
src/render/     renderer3d (entry), scenelook (what the map looks like now), projection, camera, lights, look, dawn (night turns to morning: only numbers move), bases (where a swarm base's pieces stand), post, resolution, gpu, warmup, materials, textures, backdrop (menu, 2D)…
                terrain/, sky/, props/ (buildings, plants, vehicles, what the swarm grows, destruction), units/, models/ (swarm/: the bodies of the enemies), effects/ (combat/ and destruction/: one file per group of events), textures/ (generators, painter)
src/audio/      index (entry), engine + engine/ (mixer, room, places, voices, faders, muffle), playback (what plays in a voice), nodes, synth (bank), dsp, samples, worker,
                one file per domain of sounds (creatures/, strikes/ and music/ hold the parts of the large ones)
src/ui/         hud + hud/ (one file per part, events/ for what it does with each event), screens + screens/ (one per screen), loading, mapview, skirmish, perf, dom, page.html
src/app/        main, loading, mission, input, language, replays (nights of a finished story, played again), shortcuts (?night=, ?skirmish=, ?defence, ?breach)
build.mjs, bundle.mjs   build of dist/index.html; the esbuild step shared with the dev pages
test/           rule tests and browser tools: see test/README.md
```

## Words
The same thing has a name in the code and often another on the screen; saved keys keep the older one.
- free play: `skirmish` (its map and options), `endless` (its waves and score), `freeplay` (its screens). 자유 전투
- defence: the three lines of gates. 방어선 사수; stand = line 방어선, site = gate 관문
- giant: enemy `massif`, config `GIANT`, events and sounds `titan…` and `giant…`. 산괴; its strikes: `volley`. It leads night 7; the `colossus` (거상) is its subordinate and comes in numbers
- turret: `sentry`. 포탑; station: strike `resupply`, sim `supply`. 보급 기지
- base: a place of the swarm. 기지; pack: a crowd that travels together. 무리; assault: the large one. 대공세
- main gun: `weapon` (WEAPONS). 주무기; ability: what the mech learns (ABILITIES). 능력; job: what a strike is for (JOBS). 역할
- thorn, mine: what a nest digs in around itself (GARRISON). 가시탑, 불씨 지뢰
- parts: `salvage`. 부품; mech in reserve: `reinforce`. 증원

## Coordinates and units
- Sim: (x, y) on the ground, 1 unit ≈ 10 cm, seconds, one step = `GAME.fixedDt` (1/60 s). three.js: `X = x`, `Z = y`, `Y` = up.
- Angle `a` means direction `(cos a, sin a)` in (x, y). Camera yaw uses the same convention; pitch > 0 looks up. Allies, turrets and escorts carry the `pitch` they last fired at; the drawing raises the part marked `cradle` by it (render/units/shader.js).
- `heightAt(map, x, y)` is the ground. `z` of enemies and enemy shots is height above it; `z` of the player's aimed bullets is absolute.
- Eye heights are `PLAYER.eye` (mech 44, pilot 17), used by sim and camera alike. Mech radius 26, pilot 12.
- The arena is (0..w, 0..h); the height and surface grids reach 1400 beyond it. Slopes inside stay <= 0.35.
- Models scale from `radius` and `height` of `ENEMIES` / `ALLIES`, so a size changed in config changes everywhere.

## World (`sim/world.js`)
`buildWorld(missionId, opts)` is the step generator, `createWorld` the same in one go (tests). `missionId`: 1..7, `'skirmish'`, `'defence'` (three lines of gates to hold; night 4 is a short one) or `'breach'` (three of the swarm's to break through, with bases before each and the giant after the second; night 6 is a lighter one).
opts: `seed, difficulty, loadout, upgrades, weapon, abilities` (ids; all of them when left out), `mods` (story effects), `map` (a ready one), `skirmish` {biome, settlement, size, weather, time}.
`stepWorld(world, input, dt)` advances one step.

```
weapon (row of WEAPONS), abilities (Set of ids), garrisons (dug in around nests, bases and the swarm's gates)
missionId, mission, mods, rng, map, nav, arena {w, h}, diff, time, status 'running'|'won'|'lost', stats, events
player   {mode 'mech'|'pilot'|'dropping', x, y, vx, vy, aim, radius, hp, maxHp, iframes, dashT, dashCd, rocketCd, recall 0..1,
          walk (distance), fireT (s since the last shot), rounds, reload (s left; the main gun's magazine), overcharge (s left), atStation,
          z (feet above the ground), vz, air, perch (what it stands on), jumpT}
enemies  [{id, type, x, y, z, vx, vy, facing, hp, maxHp, dead, flash, stun, state, st,
          burn, burnT, burnDps, burnBy, burnLeaps, burnNext (on fire: combat/burning.js), bare (s left with an opened shell)}]
allies   [{id, type, name, x, y, vx, vy, facing, aim, hp, maxHp, damage (of a round), dead, flash, state, fireT, speed,
          pose 'run'|'walk'|'idle'|'shoot'}]                   all of them machines (ALLIES)
bullets  [{x, y, z?, vx, vy, vz, damage, radius, life, owner, rocket, splash, pierce, through, struck, from, shot}]     z on aimed shots (the player's, turrets', allies')
enemyShots [{x, y, z, vx, vy, vz, damage, radius, life, kind}]
hazards  [{kind 'circle'|'line', x, y, r | x2, y2, w, t, total, damage, source, big?, visualOnly?, active?, dps?, brood?}]       the telegraphs; `active`: s a circle goes on burning once it has landed, `brood`: what climbs out of it
beacons [{id, x, y, tx, ty, landed, timer, delay (all of it, with the wait for the ship's guns), dirX, dirY, pods? [{x, y, after, crew, landed}], points? [[x, y]]}]    strikes, fields [{id, def, x, y, t, pools? [[x, y]]}] (def: row of STRIKES; pools: it burns only around these, one for each canister of napalm that has landed)
sentries [{id, x, y, radius, aim, ammo, maxAmmo, hp, maxHp (Infinity: never runs dry / cannot be hurt), kind 'gun'|'rocket', spin 0..1, firing, kills, town, place, dead, def}]
pickups [{kind 'resupply'|'mech', x, y, life, maxLife, def}]
wings    [{id, def, life, maxLife, up, gone, kills, yaw, x, y, craft: [{id, phase 'arrive'|'hover'|'leave', t, x, y, z (absolute), vx, vy, vz, aim, target, owed, passed, firing}]}]     flying escorts; core/ship.js escortAt draws their way from the hangar and back
ship     {x, y, z, yaw, ports, home, swing {q, v}, goal, then, orders, there}     core/ship.js, sim/gunnery.js
carriers [{type (of the ally it brings), x, y, z (ground), face, mode, t, down}]     core/carrier.js carrierAt gives their way
bigEnemies [enemies too large for one grid cell]     stats.killsBy {player, ally, wing, sentry, strike, env}
dawn     {t, left, quiet} | null     set once nothing new comes: the rest has to fall, no defeat any more, then 'won'; quiet: s since one fell
bases    [{id, size 'small'|'medium'|'large', def (row of BASES.sizes), name, x, y, r, core (enemy 'nest'), furnaces [enemy 'furnace'], lit (how many burn),
          state 'active'|'quiet'|'done', raidT, shield {r, h, ground, hp, maxHp, locked, touchT} | null}]     bonus targets that send packs of their own;
          core.screened: nothing gets through while a furnace burns; shield (`sim/shields.js`): the dome over a large one, shot down first (enemy.sheltered: it stands in one)
barriers [{kind 'gate', hostile true, name, line, x, y, half, radius, hp, maxHp (its furnaces' together), flash, sealed (its line's turn has not come), dead (open), furnaces, lit}]
          the swarm's gates, no `structures`: shots, strikes and the swarm pass, the player's side does not. Each opens by itself; the first of a line breaks it, the others go on holding (`stillShut`, sim/sites.js)
breach   {lines [{name, y, gates [barrier], bases}], index (the line that stands; lines.length: the base lies open), lull (s), base (the large one, of bases), assaultT, bigT, dropT (s to the next assault, big machines, allies)} | null
frontier y | null     nobody on the player's side gets north of it, on the ground or in the air; nothing they call down stands there
packs    {pool, strays, next, left, turn}     the stream saved up for the next pack     giant {state 'waiting'|'coming'|'here'|'gone', t, enemy, volleys, escort, more…} | null     its visits; while 'coming' the enemy and its escort are `abroad`, beyond the border: not among `bosses(world)` yet
boss | null     the one of `bosses(world)` that the music follows: the giant before any other, the next one when it falls; the boss bar shows the one the player fights (`foeOf`, by `foughtAt` of each)     bossNext {attack: time} keeps several bosses from firing at once
structures [{kind, name, x, y, radius, half (gates), hp, maxHp, flash, sealed, walled, care? (how it is held: sim/director/care.js)}]
defence   {stands [{name, sites, heads, rally}], index, phase 'hold'|'fallback', t, total} or null; heads [[x, y]], rally [x, y] or null
trucks   [{x, y, radius, hp, maxHp, state, flash, n}]
sides    [{id, kind, name, x, y, r, state 'active'|'done'|'failed', progress 0..1, t, reward,
          foes (machines inside), contested (too many of them: the progress stands still), holding (the player is inside)}]
extract  {x, y, r, t, total, state 'inbound'|'boarding'|'done'|'failed'} | null          free play
front    angle seen from the player: the side most of the swarm comes from (turns with each assault)
assault  {a, x, y (middle of its line, follows the player), n, phase 'warn'|'pour', t, total, form (ASSAULT or HORDE)} | null
horde    {wave (1 is the mass), of, t (s to the next wave), count, mix} | null     the last assault (director/horde.js), one mass and HORDE.waves after it: no packs, raids or assaults besides it
held     s dawn is late, because a line was being given up while the last assault was due
swarm    × the machines that come (a setting, may change in the middle of a fight): `crowding` and `handful` apply it; each enemy's `worth` is what its kill pays, ×
arsenal  {strike id: its definition at the player's upgrade level}: in a fight, a strike's numbers are read here and not in STRIKES
picks    {options [{id, name, desc}], t} | null     perks {id: level}                     free play
wreck {x, y, t} | null, respawn {x, y, t, total} | null, opening {t (s since it began), rate, yaw} | null, reinforce (count), decals [{x, y, r, enemy?}]
call     {entered [], entryT (s until a part-entered code lapses), ready id | null, loadout [], cooldowns {id: s}}
forEnemiesNear(x, y, r, fn), inArena(x, y, margin)
```
`owner` is who gets the kill: 'player' (guns and rockets), 'ally', 'sentry', 'strike' or 'env'; a turret's own count is `kills`, and `source` is its id.
A beacon stays until its last pod is down. What aircraft fly in to deliver (`jet`) runs ahead from the beacon, along the throw; everything else is centred on it. Those planes leave the ship's hangar as the beacon is thrown and fly back into it (`core/flight.js`, drawn and heard only); right after the opening drop they and the escorts wait until the ship is there (`ship.there`). A salvo's `points` say where every shell lands, from the moment its beacon is down (the same list is on its row in `strikes`), pass after pass (`passes`), and `landsAt(def, n)` when; `passStarts`, `salvoSpan` and `salvoCount` (`sim/salvo.js`) say the rest. Rounds that come packed (`split`) share a carrier, which opens over the point's third and fourth number at `opensAt(def, n)`; each of their passes covers the whole area by itself. `STRIKES[id].friendlyFrac` caps what one shell or pod may take from the player's armour.
The opening drop (`config/opening.js`, its path in `core/opening.js`): the app calls `startOpening` as a mission begins; `player.mode` is `'dropping'` and `world.opening` set until
`dropLand`. The battle and `world.time` stand still meanwhile, so a fight is the same however long the fall was. The camera, the ship (`ctx.env.ship.berth`), effects and sounds
follow `dropAt`; after the landing the ship jumps to its place outside the arena (`shipLeaves`, drawn only: for the simulation it is there all along); the HUD runs unseen. `world.respawn` is the other drop, a new mech after a death, seen from outside.
Armour (`config/armor.js`, `sim/combat/armor.js`): every weapon, blast and strike has a penetration `ap`, every machine a level `ENEMIES[type].armor`. Above goes through, equal does `ARMOR.equal`, below does nothing. Blasts and fields meet the whole shell (`blowShell`), shots the part they hit (`hitFactor`), and where that is (`contactAt`): `plate {arc, band}` with `soft` elsewhere, `weak {band, side 'front'|'back'|'any', armor}`, where an aimed hit that gets through does `ARMOR.weak` times its damage, on every machine and whoever fires. Nothing else changes what a blow does: no exceptions by type, by size or by who deals it. A rocket gives the body it touches its whole blast, at the part it touched, and the others around it the blast. `crit` on events: the player's own hit on a weak spot. No `ap` means it goes through everything. `ap` is not `pierce` (bodies a round flies on through). Shooters who pick their own target ask `getsThrough(ap, e, x, y)` (from where they stand), others `canHurt(ap, e, blast)`, and aim at `softSpot(type)`.
A jump (`sim/player/jump.js`) lifts the player over what is lower than the feet: `resolveObstacles`, `lineOfSight` take that height as `clear`. Ground machines cannot touch a player above them, but climb at one who stands on something (`ENEMY_AI.climbReach`).
Upgrades of strikes: `STRIKE_GROWTH` gives each strike one trait, the one it is picked for; job, `ap` and weakness never grow. Levels are `campaign.strikeLevels`.
The free modes prepare as the story does: their setup is a campaign too (`freeCampaign`, with `FREE_PARTS` to spend), edited on the same screen (`ui/screens/prep.js`). A past night has the same fixed sum (`withFreeParts`) under what was bought for it, and earns nothing (`world.replay`).

What the story's mech can do is data: `world.abilities.has(id)` in the simulation, `hasAbility` / `kitFor` (`core/campaign.js`) in the campaign, never a night number in logic.
Every area attack goes through `addHazard`, which enforces `FAIRNESS.minTelegraph`.

### Input (`emptyInput()`, filled by `app/input.js` once per step)
`mx, my` movement in world space; `ax, ay` point straight ahead; `tx, ty` crosshair on the ground (throws); `yaw, pitch`;
`fire, alt` held; `jump, dash, throwPressed, cancel, extract` pressed this step; `codes ['U'|'D'|'L'|'R']`, the arrows
pressed this step (the arrow keys do nothing else, and entering a code stops neither the legs nor the guns); `pick` 0..2 or -1; `skip` anything at all was pressed (it hurries the opening drop). `mapHeld` is for the HUD only.

## Map (built by `sim/worldgen`, finished by `finalizeMapSteps` in `sim/terrain.js`)
```
seed, biome (BIOMES), name (Korean), arena {w, h}, weather {kind (WEATHER), intensity 0..1, wind [x, y]}, time (TIME_OF_DAY)
height   {x0, y0, cell, cols, rows, data Float32Array}     row-major, value at (x0 + c·cell, y0 + r·cell)
surface  same shape, Uint8Array of SURFACE ids             drives movement, footsteps and looks
water    [{kind 'lake', level, poly, frozen?} | {kind 'river', level, pts, half, frozen?}]
roads    [{kind (ROAD_KINDS), half, pts}]                  bridges [{x, y, rot, len, half, top}]
zones    [{kind (ZONE_KINDS), name, x, y, r}]              caches  [{id, kind (CACHE_KINDS), x, y, taken}]
emplacements [{x, y, aim, place (a settlement's name)}]   the guns around settlements; the night mans them
strongpoint [{x, y, aim}]                                 the guns behind the barricades around the building to hold (mission.defendTarget)
obstacles [{id, kind (OBSTACLE_SHAPES), shape 'circle'|'box', x, y, r | hw, hh, rot, height, blocksShots, hp, maxHp, style?, floors?,
           explosive, gnawed (what it keeps out bites through it), base (ground height of its footprint)}]
decor    [{kind (DECOR_LIST), x, y, rot, scale, len?, style?}]   no collision
rubble   [{kind, style, x, y, rot, r | hw, hh, height}]    appended when an obstacle is destroyed
anchors  {player, allies, structures?, structure?, nests?, road? {y, x0, x1}, bossSpawn?,
          bases [[x, y, size], ...], lines?, core?}         clear, level circles (BASES.sizes[size].r) for the swarm's bases, far from the rest; walls with gates
passes   [{x, y, dx, dy (outward)}]                       mountain passes at the border: roads, rivers and `recipe.valleys`; each goes on as a valley to the horizon, one of them the giant's way
rev      goes up with every destroyed obstacle; nav patches its grid from changesSince(map, cursor, fn)
```
Ids and styles come from `config/catalog.js`. Obstacle ids are stable and never reused. The generator is deterministic per seed, leaves
no walkable pocket sealed off and keeps every anchor clear.

## Events (`world.events.emit(name, data)`)
`app/mission.js` drains the queue after every step and hands each event to renderer, audio and HUD. The name is stored in `ev.type`,
so a payload must never have a field called `type` (hence `enemy`, `allyType`, `kind`). Add fields freely, do not rename.

- Player: `shot{x,y,mode,side}` (side: 1 right barrel, -1 left, 0 the sidearm) `reload{x,y,gun}` (the last shot of a magazine) `reloaded{x,y,gun}` `rocketSalvo{x,y,count}` `dash{x,y,mode}` `jump{x,y,mode,height}` `land{x,y,mode,height,impact,surface,material}` `shove{x,y,enemy,blocked}`
  `footstep{x,y,mode,surface,material,height}` `hurt{amount,frac,x,y,friendly,fromX,fromY}` `eject` `embark` `pilotDown` `reinforce{x,y,left}` `reinforceGain{left,n}` `dropRelease{x,y}` `dropBrake{x,y}` `dropLand{x,y,mode,surface}` (the opening drop) `resupplied{x,y}` (stepping into a station) `supplyEnd{x,y,r}`
- Hits: `hit{x,y,z,owner,enemy,crit,part,bounce,rocket? | wall | ground}` `kill{x,y,id,enemy,radius,owner,crit,source,kx,ky (the knock it died of),burning}` `explosion{x,y,radius,big,source,owner,lift (height above the ground it goes off at: on a base's shield, on a large machine, where a rocket touched; for the eye only, what it does is the same)}`
  `impact{x,y,r,source,lift}`
- Codes and strikes: `codeKey{dir,step}` `codeOk{id}` `codeFail` `codeCancel` `throw{id,x,y,tx,ty,dirX,dirY,flight,late}` (where its beacon will land, in `flight` s; late: s its strike has to wait for the ship) `beacon{id,x,y,dirX,dirY,delay,flight}` `pod{id,x,y,big}`
  `field{id,x,y}` `fieldEnd` `jet{id,pass,x0,y0,x1,y1,dur,lead}` (one for each pass: the way of the middle of its planes, `rowRuns` in `sim/salvo.js` has theirs) `strafe{id,x,y,lift}` `rail{id,x,y}` `emp{id,x,y,r}` `shieldUp{id,x,y,r}` `shieldHit` `sentryShot{id,x,y,aim,kind,spin,town}` `wingUp{id,name,count}` `wingShot{id,x,y,z,aim}` `wingLeave{id,name,kills}` `sentryEnd{x,y,name,kind,kills,town,place,cause 'spent'|'lost'|'replaced'|'left'}`
- Enemies: `spawn{x,y,enemy}` `telegraph{kind,x,y,r,source,t,enemy (whose it is)}` `enemyShot{x,y,z,enemy}` (mortars add `lob,tx,ty`) `leap{x,y,tx,ty}`
  `fuse{x,y,r,t}` `charge{x,y,enemy,phase}` `summon` `bossArrive{x,y,enemy,spots [[x,y]] (one for each that comes)}` `flank{x,y,n,side}` `burrow{x,y,r,t,phase 'warn'|'emerge',n}`
- Swarm: `pack{a,x,y,n}` (n set off together, a: seen from the player) `baseAlert{id,name,size,x,y}` (first time the player comes near)
  `raid{id,name,size,x,y,a,n}` (a pack leaves a base) `coreBared{id,name,size,x,y}` (its last furnace is out, the core can be hurt) `baseDown{id,name,size,x,y,r,salvage,score}`
  `shieldWear{id,x,y,z,owner,amount,left (share),locked}` (a base's shield was hit) `shieldTouch{id,x,y,z}` (the player leans on it) `shieldDown{id,name,size,x,y,r,h}`
  `furnaceDown{name (of the gate or base it fed),x,y,left,of}` `titanWarn{x,y,a,t}` (the giant shows on the horizon, t s before it crosses the border; then `bossArrive`)
  `giantHurt{x,y,enemy,slabs,left}` (a slab of its hull broke away) `volley{x,y,kind,tx,ty,t}` (it opens a burst of its strikes; every round has its `telegraph`, whose source is the kind)
- Allies: `allySpawn{x,y,allyType,id,name}` `allyShot{x,y,z,ally,allyType,aim}` `allyReload{x,y,ally,allyType}` `allyHit` `allyDown{x,y,id,allyType,name}`
  `allyCallout{id,kind,x,y,name,allyType}` (kind 'contact', 'moving', 'reloading', 'man down', 'thanks', 'big one')
- Map: `collapse{id,kind,style,x,y,rot,r,hw,hh,height,explosive,topple{dir,len},by}` `obstacleHit{id,kind,x,y,amount}` `tankWarn{id,x,y,kind,t,r}`
  `chainBlast{x,y,radius,kind}` `lightning{x,y,phase 'warn'|'strike',r}` `zoneEnter{name,kind,x,y,r}` `cache{id,kind,x,y,amount}`
- Mission: `dawn{left}` `assault{x,y,a,n,t,phase 'warn'|'pour',pour,horde}` `wave{n | spawn,count}` `waveIncoming{n,t}` `breather{n,t}` `surge{n}` `structureHit{x,y,kind,name}` `structureDown{x,y,kind,name}` `truck` `truckLost` `truckSafe`
  `sideStart` `sideDone{…, reward}` (the reward as it turned out) `sideFail` `extractCall` `extractArrive` `extracted{score}` `extractFail` `picksOffer{options,t}` `picked{id,name,level}` `missionWon`
  `gateWarn{name,share,x,y}` `lineFall{line,name,next,x,y,t}` `lineReady{line,name}` (defence)
  `lineBreak{index (lines broken by now),name,next (line or base),x,y (the gate that opened),left (gates of it still shut),last}` `gateOpen{name,x,y}` (a further gate of a broken line; at either a camp, `campUp{x,y,ids}`, and a tank, `allyTank{x,y}`) `barrierTouch{x,y}` (the player leans on a screen) `allyDrop{x,y,n}` (pods at the rally point) (breach)

## Render, audio and ui entry points
- `createRenderer(canvas, {quality, checkShaders})` -> `prepare()`, `buildScene(world)` (see Loading), `frame(world, view, dt)`,
  `handleEvent(ev)`, `aimPoint()` (crosshair on the ground in sim coordinates, or null), `project(x, y, h)` -> CSS pixels, `setQuality(q)`,
  `intact(quality)` (false after a lost graphics context or another preset: prepare again), `resize()`, `stats()`, `dispose()`. `view = {yaw, pitch, fov, reduceShake}`.
- Content builders get `ctx = {THREE, scene, camera, renderer, materials, textures, heightAt(x, y), quality, env}`, described at the top
  of `renderer3d.js` (`env` in `scenelook.js`). Terrain and props return `{group, update, dispose}`, units and effects `{sync(world, dt, time, view), handleEvent, dispose}`.
- Library textures (`ctx.textures`: `get`, `ground`, `propArrays`) exist only on the GPU. They are shared: never dispose, change or clone them.
- `createAudio({workerCode})` -> `play(ev, listener)`, `update(world, listener, dt)`, `prepare()`, `startMusic('combat'|'story')`, `stopMusic()`,
  `resume()`, `setVolume()`. At most `SOUND.voices.max` (48) voices; everything is synthesized, there are no sound files.
- `createHud(root)` -> `prepare(world)` (steps), `mount(world)`, `update(world, input, project)`, `handleEvent(ev)`, `end()`, `clear()`, `applySettings(s)`.
  `createScreens(root, audio, {perfText, calm})`: a screen that asks something returns a promise of the pick.
- `readStory(story, view, {onUnlock, onMission})` handles every tag; `view` is `screens.createStoryView()`. Skipping happens in the view alone, so a
  skipped line does all that a read one does. An answer tagged `# default` in the ink marks a choice that only colours the talk: a skip takes it. A choice
  without one stops the skip, as do the next night and the epilogue.

## Performance
The page never freezes and never hitches. Fix structure before touching quality: **no visual setting may be lowered to gain speed.**

**Step generators (`core/tasks.js`).** Anything heavy is a generator that yields between pieces of about 2 ms or less and returns what
it built. It may yield nothing, a number 0..1 (progress) or a promise (GPU fence); no global renderer state (render target, tone mapping,
autoClear, visibility; only `warmUp` may) stays changed across a yield, and nothing may depend on how long a pause lasts. `runSliced` drives one,
`inBackground` runs it behind a menu until it is joined, `runNow` is for tests and dev tools, `part` nests progress.

**Nothing waits for the GPU (`render/gpu.js`).** No blocking query: no synchronous `readPixels`, no link status, no uniform location of a
fresh program. Issue the work, `yield gpu.fence()`, then touch it (the texture means use three.js's asynchronous read, which waits on a
fence). `gpu.link` / `gpu.linkAll` do this for programs: `LOADING.linkAtOnce` programs at a time, fewer where
`KHR_parallel_shader_compile` is missing (Firefox). `gpu.read` reads pixels back the same way, `gpu.back` waits for a lost context, and
programs that fail to link land in `gpu.failed` and in the performance report. `renderer.debug.checkShaderErrors` is off, since it asks every program for its
status; `?debug` in the address turns it on.

**Warm-up (`render/warmup.js`), in this order:** link and draw one object per colour program; link the shadow programs (their key holds
the light state of the scene's last draw); draw the shadow map once; draw everything else once. Lights, fog and environment must be final before it.

**Nothing new in a fight.** Every mesh, material and light a fight can need is in the scene when its builder returns (hidden or with count
0 is fine). Adding a light, toggling a light's `visible`, a new define or a new kind of render target makes three.js compile again: use
intensity, uniforms and pools. `node test/probe-programs.mjs` lists programs linked inside a draw; there should be none. `holdMaterials`
keeps the old map's materials until the next one is warmed up, because three.js deletes a program with its last material.
Per frame: InstancedMesh, pools and uniforms, no allocation in hot loops. The horde is capped at `ENEMY_AI.maxAlive` (2,000).

**Sounds.** Recipes are pure functions. `build.mjs` bundles `audio/worker.js` a second time as `sound-worker`, and a few Workers render the
bank beside the page. A worker silent for `SOUND.workers.patience` is dismissed. Without Workers it is rendered in idle time; a sound needed before it is ready is made on the spot.

**Loading.** Phases, labels and weights are in `config/loading.js`, in this order: map, textures, terrain, sky, props, units (effects
too), shaders, sounds. `renderer.prepare()` (textures, post-processing programs) starts behind the title screen and `renderer.buildScene(world)`
returns `[[phase id, steps]]` for terrain to shaders. `app/loading.js` `enter()` returns a ready world, or null after telling the player
what failed; `setQuality` and `rebuild` (a lost graphics context) remake a paused mission's scene the same way. Mission clock, enemies and combat music start only after the
player's click to drop.

**HUD.** What the player is told to do is data too: `mainGoal(world)` and `sideGoals(world)` in `ui/hud/goals.js`, one table by `mission.objective`; `goalpanel.js` only draws it. What the HUD points at is one list per frame (`ui/hud/targets.js`: a source per kind of thing, looks in `TARGETS` of `config/ui.js`); markers,
compass, radar and map only draw it. The sides the swarm comes from are a second one (`ui/hud/approaches.js`).
A place that fills while the player stands in it has one gauge over the crosshair (`ui/hud/hold.js`), side objectives and the dropship alike.
How far the main gun's magazine and the rockets are loaded is a fine line each beside it (`ui/hud/loads.js`): amber while loading, green when loaded.
Endless CSS animations move only `opacity` and `transform`; `filter`, `box-shadow` and colours repaint the page every frame.
Reading the size of an element between style writes forces a layout: `project()` uses the canvas size kept by `resize()`.

**The ship.** 등대 hangs outside the arena and everything called in comes from it. `core/ship.js` is the one place that knows where it is
(`shipOver(arena)` at first, `world.ship` in a battle, with its ports) and how things come down (`onWay`, `progress`, `flightTime`; numbers in `config/ship.js`). Effects draw all of it
through `effects/fromship.js`, pod models and sounds use the same helpers. A new strike picks a port and a way there and never falls from
the empty sky. `ctx.env.ship {now, guns, fire, charge}` tells the ship's model (`sky/ship.js`) what it is doing.
Its guns fire the salvos that no plane brings, and the railgun. They reach only the bearings of `SHIP.guns.arc`: for a place outside it
`sim/gunnery.js` swings the ship (`world.ship.swing`) and the beacon counts down that much longer, so that everyone sees and hears the same
moment. How the turrets turn, which barrel fires and how it recoils is only drawn (`effects/gundeck.js`): a shell keeps the muzzle it left.
The simulation uses the ship for nothing else.
It hangs beyond the far plane of the lower qualities, so it is drawn nearer and smaller (`SHIP.look.far`), and what leaves it lies as deep in the picture (`env.ship.drawn`).
Its model is `models/ship.js` (the hull) from `shipparts.js` (guns, bays, hangar, lamp) and `plating.js` (armour on a dark core).
Strike planes are the exception to the port: `planFlight` (`core/flight.js`) brings them out of the haze on the ship's side, in on a wide turn onto the
lane the simulation gives them and off on another; planes and their sound start at `throw` so that there is time for it.

**Performance display.** `core/perf.js` records frame times, CPU sections, hitches (named by `PERF.notes`) and loading phases;
`ui/perf.js` draws the overlay and writes the text report behind the copy buttons.

## Shader safety
Real GPUs turn bad maths into NaN, and bloom spreads one NaN pixel over the whole screen. Software rendering in tests does not show it.

- No `pow` of a negative base, no `normalize` of a vector that can be zero, no division by something that can be 0, no `smoothstep` with
  equal edges, no `log` or `sqrt` of a negative. Clamp first.
- In `render/post.js` the SANITIZE pass comes before every pass that filters the scene's colour (only the ambient-occlusion pass, whose
  result it also scrubs, sits between it and the scene pass). Keep it there.

## Design rules
- No horror, no jump scares. Nothing kills without a warning the player can see and hear, and no hit takes more than its `FAIRNESS` share.
- Chaos with a cause: buildings fall, tanks chain-explode, towers topple, and each has a visible trigger and a payoff in light, sound and shake.
- Places, not arenas: roads lead somewhere, settlements look lived in. Readable at a glance: enemies orange and red, allies and player side blue, danger marked red
  on the ground; weather never hides a threat. Realistic materials, restrained glow. Original names, shapes and designs only.
- Nobody but the player fights as a person: every ally is a machine, and the story, radio, models and sounds say so. 다라 runs hers by remote.
- Everything the player reads exists in Korean (해요체 in menus) and English. Code and comments are English.
- A strike has one job and one plain weakness; an upgrade makes it more of what it is and leaves the weakness.
- The smallest machine dies to one body hit of the starting gun on every difficulty: crowds of thousands depend on it.
