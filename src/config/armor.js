// Penetration (관통, `ap` on every weapon, blast and strike) against armour (장갑, ENEMIES[type].armor and its parts), both 0 to
// `top`: a higher level goes through in full, an equal one does the share `equal`, a lower one bounces off and does nothing.
// An aimed hit on a weak spot does `weak` times that, the same on every machine and whoever fires. Nothing else changes what a blow does.
// `ap` is not `pierce`, the number of bodies a round flies on through.
//   0 bare   1 light hull   2 machine guns   3 heavy guns   4 thick shell   5 rockets   6 a mountain's hide   7 bombs   8 the rail gun
export const ARMOR = {
  top: 8,
  equal: 0.65,
  weak: 2,
  rim: { from: 0.7, less: 1 }, // past this share of its radius a blast has lost this many levels
};
