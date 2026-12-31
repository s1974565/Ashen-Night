// Combat effects: explosions, kills, enemy hits (ichor, crits, cover), hazard telegraphs, enemy impacts and the
// data-driven small bursts (FX.bursts), one file each in combat/. Bullets, tracers and muzzle flashes live in weapons.ts; shots into
// the ground in ground.ts.
import type { World } from '../../sim/types.ts';
import type { Toolkit } from './toolkit.ts';
import type { Ev } from '../types.ts';
import { ENEMIES, FX, PROPS, VISUALS } from '../../config/index.ts';
import { fallsOn } from '../../sim/hull.ts';
import { rgb, rand } from './util.ts';
import { createBlast } from './combat/blast.ts';
import { createBursts } from './combat/bursts.ts';
import { createGroundWaves } from './combat/groundwave.ts';
import { createHits } from './combat/hits.ts';
import { createIchor } from './combat/ichor.ts';
import { createKills } from './combat/kills.ts';
import { eachPop } from './combat/style.ts';
import { createTelegraphs } from './combat/telegraphs.ts';

export type Palette = ReturnType<typeof createPalette>;

export type Combat = ReturnType<typeof createCombat>;

export { colorOf, eachPop, namedColor } from './combat/style.ts';

const explosionLook = FX.explosion;
const TG = FX.telegraph;
const hitLook = FX.hit;
const STAMPS = new Set(['slam', 'quake']);

/** The toolkit's palette with the colours of combat. */
const createPalette = (shared: Toolkit['C']) => ({
  ...shared,
  glob: rgb(TG.glob.color),
  beam: rgb(TG.beamColor),
  allyHull: rgb(FX.debris.allyHull),
  hit: rgb(hitLook.sparks.color, hitLook.sparks.gain),
  crit: rgb(hitLook.crit.color, hitLook.crit.gain),
  pin: rgb(hitLook.flashColor), thrownOff: rgb(hitLook.bounce.off.color),
  wallDust: rgb(hitLook.wall.dustColor),
});

/** Combat effects on the shared toolkit: returns {explosion, burst, handlers, draw(world, dt)}. */
export function createCombat(fx: Toolkit) {
  const { ground, debris } = fx;
  const colors = createPalette(fx.C);
  const explosion = createBlast(fx, colors);
  const wound = createIchor(fx);
  const kills = createKills(fx, colors, { explosion, wound });
  const { burst, enemyBurst, impact } = createBursts(fx, colors);
  const waves = createGroundWaves(fx);
  const drawHazards = createTelegraphs(fx, colors, waves);

  /** An 'explosion' event: one blast, or the bomblets of a round, each where it comes down. */
  function blast({ x: posX, y: posY, radius = 60, big, source, lift, roof }: Ev<'explosion'>) {
    if (source === 'ark') return; // effects/arkblast.ts
    const pops = explosionLook.sources[source]?.pops;
    if (!pops) return explosion(posX, posY, radius, big, source, lift);
    eachPop(pops, posX, posY, (index, px, pz) => kills.laterBoom(index * pops.gap, px, pz, radius * pops.size, roof ? lift : fallsOn(fx.world, px, pz), false, source));
  }

  function allyDown(ev: Ev<'allyDown'>) {
    burst('allyDown', ev.x, ev.y);
    const groundY = ground(ev.x, ev.y);
    for (let index = 0; index < FX.debris.allyChunks; index++) debris.spawn(ev.x, groundY + 10, ev.y, groundY, FX.debris.speed * 0.6, rand(1.5, 3), colors.allyHull, index === 0);
  }

  const handlers = {
    explosion: blast,
    impact(ev: Ev<'impact'>) {
      impact(ev);
      if (VISUALS.giants[ev.by!] && STAMPS.has(ev.source) && !ev.lift) waves.strike(ev);
    },
    kill: kills.kill,
    hit: createHits(fx, colors, wound),
    allyHit: (ev: Ev<'allyHit'>) => burst('allyHit', ev.x, ev.y),
    allyDown,
    spawn: (ev: Ev<'spawn'>) => burst('spawn', ev.x, ev.y, ENEMIES[ev.enemy]?.radius || 10),
    leap: (ev: Ev<'leap'>) => burst('leap', ev.x, ev.y),
    charge: enemyBurst('charge'),
    fuse: enemyBurst('fuse'),
    summon: (ev: Ev<'summon'>) => burst('summon', ev.x, ev.y),
    bossArrive: (ev: Ev<'bossArrive'>) => { for (const spot of ev.spots) burst('bossArrive', ...spot); },
    eject: (ev: Ev<'eject'>) => burst('eject', ev.x, ev.y),
    embark: (ev: Ev<'embark'>) => burst('embark', ev.x, ev.y),
    allySpawn: (ev: Ev<'allySpawn'>) => burst('allySpawn', ev.x, ev.y),
    resupplied: (ev: Ev<'resupplied'>) => burst('resupplied', ev.x, ev.y),
    cache: (ev: Ev<'cache'>) => burst('cache', ev.x, ev.y, 1, rgb(PROPS.cache.colors[ev.kind])),
    structureDown: (ev: Ev<'structureDown'>) => ev.kind !== 'gate' && explosion(ev.x, ev.y, explosionLook.structureRadius, true, 'structure'), // gates: effects/gates.ts
  };

  return {
    explosion, burst, handlers,
    /** Draws the per-frame combat layer (hazard telegraphs) and fires due secondary blasts. */
    draw(world: World, dt: number) {
      kills.runLater(dt);
      drawHazards(world);
      waves.draw();
    },
    dispose: waves.dispose,
  };
}
