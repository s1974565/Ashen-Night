// The care people take of what they hold, a gate or a building: however many are at it, it loses no more than so much a second, so its
// fall can be seen coming; nobody mends it while the fight goes on; the player hears of one that is going (event gateWarn {name, share, x, y}).

/** What a site may lose within one second. */
const lossLimit = (s) => s.maxHp * s.care.guard;

/** Site s is held from now on. care: {guard, warnAt} (config DEFENCE); `s.guard` is what it may lose right now (damageStructure). */
export function takeCare(s, care) {
  s.care = care;
  s.guard = lossLimit(s);
  return s;
}

/** Has the hull of `s` just come down to another of the shares at which one hears of it? s.warned: how many of them it is below. */
export function nowWarned(s, share, warnAt) {
  const before = s.warned;
  s.warned = warnAt.filter((w) => share <= w).length;
  return s.warned > before;
}

export function tend(world, s, dt) {
  const most = lossLimit(s), { warnAt } = s.care;
  s.guard = Math.min(most, s.guard + most * dt);
  s.calm += dt;
  const share = s.hp / s.maxHp;
  if (nowWarned(s, share, warnAt)) world.events.emit('gateWarn', { name: s.name, share, x: s.x, y: s.y });
}
