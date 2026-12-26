// What the battlefield itself does: storm lightning and the names of places.

/** Storm weather: telegraphed lightning (sim/director.js). Strikes favour tall things and the player's surroundings. */
export const STORM = {
  every: [7, 15], // s between strikes at full intensity (longer when the storm is weaker)
  warn: 1.2, // s of crackling telegraph before the bolt lands (never under FAIRNESS.minTelegraph)
  radius: 70,
  ap: 6,
  damage: 220, // enemies and obstacles; the player takes it as friendly fire (FAIRNESS.friendlyFireFrac cap)
  knock: 300,
  nearPlayer: 0.45, // chance a strike lands in the ring around the player (drama), otherwise anywhere in the arena
  ring: [240, 650],
  tallSnap: 220, // a strike jumps to the tallest obstacle within this distance
  tallMin: 150, // obstacles at least this tall attract lightning
};

/** Named zones (map.zones): how the player's arrival is announced. */
export const ZONE_RULES = {
  check: 0.25, // s between zone checks
  repeat: 25, // s before the same zone is announced again
};
