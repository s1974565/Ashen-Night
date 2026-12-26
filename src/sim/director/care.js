// The care people take of what they hold, a gate or a building: however many are at it, it loses no more than so much a second, so its
// fall can be seen coming; left alone it is mended; the player hears of one that is going (event gateWarn {name, share, x, y}).

/** What a site may lose within one second. */
const lossLimit = (s) => s.maxHp * s.care.guard;

/** Site s is held from now on. care: {guard, repair: {after, rate}, warnAt} (config DEFENCE); `s.guard` is what it may lose right now (damageStructure). */
export function takeCare(s, care) {
  s.care = care;
  s.guard = lossLimit(s);
  return s;
}

export function tend(world, s, dt) {
  const most = lossLimit(s), { repair, warnAt } = s.care;
  s.guard = Math.min(most, s.guard + most * dt);
  s.calm += dt;
  if (s.calm > repair.after) s.hp = Math.min(s.maxHp, s.hp + s.maxHp * repair.rate * dt);
  const share = s.hp / s.maxHp, warned = warnAt.filter((w) => share <= w).length;
  if (warned > s.warned) world.events.emit('gateWarn', { name: s.name, share, x: s.x, y: s.y });
  s.warned = warned;
}
