import type { Tuning } from '../records.ts';
// The carriers: heavy transports from the ship (sim/carriers.ts). One sets down on the ground what is too heavy to be dropped; once a night is won one takes the player home
// (sim/director/lift.ts), and others fetch the machines of the player's side that are left (sim/director/ferry.ts): the tanks with the same grip, the rest in a hold.
export const CARRIER = {
  // s: from the hangar to its place, on the ground until it lets go and lifts off, back to the hangar; over: share of the way in after which it
  // is above its place and only sinks, from `hover`; brake: how much of its speed it has at the start of the way in; haste: how late it gathers
  // speed on the way home; climb: share of the way home in which it goes straight up by `hover`; tilt: radians its nose lifts as it brakes
  arrive: 10.5, wait: 1.1, leave: 10, over: 0.7, hover: 560, brake: 2.2, haste: 2.8, climb: 0.4, tilt: 0.14,
  search: { room: 95, step: 30, reach: 420 }, // for open ground around its place: free of anything within `room`, or at least where its load fits
  apart: [3.1, 4.4, 2.6], clear: 300, // several with a load set out one after the other, so many s between two, in turn, that no two do the same at once; and none comes down so near the place of another
  bob: [5, 2.6, 0.012], // while it hangs over a place: units up and down, s for once, radians it rolls
  rest: { ease: 1.4, push: 0.3 }, // one that stands on the ground lets its engines sink to this share of their push, and brings them up again, over so many s
};

/** The ride home (world.lift). Lengths in units, times in s. */
export const PICKUP = {
  hull: { along: [235, 130], top: 115, turns: 12, walled: 900 }, // room it needs up there: half its length and width, how high over the ground its place no rock may stand in it, headings tried; walled: what speaks against a place without
  hover: 58, // what it takes along hangs so far over the ground: its belly is then some 14 m up, and one walks in under it
  // Where: so far from the player, level (no more than `level` between any two points `foot` around the middle), nothing at all within `clear`, nothing
  // taller than `low` within `span`, no roof, wire or mast within `under`, nobody within `people` (standing or fallen), `edge` inside the arena, a way there no longer than `detour` times the straight one.
  // It hangs in the open: it goes farther from the player rather than into a tight spot. room: so much of it is `wanted` around the place, up to walls, rock higher than `rise` (looked for in so many `turns`, `step` by `step`) and the largest
  // machines that lie there; `worth`: each unit short of that is as bad as so many units farther. By such a wreck it comes down only where there is nothing else. hidden: what speaks against that, or against one between the place and the player. around: so far from the place that a map names for it (anchors.pickup), where it has one.
  near: [300, 2200], best: 420, room: { wanted: 500, worth: 4, rise: 100, turns: 16, step: 50 }, hidden: 5000, around: [0, 1000], foot: 70, level: 16, clear: 80, low: 90, span: 250, people: 120, under: 235, edge: 260, detour: 3, turns: 24, rings: 15,
  // It comes down to no giant: while one that walks is within `reach` of its place, it waits `high` over it, `time` s at most in all; ease: s to get up there or down from there.
  // covered: on the night on which the fleet fires at all of them they have to come much nearer, and it waits hardly at all.
  wait: { reach: 2000, high: 1700, time: 60, ease: 6, covered: { reach: 1000, time: 15 } },
  r: 85, // of the circle under it in which it takes hold of the player
  board: 2.4, leak: 1.2, // s under it until it does; s in which that is forgotten outside
  reel: { time: 2.1, latch: 0.75, jerk: 10 }, // from there until it carries the player: the cables are down at `latch`, and the slack goes with a jerk of so many units
  // the way up, straight from where it hung: `rise` units in `time`, at an even speed once it has gathered way over the first `gather` of it; still: share of it after which nothing sways any more; fade: s of darkness at the end;
  // deaf: s before the key may cut it short; meanwhile the head sinks at `turn` (1/s) until it looks `down` (radians), unless the player moves it
  ride: { time: 16, rise: 5500, gather: 0.35, still: 0.08, fade: 1.8, deaf: 1, turn: 0.7, down: -0.42 },
  calm: { reach: 1100, after: 4 }, // the battle is over for the player s after the last machine that is after them was within reach
} satisfies Tuning;

