// The way out of free play: a dropship the player may call once the waves allow it (world.extract).
import { ENDLESS, SIDE_RULES, STRIKE_RULES } from '../../config/index.js';
import { dist2 } from '../../core/math.js';
import { explode } from '../combat.js';
import { shieldOver } from '../shields.js';
import { findSpot } from '../spawn.js';
import { startAssault } from './assault.js';
import { endlessScore, extractMult } from './result.js';

/** The dropship is on its way or waiting. */
export const extracting = (world) => ['inbound', 'boarding'].includes(world.extract?.state);

/** Call the dropship (input.extract) once the waves allow it; it lands, waits, and boards a player inside its circle. */
export function updateExtract(world, input, dt) {
  const X = ENDLESS.extract, p = world.player;
  let x = world.extract;
  if (x && x.state === 'failed' && (x.linger -= dt) <= 0) x = world.extract = null;
  world.canExtract = world.status === 'running' && world.endless.wave >= X.minWave && (!x || x.state === 'failed')
    && world.time >= world.extractRetry && p.mode !== 'dropping';
  if (input?.extract && world.canExtract) x = callShip(world);
  if (!x || x.state === 'failed' || world.status !== 'running') return; // nobody is picked up from a lost battle
  x.t -= dt;
  if (x.state === 'inbound') {
    if (x.t <= 0) land(world, x);
    return;
  }
  x.holding = p.mode !== 'dropping' && dist2(p.x, p.y, x.x, x.y) < x.r * x.r;
  if (x.holding) x.board = Math.min(1, x.board + dt / X.board);
  if (x.board >= 1) {
    x.state = 'done';
    world.status = 'won';
    world.events.emit('extracted', { score: endlessScore(world), mult: extractMult(world), x: x.x, y: x.y });
    world.events.emit('missionWon', { extracted: true });
  } else if (x.t <= 0) {
    x.state = 'failed';
    x.linger = X.linger;
    world.extractRetry = world.time + X.retry;
    world.events.emit('extractFail', { x: x.x, y: x.y, retry: X.retry });
  }
}

function callShip(world) {
  const X = ENDLESS.extract, p = world.player;
  const spot = findSpot(world, p.x, p.y, X.dist, X.clear, SIDE_RULES.edge, 30), [x, y] = spot && !shieldOver(world, ...spot) ? spot : [p.x, p.y];
  world.extract = { x, y, r: X.r, t: X.inbound, total: X.inbound, state: 'inbound', board: 0, holding: false, linger: 0 };
  world.canExtract = false;
  world.events.emit('extractCall', { x, y, t: X.inbound, r: X.r });
  startAssault(world, X.breach);
  return world.extract;
}

/** The ship clears its pad as it comes down. */
function land(world, x) {
  const X = ENDLESS.extract;
  x.state = 'boarding';
  x.t = x.total = X.window;
  explode(world, x.x, x.y, x.r, X.landDamage, { ap: STRIKE_RULES.podAp, knock: X.landKnock, source: 'dropship', spareFuel: true });
  world.events.emit('extractArrive', { x: x.x, y: x.y, t: x.t, r: x.r });
}
