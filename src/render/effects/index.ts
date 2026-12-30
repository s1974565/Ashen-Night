// Effects renderer: composes the effect modules on one shared toolkit of pooled GPU/CPU systems. Every event goes to
// each module that handles its type; every frame each module draws into the shared per-frame batches.
//
// Modules: combat (explosions, kills, enemy hits, telegraphs), weapons (bullets, tracers, rockets, bolts, muzzle flashes; maingun: each main
// gun's own rounds), afflictions (opened shells, guns that gather light),
// objectives (extraction zone, side objectives), strikes (beacons, salvos, fields, jets),
// destruction (collapses, topples, chips, tank warnings, chain blasts, lingering fires),
// station (supply stations), energydome (the station and gate shields), charged (the light of whom one serves), carriers (their engines and what they blow about), lift (the beacon of the way home), aftermath (what still burns after a battle), crumble (a colossus' wreck that falls to ash), convoy (dust and spray of the people's carriers), roadblocks (the glow and smoke of what shuts their road), works (the building sites of the power complex: welding, bulldozers, sirens), ground (footsteps by surface, wakes, water blasts, rain on units), opening (the player's drop), platform (the engines of what a machine lands on),
// life (birds, fireflies, moths, embers, ash), onslaught (the dust line of a one-sided assault),
// giants (smoke, slag, steps, omens and fall of the gigantic ones),
// bases (the burnt ground and glow of the swarm's bases, the dome over a large one's core, and their end), shields (the energy shield
// over a large one), furnaces (what burns for a screen), nests (those of the canyon: voices, glands, scutes)
// fleet (the ships that come to help and the planes of the ark, only where they can)
// pit (the swarm's roof coming down, the cry below and the open mine of the breakthrough)
// and gates (lines giving way, the defence's and the swarm's, screens the player leans on),
// and mounts (the guns people have set up: how they fire and are loaded, lose their plates, burn and end; turrets left behind) and siegeshells (what the great ones among them fire).
import type { World } from '../../sim/types.ts';
import type { RenderView, RenderEvent } from '../types.ts';
import type { EffectContext } from './toolkit.ts';
import { part } from '../../core/tasks.ts';
import { buildToolkit } from './toolkit.ts';
import { createCombat } from './combat.ts';
import { createWeapons } from './weapons.ts';
import { createObjectives } from './objectives.ts';
import { buildStrikes } from './strikes.ts';
import { createDestruction } from './destruction.ts';
import { createGround } from './ground.ts';
import { createLife } from './life.ts';
import { createOpening } from './opening.ts';
import { createPlatformEffects } from './platform.ts';
import { createBaseEffects } from './bases.ts';
import { createGiants } from './giants.ts';
import { createOnslaught } from './onslaught.ts';
import { createGateEffects } from './gates.ts';
import { createMountEffects } from './mounts.ts';
import { createSiegeShells } from './siegeshells.ts';
import { buildShieldEffects } from './shields.ts';
import { createFurnaceEffects } from './furnaces.ts';
import { createNestEffects } from './nests.ts';
import { createPitEffects } from './pit.ts';
import { createCharged } from './charged.ts';
import { createStation } from './station.ts';
import { createStationDome, createGateDomes } from './energydome.ts';
import { createCarrierEffects } from './carriers.ts';
import { createLiftEffects } from './lift.ts';
import { createConvoyEffects } from './convoy.ts';
import { createRoadblockEffects } from './roadblocks.ts';
import { createWorksEffects } from './works.ts';
import { createAfflictions } from './afflictions.ts';
import { createAftermath } from './aftermath.ts';
import { createCrumble } from './crumble.ts';
import { buildFleetEffects } from './fleet.ts';
import { DECAL } from './decals.ts';

type Events = { [Kind in RenderEvent['type']]: RenderEvent & { type: Kind } };
type EffectHandlers = { [Kind in keyof Events]?: (event: Events[Kind]) => void };
interface EffectModule {
  handlers: EffectHandlers;
  draw(world: World, dt: number): void;
  dispose?(): void;
}

/**
 * Step generator (core/tasks.ts) for the effects renderer: every pool, model and material any effect can need is in the
 * scene when it returns. ctx = {scene, camera, renderer, heightAt(x, y), quality, fleet (can it come in this battle)}.
 */
export function* buildEffects(ctx: EffectContext, battle: World) {
  const fx = yield* part(buildToolkit(ctx, battle), 0, 0.8);
  const destruction = createDestruction(fx);
  const strikes = yield* buildStrikes(fx);
  yield 0.95;
  const shields = yield* buildShieldEffects(fx);
  yield 0.97;
  const fleet = ctx.fleet ? [yield* buildFleetEffects(fx, strikes.guns)] : [];
  const combat = createCombat(fx), ground = createGround(fx);
  const modules: EffectModule[] = [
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
  const listeners = new Map<string, EffectHandlers[]>();
  for (const { handlers } of modules) {
    for (const type of Object.keys(handlers)) {
      const list = listeners.get(type);
      if (list) list.push(handlers);
      else listeners.set(type, [handlers]);
    }
  }
  function dispatch<Kind extends keyof Events>(type: Kind, event: Events[Kind]) {
    const list = listeners.get(type);
    if (list) for (const handlers of list) handlers[type]?.(event);
  }
  const { onTrail, onLand } = destruction;

  let regraded = 0;
  return {
    /** Draws all world-driven effects for this frame and advances pools. */
    /** view.reduceShake: less flashing is wanted. */
    sync(world: World, dt: number, time: number, view: RenderView) {
      fx.calm = !!view?.reduceShake;
      fx.begin(world, dt, time);
      const { regraded: all = [] } = world.map;
      for (; regraded < all.length; regraded++) for (const stains of [fx.decals, fx.splats]) stains.regrade(all[regraded]);
      for (const decal of world.decals) fx.decals.add(decal.x, decal.y, decal.r, decal.enemy ? DECAL.ACID : DECAL.EMBER, time);
      world.decals.length = 0;
      for (const module of modules) module.draw(world, dt);
      fx.end(dt, time, onTrail, onLand);
    },
    /** The light of a blast that is brighter than the night: { light, sky, x, y, z } or null. */
    glare: () => fleet[0]?.glare() ?? null,
    handleEvent(ev: RenderEvent) {
      dispatch(ev.type, ev);
    },
    dispose() {
      for (const module of modules) module.dispose?.();
      fx.dispose();
    },
  };
}
