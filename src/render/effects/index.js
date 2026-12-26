// Effects renderer: composes the effect modules on one shared toolkit of pooled GPU/CPU systems. Every event goes to
// each module that handles its type; every frame each module draws into the shared per-frame batches.
//
// Modules: combat (explosions, kills, enemy hits, telegraphs), weapons (bullets, tracers, rockets, bolts, muzzle flashes; maingun: each main
// gun's own rounds), afflictions (machines on fire, opened shells, guns that gather light),
// objectives (extraction zone, side objectives), strikes (beacons, salvos, fields, jets),
// destruction (collapses, topples, chips, tank warnings, chain blasts, lingering fires), storm (lightning),
// station (supply stations), carriers (their engines and the dust under them), ground (footsteps by surface, wakes, water blasts, rain on units), opening (the player's drop),
// life (birds, fireflies, moths, embers, ash), onslaught (the dust line of a one-sided assault),
// giants (smoke, slag, steps, omens and fall of the gigantic ones),
// bases (the burnt ground and glow of the swarm's bases, the dome over a large one's core, and their end), shields (the energy shield
// over a large one), furnaces (what burns for a screen)
// and gates (lines giving way, the defence's and the swarm's, screens the player leans on, turrets left behind).
import { FX } from '../../config/index.js';
import { part } from '../../core/tasks.js';
import { buildToolkit } from './toolkit.js';
import { createCombat } from './combat.js';
import { createWeapons } from './weapons.js';
import { createObjectives } from './objectives.js';
import { buildStrikes } from './strikes.js';
import { createDestruction } from './destruction.js';
import { createStorm } from './storm.js';
import { createGround } from './ground.js';
import { createLife } from './life.js';
import { createOpening } from './opening.js';
import { createBaseEffects } from './bases.js';
import { createGiants } from './giants.js';
import { createOnslaught } from './onslaught.js';
import { createGateEffects } from './gates.js';
import { buildShieldEffects } from './shields.js';
import { createFurnaceEffects } from './furnaces.js';
import { createStation } from './station.js';
import { createCarrierEffects } from './carriers.js';
import { createAfflictions } from './afflictions.js';
import { DECAL } from './decals.js';

/**
 * Step generator (core/tasks.js) for the effects renderer: every pool, model and material any effect can need is in the
 * scene when it returns. ctx = {scene, camera, renderer, heightAt(x, y), quality}.
 */
export function* buildEffects(ctx) {
  const fx = yield* part(buildToolkit(ctx), 0, 0.8);
  const destruction = createDestruction(fx);
  const strikes = yield* buildStrikes(fx);
  yield 0.95;
  const shields = yield* buildShieldEffects(fx);
  yield 0.97;
  const combat = createCombat(fx), ground = createGround(fx);
  const modules = [
    combat,
    createWeapons(fx),
    createAfflictions(fx),
    createObjectives(fx),
    strikes,
    destruction,
    createStorm(fx, destruction),
    ground,
    createOpening(fx, ground),
    createLife(fx),
    createOnslaught(fx),
    createStation(fx),
    createCarrierEffects(fx),
    createGiants(fx, combat),
    createBaseEffects(fx, combat),
    shields,
    createFurnaceEffects(fx, combat),
    createGateEffects(fx, combat),
  ];
  const handlers = new Map();
  for (const m of modules) {
    for (const [type, fn] of Object.entries(m.handlers)) {
      if (!handlers.has(type)) handlers.set(type, []);
      handlers.get(type).push(fn);
    }
  }
  const { onTrail, onLand } = destruction;

  return {
    /** Draws all world-driven effects for this frame and advances pools. */
    sync(w, dt, time) {
      fx.begin(w, dt, time);
      for (const d of w.decals) fx.decals.add(d.x, fx.discGround(d.x, d.y, d.r) + FX.decal.lift, d.y, d.r, d.enemy ? DECAL.ACID : DECAL.EMBER, time);
      w.decals.length = 0;
      for (const m of modules) m.draw(w, dt);
      fx.end(dt, time, onTrail, onLand);
    },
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
