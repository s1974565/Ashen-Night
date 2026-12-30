// Combat effects: explosions, kills, enemy hits (ichor, crits, cover), hazard telegraphs, enemy impacts and the
// data-driven small bursts (FX.bursts), one file each in combat/. Bullets, tracers and muzzle flashes live in weapons.js; shots into
// the ground in ground.js.
import { ENEMIES, FX, VISUALS } from '../../config/index.js';
import { fallsOn } from '../../sim/hull.js';
import { rgb, rand } from './util.js';
import { createBlast } from './combat/blast.js';
import { createBursts } from './combat/bursts.js';
import { createGroundWaves } from './combat/groundwave.js';
import { createHits } from './combat/hits.js';
import { createIchor } from './combat/ichor.js';
import { createKills } from './combat/kills.js';
import { eachPop } from './combat/style.js';
import { createTelegraphs } from './combat/telegraphs.js';

export { colorOf, eachPop, namedColor } from './combat/style.js';

const X = FX.explosion;
const TG = FX.telegraph;
const H = FX.hit;
const STAMPS = new Set(['slam', 'quake']);

/** The toolkit's palette with the colours of combat. */
const createPalette = (shared) => ({
  ...shared,
  glob: rgb(TG.glob.color),
  beam: rgb(TG.beamColor),
  allyHull: rgb(FX.debris.allyHull),
  hit: rgb(H.sparks.color, H.sparks.gain),
  crit: rgb(H.crit.color, H.crit.gain),
  pin: rgb(H.flashColor), thrownOff: rgb(H.bounce.off.color),
  wallDust: rgb(H.wall.dustColor),
});

/** Combat effects on the shared toolkit: returns {explosion, burst, handlers, draw(world, dt)}. */
export function createCombat(fx) {
  const { ground, debris } = fx;
  const C = createPalette(fx.C);
  const explosion = createBlast(fx, C);
  const wound = createIchor(fx);
  const kills = createKills(fx, C, { explosion, wound });
  const { burst, enemyBurst, impact } = createBursts(fx, C);
  const waves = createGroundWaves(fx);
  const drawHazards = createTelegraphs(fx, C, waves);

  /** An 'explosion' event: one blast, or the bomblets of a round, each where it comes down. */
  function blast({ x, y, radius = 60, big, source, lift, roof }) {
    if (source === 'ark') return; // effects/arkblast.js
    const pops = X.sources[source]?.pops;
    if (!pops) return explosion(x, y, radius, big, source, lift);
    eachPop(pops, x, y, (i, px, pz) => kills.laterBoom(i * pops.gap, px, pz, radius * pops.size, roof ? lift : fallsOn(fx.world, px, pz), false, source));
  }

  function allyDown(ev) {
    burst('allyDown', ev.x, ev.y);
    const y = ground(ev.x, ev.y);
    for (let i = 0; i < FX.debris.allyChunks; i++) debris.spawn(ev.x, y + 10, ev.y, y, FX.debris.speed * 0.6, rand(1.5, 3), C.allyHull, i === 0);
  }

  const handlers = {
    explosion: blast,
    impact(ev) {
      impact(ev);
      if (VISUALS.giants[ev.by] && STAMPS.has(ev.source) && !ev.lift) waves.strike(ev);
    },
    kill: kills.kill,
    hit: createHits(fx, C, wound),
    allyHit: (ev) => burst('allyHit', ev.x, ev.y),
    allyDown,
    spawn: (ev) => burst('spawn', ev.x, ev.y, ENEMIES[ev.enemy]?.radius || 10),
    leap: (ev) => burst('leap', ev.x, ev.y),
    charge: enemyBurst('charge'),
    fuse: enemyBurst('fuse'),
    summon: (ev) => burst('summon', ev.x, ev.y),
    bossArrive: (ev) => { for (const spot of ev.spots) burst('bossArrive', ...spot); },
    eject: (ev) => burst('eject', ev.x, ev.y),
    embark: (ev) => burst('embark', ev.x, ev.y),
    allySpawn: (ev) => burst('allySpawn', ev.x, ev.y),
    resupplied: (ev) => burst('resupplied', ev.x, ev.y),
    cache: (ev) => burst('cache', ev.x, ev.y),
    structureDown: (ev) => ev.kind !== 'gate' && explosion(ev.x, ev.y, X.structureRadius, true, 'structure'), // gates: effects/gates.js
  };

  return {
    explosion, burst, handlers,
    /** Draws the per-frame combat layer (hazard telegraphs) and fires due secondary blasts. */
    draw(w, dt) {
      kills.runLater(dt);
      drawHazards(w);
      waves.draw();
    },
    dispose: waves.dispose,
  };
}
