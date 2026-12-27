// The carrier: a transport from the ship that sets down on the ground what is too heavy to be dropped (sim/carriers.js).
export const CARRIER = {
  // s: from the hangar to its place, on the ground until it lets go and lifts off, back to the hangar; over: share of the way in after which it
  // is above its place and only sinks, from `hover`; brake: how much of its speed it has at the start of the way in; haste: how late it gathers
  // speed on the way home; tilt: radians its nose lifts as it brakes
  arrive: 9.5, wait: 0.7, leave: 9, over: 0.72, hover: 330, brake: 2.2, haste: 2.6, tilt: 0.2,
  search: { step: 24, reach: 260 }, // for open ground around its place
};
