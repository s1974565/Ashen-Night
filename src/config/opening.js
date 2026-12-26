// The drop that opens every mission: the player's machine lets go of 등대 and falls to its start, seen from its own seat.
// Units and seconds as in the simulation; the path itself is core/opening.js.
export const OPENING = {
  hold: 0.9, fall: 2.9, brake: 1, // hanging at the ship's belly, falling ever faster, braking
  touch: 230, // units/s it still has when it hits the ground
  // any key or click hurries the rest: not in the first `deaf` s, `rate` times as fast until `until` s before the landing
  skip: { deaf: 0.5, rate: 8, until: 0.5 },

  // where it lets go: as high as the air lets the ground show (`clear` / fog density), within bounds; `calm`: share with reduced shake
  height: { clear: 0.66, least: 900, most: 1900, calm: 0.55 },
  behind: { share: 0.3, bend: 1.5 }, // and this share of the height behind the start, which it makes up early (power of the height left)
  // radians the seat tips down while hanging and falling; seconds it takes to tip after the release and to level out for the landing
  tilt: { hold: -0.26, fall: -0.92, over: 0.9, level: 1.2 },
  // the ship over the release point: the bay it hangs from, how far under it, seconds after the release until it leaves for its place
  // outside the arena, hull clarity this close
  berth: { bay: 1, gap: 60, leave: 1.05, clarity: 0.97 },

  fov: 10, // degrees wider at full speed
  shake: { fall: 0.17, brake: 0.3 }, // at full speed and at full thrust (as trauma²); the jolts are in RENDER.camera.shake
  follow: 8, // 1/s the drawn fall is pulled toward the simulation's steps
  knees: 0.16, // seconds until the legs are bent deepest; how deep follows from `touch`
  // streaks of air: box around the eye [wide, high], none closer than `near`, seconds of blur, brightness at `full` units/s, none below share `from`
  wind: { lines: 48, box: [420, 320], near: 34, blur: 0.035, width: 0.32, gain: 0.3, full: 900, from: 0.12, color: '#b9cbdc' },
  // the flames of the brake: place beside the eye, size, seconds to full; light; dust [radius, puffs] every so many s from this height down
  thrust: { ahead: 16, side: 24, down: 22, length: 90, width: 5, gain: 1.6, rise: 0.15, color: '#a8d8ff', light: 0.9, lightReach: 420,
    dust: [60, 7], every: 0.06, reach: 420 },
  // ring [radius, s], dust [radius, puffs], sparks [count, speed]; step: as hard as so many footsteps
  landing: { ring: [210, 0.75], dust: [100, 20], sparks: [34, 420], color: '#ff9a50', light: 1.4, step: 4 },
};
