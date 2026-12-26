// 산괴, the walking mountain (its body is ENEMIES.massif): when it comes, how it walks in from beyond the horizon, what it does to a line
// that is held, how its hull comes apart, and the strikes the swarm calls through it (sim/director/giant.js, sim/enemies/giant.js,
// sim/enemies/volleys.js).

export const GIANT = {
  enemy: 'massif',
  first: 4,
  /**
   * By night or mode: chance that it comes (the campaign's seed decides), s into the night when it shows on the horizon (`at`), or, with
   * `walls`, s after so many of the swarm's have fallen, and again {chance, rest}: another one, `rest` s after the first has fallen.
   * escort: bosses of `type` at its command. It
   * comes once no more than `after` of them are left on the field, `count` walk in `ahead` of it, `apart` from each other; while it
   * stands `more` follow, one every `every` s and never above `most` on the field.
   * The fourth night is where the story brings it in: nobody has seen one before (`first`), so it has no name yet.
   */
  when: {
    4: { chance: 1, at: [55, 65] },
    5: { chance: 0.6, at: [50, 80] },
    6: { chance: 1, walls: 2, at: [14, 20] },
    7: { chance: 1, at: [185, 195], escort: { type: 'colossus', after: 1, count: 2, ahead: 480, apart: 700, more: 1, every: 45, most: 3 } },
    defence: { chance: 0.85, at: [105, 130], again: { chance: 0.6, rest: 75 } },
    breach: { chance: 1, walls: 2, at: [14, 20], again: { chance: 0.5, rest: 120 } },
  },
  called: { chance: 0, at: [55, 80] }, // a night it is only sent into (buildWorld's `giant` option)
  free: { first: 210, every: 40, chance: 0.3, step: 0.2, rest: 240 }, // free play rolls for it: each no makes the next one likelier
  retry: 10, // s until it tries again while another boss or a horde has the field
  lastCall: 150, // with less than this until dawn it stays away
  /**
   * Its way: it first shows about `seen` from the player, `out` [least, most] beyond the border, in a valley whose mouth is at least
   * `minDist` away, and strides in at `pace` × its speed.
   */
  way: { seen: 6600, out: [1500, 5200], minDist: 1500, pace: 1.6 },
  /** At a line that is held it plants itself before the nearest gate: `off` [to the west of its middle, in front of it], within `near` of that place and `aim` rad of facing it. */
  siege: { off: [225, 235], near: 45, aim: 0.15 },
  /** Shares of its hull at which a slab of it breaks away: it reels for `stagger` s and drops what it was about to do. From `bare` slabs on its shell counts one level less. */
  slabs: { at: [0.75, 0.5, 0.25], stagger: 3.6, bare: 2 },

  /**
   * The strikes it calls down on the player, one kind at a time and never the same twice in a row. first: s after it is seen; pause: s
   * between two, nearer than `near` and from farther off, × `rage` below the enrage share of its hull; flight: s a shot is in the air,
   * by its way; each round is aimed anew at where the player stands. Per kind: rounds, gap (s between them), then its pattern and what
   * lands: r, damage, burn {time, dps} (stays on the ground), brood {type, count} (climbs out of it).
   */
  volley: {
    first: 9, near: 2400, pause: { near: [7.5, 10.5], far: [10, 14] }, rage: 0.6,
    flight: { speed: 1750, least: 2.1, most: 3.4 },
    kinds: {
      // a rain of spores over a wide area: always room to walk between two of them (`apart`)
      spore: { rounds: 3, gap: 1.35, count: 13, scatter: 540, apart: 218, stagger: 0.07, r: 80, damage: 45 },
      // a line that walks over the ground: the first along the giant's own heading, the next across it (`turn`, rad)
      trail: { rounds: 3, gap: 1.5, count: 11, step: 150, turn: 1.15, stagger: 0.13, r: 98, damage: 75 },
      // burning resin: one at the player's feet, the others on a ring around it with wide ways out between them
      resin: { rounds: 1, gap: 0, count: 4, ring: [330, 430], stagger: 0.22, r: 118, damage: 45, burn: { time: 7, dps: 45 } },
      // husks that burst and let mites out
      husk: { rounds: 1, gap: 0, count: 5, ring: [260, 480], stagger: 0.25, r: 88, damage: 55, brood: { type: 'mite', count: 7 } },
    },
  },
};
