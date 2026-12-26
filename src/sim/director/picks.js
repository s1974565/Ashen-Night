// Perk picks (free play): a breather offers a few perks, the player takes one.
import { PERKS, PICKS } from '../../config/index.js';
import { applyPerk } from '../perks.js';

/** Offer PICKS.count perks not yet maxed (world.picks); `t` seconds to choose. */
export function offerPicks(world, t) {
  const pool = Object.keys(PERKS).filter((id) => (world.perks[id] || 0) < PERKS[id].max);
  const options = [];
  while (options.length < PICKS.count && pool.length) {
    const id = pool.splice(Math.floor(world.rng.next() * pool.length), 1)[0];
    options.push({ id, name: PERKS[id].name, desc: PERKS[id].desc, level: (world.perks[id] || 0) + 1 });
  }
  if (!options.length) return;
  world.picks = { options, t };
  world.events.emit('picksOffer', { options, t });
}

/** input.pick (0..2) takes an option; when the time runs out the first one is taken. */
export function updatePicks(world, input, dt) {
  const k = world.picks;
  if (!k) return;
  k.t -= dt;
  const wanted = k.options[input?.pick ?? -1];
  if (!wanted && k.t > 0) return;
  const { id, name } = wanted ?? k.options[0];
  world.picks = null;
  applyPerk(world, id);
  world.events.emit('picked', { id, name, level: world.perks[id] });
}
