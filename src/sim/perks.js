// What makes the player's side stronger during a run: the perks of free play (world.perks) and mechs in reserve.
import { PERKS } from '../config/index.js';
import { TAU } from '../core/math.js';
import { scaled } from '../core/heads.js';
import { joinSquad } from './allies.js';

/** One more (or `n` more) mechs in reserve. */
export function gainReinforcement(world, n = 1) {
  world.reinforce += n;
  world.events.emit('reinforceGain', { left: world.reinforce, n });
}

/** What each perk level changes (PERKS in config/game.js); levels compound. */
const PERK = {
  cannon: (world, P) => { world.cannonMult *= 1 + P.per; },
  feeder: (world, P) => { world.cannonRateMult *= 1 + P.per; },
  rockets: (world, P) => { world.rocketCount += P.per; },
  uplink: (world, P) => { world.cooldownMult *= 1 - P.per; },
  plating(world, P) {
    world.mechMaxHp *= 1 + P.per;
    const p = world.player;
    if (p.mode === 'mech') p.hp = p.maxHp = world.mechMaxHp;
  },
  squad(world, P) {
    world.squadBonus += P.per;
    const p = world.player, n = scaled(P.join, world.swarm), joined = joinSquad(world, P.ally, n, p.x, p.y, P.ring, { turn: world.rng.next() * TAU });
    if (joined < n) gainReinforcement(world); // no room for all of them on the field
  },
  servo(world, P) {
    world.speedMult *= 1 + P.speed;
    world.dashCdMult *= 1 - P.dash;
  },
  scope: (world, P) => { world.critMult *= 1 + P.per; },
  reserve: (world, P) => gainReinforcement(world, P.per),
};

/** Take one level of a perk: world.perks[id] counts levels. */
export function applyPerk(world, id) {
  world.perks[id] = (world.perks[id] || 0) + 1;
  PERK[id](world, PERKS[id]);
}
