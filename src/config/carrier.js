// The carrier: a transport that sets down on the ground what is too heavy to be dropped (sim/carriers.js).
export const CARRIER = {
  // s: to its place, on the ground until it lets go and lifts off, until it is out of sight; from, high: how far off and how high it comes in;
  // over: share of the way in after which it only sinks; tilt: radians its nose lifts as it brakes; turn: radians it turns as it leaves
  arrive: 8, wait: 0.7, leave: 7, from: 3000, high: 620, over: 0.72, tilt: 0.2, turn: 2.4,
  slant: 0.9, // radians off straight ahead it comes in at, so that it passes through the player's view
  search: { step: 24, reach: 260 }, // for open ground around its place
};
