// Penetration (관통, `ap` on every weapon, blast and strike) against armour (장갑, ENEMIES[type].armor and its parts), both 0 to
// `top`: a higher level goes through in full, an equal one does the share `equal`, a lower one bounces off and does nothing.
// An aimed hit on a weak spot does `weak` times that, always, whoever fires and whatever it meets. Nothing else changes what a blow does.
// A round that goes off has two of them: `ap` for the body it lands on, `apBlast` for all that stand around it (the same where a row names none).
// `ap` is not `pierce`, the number of bodies a round flies on through.
//   0 bare   1 light hull   2 machine guns   3 heavy guns   4 thick shell   5 rockets, the hide of the colossus and the giant   6 shells and bombs   7 the Sunlance, the fleet   8 the rail gun
export const ARMOR = {
  top: 8,
  equal: 0.65,
  weak: 2,
  scutes: { beside: 0.3, above: 0.4 }, // share of a rocket's blast that the plates beside the one it met take; share each takes of a blast right on top of them all (sim/combat/scutes.ts)
};
