// Effects renderer: composes the effect modules on one shared toolkit of pooled GPU/CPU systems. Every event goes to
// each module that handles its type; every frame each module draws into the shared per-frame batches.
//
// Modules: combat (explosions, kills, enemy hits, telegraphs), weapons (bullets, tracers, rockets, bolts, muzzle flashes; maingun: each main
// gun's own rounds), afflictions (opened shells, guns that gather light),
// objectives (extraction zone, side objectives), strikes (beacons, salvos, fields, jets),
// destruction (collapses, topples, chips, tank warnings, chain blasts, lingering fires),
// station (supply stations), stationdome (the dome over the one from orbit), gatedomes (those over the swarm's gates), energydome (the look of both), charged (the light of whom one serves), carriers (their engines and what they blow about), lift (the beacon of the way home), aftermath (what still burns after a battle), crumble (a colossus' wreck that falls to ash), convoy (dust and spray of the people's carriers), roadblocks (the glow and smoke of what shuts their road), works (the building sites of the power complex: welding, bulldozers, sirens), ground (footsteps by surface, wakes, water blasts, rain on units), opening (the player's drop), platform (the engines of what a machine lands on),
// life (birds, fireflies, moths, embers, ash), onslaught (the dust line of a one-sided assault),
// giants (smoke, slag, steps, omens and fall of the gigantic ones),
// bases (the burnt ground and glow of the swarm's bases, the dome over a large one's core, and their end), shields (the energy shield
// over a large one), furnaces (what burns for a screen), nests (those of the canyon: voices, glands, scutes)
// fleet (the ships that come to help and the planes of the ark, only where they can)
// pit (the swarm's roof coming down, the cry below and the open mine of the breakthrough)
// and gates (lines giving way, the defence's and the swarm's, screens the player leans on),
// and mounts (the guns people have set up: how they fire and are loaded, lose their plates, burn and end; turrets left behind) and siegeshells (what the great ones among them fire).
import { FX } from '../../config/index.js';
import { part } from '../../core/tasks.js';
import { buildToolkit } from './toolkit.js';
import { createCombat } from './combat.js';
import { createWeapons } from './weapons.js';
import { createObjectives } from './objectives.js';
import { buildStrikes } from './strikes.js';
import { createDestruction } from './destruction.js';
import { createGround } from './ground.js';
import { createLife } from './life.js';
import { createOpening } from './opening.js';
import { createPlatformEffects } from './platform.js';
import { createBaseEffects } from './bases.js';
import { createGiants } from './giants.js';
import { createOnslaught } from './onslaught.js';
import { createGateEffects } from './gates.js';
import { createMountEffects } from './mounts.js';
import { createSiegeShells } from './siegeshells.js';
import { buildShieldEffects } from './shields.js';
import { createFurnaceEffects } from './furnaces.js';
import { createNestEffects } from './nests.js';
import { createPitEffects } from './pit.js';
import { createCharged } from './charged.js';
import { createStation } from './station.js';
import { createStationDome } from './stationdome.js';
import { createGateDomes } from './gatedomes.js';
import { createCarrierEffects } from './carriers.js';
import { createLiftEffects } from './lift.js';
import { createConvoyEffects } from './convoy.js';
import { createRoadblockEffects } from './roadblocks.js';
import { createWorksEffects } from './works.js';
import { createAfflictions } from './afflictions.js';
import { createAftermath } from './aftermath.js';
import { createCrumble } from './crumble.js';
import { buildFleetEffects } from './fleet.js';
import { DECAL } from './decals.js';

/**
 * Step generator (core/tasks.js) for the effects renderer: every pool, model and material any effect can need is in the
 * scene when it returns. ctx = {scene, camera, renderer, heightAt(x, y), quality, fleet (can it come in this battle)}.
 */
export function* buildEffects(ctx) {
  const fx = yield* part(buildToolkit(ctx), 0, 0.8);
  const destruction = createDestruction(fx);
  const strikes = yield* buildStrikes(fx);
  yield 0.95;
  const shields = yield* buildShieldEffects(fx);
  yield 0.97;
  const fleet = ctx.fleet ? [yield* buildFleetEffects(fx, strikes.guns)] : [];
  const combat = createCombat(fx), ground = createGround(fx);
  const modules = [
    combat,
    createWeapons(fx),
    createAfflictions(fx),
    createObjectives(fx),
    strikes,
    destruction,
    ground,
    createOpening(fx, ground),
    createPlatformEffects(fx),
    createLife(fx),
    createOnslaught(fx),
    createStation(fx),
    createStationDome(fx),
    createGateDomes(fx),
    createCharged(fx),
    createCarrierEffects(fx),
    createLiftEffects(fx),
    createAftermath(fx),
    createCrumble(fx),
    createConvoyEffects(fx),
    createRoadblockEffects(fx),
    createWorksEffects(fx),
    createGiants(fx, combat),
    createBaseEffects(fx, combat),
    shields,
    createFurnaceEffects(fx, combat),
    createNestEffects(fx, combat),
    createGateEffects(fx, combat),
    createMountEffects(fx, combat),
    createSiegeShells(fx),
    ...fleet,
    createPitEffects(fx),
  ];
  const handlers = new Map();
  for (const m of modules) {
    for (const [type, fn] of Object.entries(m.handlers)) {
      if (!handlers.has(type)) handlers.set(type, []);
      handlers.get(type).push(fn);
    }
  }
  const { onTrail, onLand } = destruction;

  let regraded = 0;
  return {
    /** Draws all world-driven effects for this frame and advances pools. */
    /** view.reduceShake: less flashing is wanted. */
    sync(w, dt, time, view) {
      fx.calm = !!view?.reduceShake;
      fx.begin(w, dt, time);
      const { regraded: all = [] } = w.map;
      for (; regraded < all.length; regraded++) for (const stains of [fx.decals, fx.splats]) stains.regrade(all[regraded]);
      for (const d of w.decals) fx.decals.add(d.x, d.y, d.r, d.enemy ? DECAL.ACID : DECAL.EMBER, time);
      w.decals.length = 0;
      for (const m of modules) m.draw(w, dt);
      fx.end(dt, time, onTrail, onLand);
    },
    /** The light of a blast that is brighter than the night: { light, sky, x, y, z } or null. */
    glare: () => fleet[0]?.glare() ?? null,
    handleEvent(ev) {
      const list = handlers.get(ev.type);
      if (list) for (const fn of list) fn(ev);
    },
    dispose() {
      for (const m of modules) m.dispose?.();
      fx.dispose();
    },
  };
}