/**
 * The carriers that fetch the machines that are left (world.ferry). Lengths in units along the hull (ahead of its middle: +), times in s.
 */
export const FERRY = {
  most: 4, apart: 1.3, // on the field at once, the player's own not counted; s between two that set out, and between two that lift off
  look: 1, // s between two looks for machines that nobody comes for yet
  // the hold: `lanes` so far beside its middle, `places` in each, `pitch` apart from `front` back: as close as they stand without touching; how many a machine takes (the others: 1); reach: those of one load stand no farther apart than that
  hold: { lanes: [-28, 0, 28], places: 12, pitch: 18, front: 106, takes: { walker: 2 }, reach: 1500 },
  // its floor over the ground, the hinge of the ramp behind it, half the breadth and the length of that; shut: radians it is folded up by; time: s it takes to open or shut
  ramp: { floor: 15, hinge: -130, half: 42, long: 80, shut: 1.38, time: 1.7 },
  hull: { ahead: 150, half: 60, top: 165 }, // what stands on the ground bars the way: from the hinge to so far ahead, half its breadth, height
  // They wait in rows behind the ramp until it is open: the first `behind` its foot, rows and files so far apart, `abreast` in a row. Behind the hull and within `home` of it they no longer need a way. Whoever stands where it comes down, or within `room` of there, steps out to `aside` of its middle.
  // One may go up as it is within `foot` of it and the one before it in its lane is `gap` ahead of its body, at `pace` × its speed.
  crew: { behind: 90, row: 36, file: 36, abreast: 6, home: 540, aside: 125, room: 40, foot: 34, gap: 3, pace: 0.8 },
  patience: { most: 24, idle: 9 }, // s with the ramp open after which it leaves, or s after the last one went up, whoever is still on the way; a carrier with a grip then comes for each of them where it stands
  // Where one with a hold stands. Rings `ring` apart with `turns` places each around the middle of its load, `headings` tried at each. Nothing stands or lies in the way at the points `body` of its hull ([ahead, right], in circles
  // of `clear`), nothing taller than `low` under its engines and its ends, `wings` (circles of `reach`), no roof, wire or mast within `under` of the points `over`. `apart` from the next one and from the player's own, `player` from the
  // player, `edge` inside the arena. rounds: as long as nothing is found, as many `rings` of ground that differs by no more than `level` under it, and behind its ramp by `step` from there; bare: nothing that `gives` either:
  // that it throws over as it comes down, `flattens` s before it stands. hovers: over rough ground it does not stand at all but holds itself as high as the highest of it, and only its ramp touches down; the brows and walls of the `land`
  // are in nobody's way there but the land's own.
  site: {
    ring: 100, turns: 20, headings: 10, clear: 36, low: 55, reach: 60, under: 150, apart: 480, player: 260, edge: 300,
    rounds: [{ rings: 9, level: 14, step: 24, bare: true }, { rings: 20, level: 20, step: 28 }, { rings: 20, level: 36, step: 28 }, { rings: 20, level: 300, step: 28, hovers: true }],
    gives: ['tree', 'bush', 'fence'], land: ['crag'], flattens: 1.3,
    body: [[130, 0], [130, 45], [130, -45], [65, 45], [65, -45], [0, 0], [0, 45], [0, -45], [-65, 45], [-65, -45], [-130, 0], [-130, 45], [-130, -45], [-200, 0]],
    wings: [[115, 134], [115, -134], [-115, 134], [-115, -134], [210, 0], [0, 110], [0, -110], [-215, 50], [-215, -50]], over: [[110, 0], [-110, 0]],
  },
  grip: {
    search: { step: 30, reach: 420 }, rooms: [170, 95], near: 16, time: 11
  }, // a tank drives to open ground within reach, with room for all of the hull or at least for what hangs under it; it is taken once it is so near its place, or after so many s
  beset: { reach: 900, time: 40 }, // none sets out for a place with machines of the swarm so near, for so many s at most
  under: { room: 90, time: 6 }, // one with a hold stays over its place while the player is within so much of its hull, s at most
} satisfies Tuning;
