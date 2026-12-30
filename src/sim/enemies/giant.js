// 산괴: strides in from beyond the border, takes on the gate of a line that is held and otherwise the player, and reels each time a slab of
// its hull breaks away. Its strikes from afar are fired apart from its body (volleys.js).
import { ENEMIES, GIANT } from '../../config/index.js';
import { cancelHazards } from '../hazards.js';
import { handful, setState } from './body.js';
import { boss, pour } from './heavies.js';

const { slabs: S } = GIANT;

/** Slabs it has lost at this share of its hull. */
const lostAt = (share) => S.at.filter((s) => share <= s).length;

/** A slab breaks away: whatever it was about to do ends there, and a pack pours out of its flank. Emits `giantHurt {x, y, enemy, slabs (lost so far), left}`. */
function reel(world, e, lost) {
  e.slabs = lost;
  cancelHazards(world, e);
  setState(e, 'stagger', S.stagger);
  world.events.emit('giantHurt', { x: e.x, y: e.y, enemy: e.type, slabs: lost, left: S.at.length - lost });
  pour(world, e, ENEMIES[e.type], handful(world, S.pack.n[lost - 1], S.pack.mix), S.pack.mix);
}

export function giant(world, e, def, dt) {
  const lost = lostAt(e.hp / e.maxHp);
  if (lost > e.slabs) reel(world, e, lost);
  boss(world, e, def, dt);
}
