// Furnaces: what burns for a screen. The core of a large base and every gate of the swarm's walls hold a list of them (`furnaces`) and stay
// shut until the last one is out. Event: furnaceDown {name (of what it fed), x, y, left, of}.

export const furnacesOf = (members) => members.filter((e) => e.type === 'furnace');

/** How many of an owner's furnaces still burn. */
export const burning = ({ furnaces }) => furnaces.reduce((n, f) => n + (f.dead ? 0 : 1), 0);

/** Tell of the furnaces of `owner` {name, lit, furnaces} that went out since the last step (`lit`: how many burned then). Returns how many still burn. */
export function tendFurnaces(world, owner) {
  const left = burning(owner);
  if (left < owner.lit) {
    for (const f of owner.furnaces) {
      if (!f.dead || f.told) continue;
      f.told = true;
      world.events.emit('furnaceDown', { name: owner.name, x: f.x, y: f.y, left, of: owner.furnaces.length });
    }
  }
  return (owner.lit = left);
}
