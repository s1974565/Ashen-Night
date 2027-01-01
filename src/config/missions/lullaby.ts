// The song that Echo sings over the radio on the last night, if Echo is still alive: once, when all is lost. How the swarm slows down and listens (TRANCE, sim/enemies/trance.ts), and what
// goes before the song and comes after it (LULLABY, sim/director/lullaby.ts); how it sounds: SOUND.song, how it looks: RENDER.atmosphere.hush. s, units, rad.

/**
 * A sound that the swarm listens to. It runs outward in all directions from where it is made and is over the whole field in `over` s. A machine that it reaches takes up to `ragged` s to notice and slows down within
 * `slow` s to `crawl` of its pace. A beam that burns then dies down within `beam` s. When it is over they come to one by one within `stir` s, and are at their full pace `wake` s later; none
 * of them strikes or shoots within its first `rest` s.
 */
export const TRANCE = { over: 3.6, ragged: 0.6, slow: [1.4, 3], crawl: 0.05, beam: 0.6, stir: 4, wake: 4.4, rest: 1 };

export const LULLABY = {
  plea: 25, // of despair on the radio, until Echo is listened to
  lead: 3, // from Echo's last word until the sound sets out
  hush: 4.6, // from there until the first note: it runs over the field, and the fight fades away
  song: 25.2, // the whole recording
  charge: 4.5, // into the song: the radio calls for everything at once
  dazed: 0.6, // from the last note until the first of them comes to
  awake: { near: 1600, rapt: 0.1, share: 0.75 }, // so large a share of those so near to the player has to be no further gone than that before anybody says that they wake
  after: 12, // from when all of them are awake until somebody sees how many more come; the radio still speaks of the song for up to 20 s in the longest language, and a line waits for 16 at most (RADIO_RATE.read)
  count: 17, // from there until somebody sees that guns have fallen
  beaten: 14, // from when all of them are awake until the line counts as lost at the earliest: the song changes nothing
};
