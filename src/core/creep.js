// The carpet of growth around the mother of the nests: what the ground shows (sim/worldgen/growth.js) and what holds feet (sim/director/nests.js) have the same rim.

/** How far it reaches in the direction a. creep: {x, y, r, turn, lobes: [[how many, share], ...]} */
function creepReach({ r, turn, lobes }, a) {
  let k = 1;
  lobes.forEach(([n, share], i) => { k += share * Math.sin(n * a + turn * (i + 1.7)); });
  return r * k;
}

/** How deep (x, y) lies in it: over 0 inside, in units from the rim. */
export const creepDepth = (creep, x, y) => creepReach(creep, Math.atan2(y - creep.y, x - creep.x)) - Math.hypot(x - creep.x, y - creep.y);
