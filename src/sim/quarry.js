// What the swarm goes for where it does not see the player, or where it is nearer than they are (ENEMY_AI.near): whatever of the player's side is nearest, be it an ally, a turret, a site or a carrier of the convoy. Those who cannot fight back, the
// people and their trains, come after whoever can: only a machine with nobody armed within ENEMY_AI.armed goes for them, and then for the nearest.
import { ENEMIES, ENEMY_AI as AI } from '../config/index.js';
import { nearestOn } from '../core/gate.js';
import { dist2 } from '../core/math.js';
import { isBusy } from './grip.js';
import { nearestResident } from './residents.js';
import { breakable, onFoot, reachable } from './sentries.js';
import { standing, underWay } from './sites.js';

/** A train the swarm can get at; one that is moving it leaves alone. */
const atPlatform = (train) => train.state === 'stand' && train.hp > 0;

const FOUND = { t: null, kind: 'player' };

/** The nearest of the player's side to (x, y), no farther off than `within`: {t, kind 'ally'|'sentry'|'site'|'resident'}, the same object every time; t null where nothing is left. */
export function nearestOfOurs(world, x, y, within = Infinity) {
  let bd = within ** 2;
  FOUND.t = null;
  FOUND.kind = 'player';
  const consider = (t, kind, at) => {
    const d2 = dist2(at.x, at.y, x, y);
    if (d2 >= bd) return;
    bd = d2;
    FOUND.t = t;
    FOUND.kind = kind;
  };
  for (const a of world.allies) if (!a.dead) consider(a, 'ally', a);
  for (const s of world.sentries) if (reachable(world, s, x, y)) consider(s, 'sentry', s);
  const armed = FOUND.t !== null && bd < AI.armed ** 2;
  for (const s of world.structures) if (standing(s)) consider(s, 'site', nearestOn(s, x, y));
  for (const t of world.trucks) if (underWay(t)) consider(t, 'site', t);
  if (armed) return FOUND;
  for (const t of world.trains) if (atPlatform(t)) consider(t, 'site', nearestOn(t, x, y));
  const one = nearestResident(world, x, y, Math.sqrt(bd));
  if (one) consider(one, 'resident', one);
  return FOUND;
}

/** Whoever of the player's side stands in a machine's way is taken on first, whomever that machine was after (gates: movement.js). */
export function standInTheWay(world) {
  const { reach } = AI.inTheWay;
  const stop = (t, kind) => world.forEnemiesNear(t.x, t.y, t.radius + reach, (e) => {
    const def = ENEMIES[e.type];
    if (e.dead || e.target === t || isBusy(world, e) || (e.tk === 'site' && e.target?.door) || def.static || def.flying || def.strides || dist2(e.x, e.y, t.x, t.y) > (t.radius + def.radius + AI.inTheWay.gap) ** 2) return;
    e.target = t;
    e.tk = kind;
  });
  for (const a of world.allies) if (!a.dead) stop(a, 'ally');
  for (const s of world.sentries) if (breakable(s) && onFoot(s)) stop(s, 'sentry');
  for (const t of world.trucks) if (underWay(t)) stop(t, 'site');
}

/** All of them that can be walked up to, for the flow field: turrets up on a wall are not, but for the great guns that hold on alone, whose backs are open. */
export const oursOnFoot = (world) => [
  ...world.allies.filter((a) => !a.dead), ...world.sentries.filter((s) => breakable(s) && (onFoot(s) || s.alone)), ...world.structures.filter(standing), ...world.trucks.filter(underWay),
  ...world.trains.filter(atPlatform), ...(world.residents?.list ?? []).filter((p, i) => i % 6 === 0 && !p.dead && !p.child),
];
