// The swarm '잿떼'. Each machine senses its target, its behaviour (enemies/behaviours.js) picks a heading and its telegraphed
// attacks, a shared integrator moves the body, and separation, obstacles and contact damage run in one pass afterwards.
import { DESTRUCTION, ENEMIES, ENEMY_AI as AI } from '../config/index.js';
import { dist2 } from '../core/math.js';
import { explode } from './combat.js';
import { BEHAVIOUR } from './enemies/behaviours.js';
import { isBig, restState, setState } from './enemies/body.js';
import { countArtillery } from './enemies/gunners.js';
import { face, integrate, settle } from './enemies/movement.js';
import { march, pickTarget, seen, sense, steer } from './enemies/senses.js';
import { updateRising } from './enemies/rising.js';
import { updateStances } from './enemies/stance.js';
import { keepOn, listen, paceOf, updateTrance } from './enemies/trance.js';
import { cancelHazards } from './hazards.js';

export { fieldRoom, handful, roomLeft, setState, spawnEnemy, wake, worthNow } from './enemies/body.js';
export { updateEnemyShots } from './enemies/attacks.js';
export { restOf } from './enemies/beams.js';
export { updateHazards } from './enemies/landings.js';
export { entrance, isWaking, reachOf, stillness } from './enemies/trance.js';
export { breakOut } from './enemies/rising.js';
export { inGround, languageOf, newStance, risen, stampOf, stepStance, sunkOf, updateStances } from './enemies/stance.js';
export { createVolleys, updateVolleys } from './enemies/volleys.js';

const POPS = [];

/** Remove an attack's telegraph and return to rest (a stun interrupts a windup, so nothing lands untelegraphed). */
function cancelAttack(world, e, def) {
  if (e.state === restState(def)) return;
  cancelHazards(world, e);
  setState(e, restState(def));
  e.cd = Math.max(e.cd, AI.cancelDelay);
}

/** True while stunned (the body only drifts with knockback). A leap in the air still lands. */
function stunned(world, e, def, dt) {
  if (e.stun <= 0 || e.state === 'leap') return false;
  if (!e.stunned) { e.stunned = true; cancelAttack(world, e, def); }
  e.stun -= dt;
  if (e.stun <= 0) e.stunned = false;
  return true;
}

/** A burrower climbing out of the ground: it stays put (and harmless) until it is out. */
function emerging(e, def, dt) {
  steer.speed = 0;
  e.emerge -= dt;
  if (e.emerge <= 0) setState(e, restState(def));
}

/** After dawn the giant goes home and the dug-in machines go dark; before it, a base's guard waits for its base to wake. */
const dark = (world, e, def) => e.post || (world.dawn && def.static);

function think(world, e, def, dt) {
  const listens = listen(world, e, def, dt);
  e.flash = Math.max(0, e.flash - dt);
  e.atkCd -= dt * e.slow; // what slows a machine down also has it strike and shoot less often
  e.cd -= dt * e.slow;
  e.st -= dt;
  e.wob += dt;
  e.retarget -= dt;
  e.bare = Math.max(0, e.bare - dt);
  if (e.retarget <= 0) pickTarget(world, e, def);
  sense(world, e);
  steer.x = e.abroad ? Math.cos(e.facing) : seen.ux; // beyond the border straight on along its way, also after a stun: turned elsewhere it would never come in
  steer.y = e.abroad ? Math.sin(e.facing) : seen.uy;
  steer.speed = 1;
  let moved = false;
  if (e.emerge > 0) emerging(e, def, dt);
  else if (stunned(world, e, def, dt) || dark(world, e, def)) steer.speed = 0;
  else if (listens) keepOn(e);
  else if (!march(world, e, def)) moved = BEHAVIOUR[e.type](world, e, def, dt);
  e.slow = Math.min(1, e.slow + AI.slowRecover * dt);
  if (moved) return;
  steer.speed *= paceOf(e);
  if (!def.static) integrate(world, e, def, dt);
  if (!listens) face(e, def, dt);
}

/** Drop the dead; machines with a death blast pop afterwards (chains ripple one step per link). */
function sweepDead(world) {
  const list = world.enemies;
  let w = 0, pops = 0;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (!e.dead) list[w++] = e;
    else if (!e.spent && ENEMIES[e.type].deathBlast) POPS[pops++] = e;
  }
  list.length = w;
  for (let i = 0; i < pops; i++) {
    const e = POPS[i], b = ENEMIES[e.type].deathBlast;
    explode(world, e.x, e.y, b.r, b.damage, { ap: ENEMIES[e.type].ap, knock: b.knock, source: e.type, friendly: false, owner: DESTRUCTION.envOwner });
  }
  POPS.length = 0;
}

/** Advance every machine one step. */
export function updateEnemies(world, dt) {
  updateTrance(world, dt);
  countArtillery(world);
  const list = world.enemies, { player: p } = world, far2 = AI.far ** 2, turn = (world.turn ^= 1);
  for (let i = 0; i < list.length; i++) {
    const e = list[i], def = ENEMIES[e.type];
    if (e.dead) continue;
    if (e.state !== 'move' || isBig(def) || dist2(e.x, e.y, p.x, p.y) < far2) think(world, e, def, dt);
    else if ((e.id & 1) === turn) think(world, e, def, dt * 2); // the small ones far off on their way: by halves, a step each
  }
  settle(world, dt);
  sweepDead(world);
  updateRising(world, dt);
  updateStances(world, dt);
}
