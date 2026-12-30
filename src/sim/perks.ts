import type { World } from './types.ts';
// What makes the player's side stronger during a run: the perks of free play (world.perks) and mechs in reserve.
import { PERKS } from '../config/index.ts';
import { TAU } from '../core/math.ts';
import { scaled } from '../core/battle/heads.ts';
import { joinSquad } from './allies.ts';

/** One more (or `n` more) mechs in reserve. */
export function gainReinforcement(world: World, count = 1) {
  world.reinforce += count;
  world.events.emit('reinforceGain', { left: world.reinforce, n: count });
}

/** What each perk level changes (PERKS in config/game.ts); levels compound. */
const PERK: { [Key in keyof typeof PERKS]: (world: World, perk: typeof PERKS[Key]) => void } = {
  cannon: (world: World, perk) => { world.cannonMult *= 1 + perk.per; },
  feeder: (world: World, perk) => { world.cannonRateMult *= 1 + perk.per; },
  rockets: (world: World, perk) => { world.rocketCount += perk.per; },
  uplink: (world: World, perk) => { world.cooldownMult *= 1 - perk.per; },
  plating(world: World, perk) {
    world.mechMaxHp *= 1 + perk.per;
    const player = world.player;
    if (player.mode === 'mech') player.hp = player.maxHp = world.mechMaxHp;
  },
  squad(world: World, perk) {
    world.squadBonus += perk.per;
    const player = world.player, count = scaled(perk.join, world.swarm), joined = joinSquad(world, perk.ally, count, player.x, player.y, perk.ring, { turn: world.rng.next() * TAU });
    if (joined < count) gainReinforcement(world); // no room for all of them on the field
  },
  servo(world: World, perk) {
    world.speedMult *= 1 + perk.speed;
    world.dashCdMult *= 1 - perk.dash;
  },
  scope: (world: World, perk) => { world.critMult *= 1 + perk.per; },
  reserve: (world: World, perk) => gainReinforcement(world, perk.per),
};

/** Take one level of a perk: world.perks[id] counts levels. */
export function applyPerk<Kind extends keyof typeof PERKS>(world: World, id: Kind) {
  world.perks[id] = (world.perks[id] || 0) + 1;
  PERK[id](world, PERKS[id]);
}
