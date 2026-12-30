import type { Catalog, Tuning } from '../records.ts';
// 산괴, the walking mountain (its body is ENEMIES.massif): when it comes, how it walks in from beyond the horizon, what it does to a line
// that is held, how its hull comes apart, and the strikes the swarm calls through it (sim/director/giant.ts, sim/enemies/heavies.ts,
// sim/enemies/volleys.ts).

/** What the player can see of something large and far off (sim/sight.ts): more than `share` of its height in view, and one may speak of it; looked at again every `every` s; gap: s between the first word of a giant and the next, that it is here; other: s until the second of two may be spoken of. Within `near` of the eye it looks every `step` along the line, houses and walls too, beyond every `stride`, at the land alone. */
export const SIGHT = { share: 0.25, every: 0.25, gap: 5, other: 8, near: 480, step: 16, stride: 48 };

const giantConfig = {
  enemy: 'massif' as const,
  // So large that no strike fells it at once, and that the player's side does not bring it down while they look on: whatever comes down on it and all that others fire at it take at most `burst` of its hull in one go, and then `rate`
  // of it a second; the share grows back at that pace. The player's own guns and rockets are free of it, and so is everybody once the fleet is called.
  guard: { burst: 0.16, rate: 0.003 },
  first: 4,
  /**
   * By night or mode: chance that it comes (the campaign's seed decides), s into the night when it shows on the horizon (`at`), or, with
   * `walls`, s after so many of the swarm's have fallen, with `stage`, after that one of the last night has begun (FINALE), and again {chance, rest}: another one, `rest` s after the first has fallen. count: how many come together, each through a valley of its own as far as there are any (GIANT.way), on a night of the tide side by side with so many colossi `around` them, one if left out. rises: it lay out there like one of the dead machines and takes so many s to get up before it walks. lies: from the first minute it lies in plain view on the heights over the mouth of the valley (`lair`), as one of the mountains.
   * close: the first of them gets up out of the ground right behind the innermost base (`beside`), the others set off from afar as it does.
   * On a night of the tide (config/missions/tide.ts) it does not wait for a field without bosses.
   * owed: the night is about it. It comes at its time whoever else is on the field, there is no dawn before it has fallen (then after `dawn` s), and once it has nobody new sets off. stir: s before it gets up in which the ground trembles.
   * walk: s from its bed to the border, at an even pace, but for as long as it stands and fires on its way down. escort: share of the night's stream that sets off while it is out there, by level.
   * A `chance` of 0 takes it out of a night altogether: dawn comes by the clock then.
   * The night at the dam (4) is where the story brings it in: nobody there has seen one before (`first`).
   */
  when: {
    4: { chance: 1, at: [235, 245], owed: true, stir: 6, lies: true, rises: 4, walk: 20, escort: { story: 0.25, normal: 0.25, hard: 1 } },
    6: { chance: 1, walls: 3, at: [10, 10], rises: 5, count: 2, close: true },
    7: { chance: 1, stage: 'flood', at: [1, 1], count: 2, around: 5 },
    defence: { chance: 0.85, at: [105, 130], lies: true, rises: 8, again: { chance: 0.6, rest: 75 } },
    breach: { chance: 1, walls: 3, at: [10, 10], rises: 5, count: 2, close: true, again: { chance: 0.5, rest: 120 } },
  },
  called: { chance: 0, at: [55, 80] }, // a night it is only sent into (buildWorld's `giant` option)
  free: { first: 210, every: 40, chance: 0.3, step: 0.2, rest: 240 }, // free play rolls for it: each no makes the next one likelier
  retry: 10, // s until it tries again while another boss or a horde has the field
  dawn: 14,
  lastCall: 150, // with less than this until dawn it stays away
  /**
   * Its way: it first shows about `seen` from the player, `out` [least, most] beyond the border, in a valley whose mouth is at least
   * `minDist` away, and strides in at `pace` × its speed. With the tide it comes over the plain, as its great assault (TIDE.giants). apart: units between two that
   * walk in side by side, behind: how far each may lag for every other one, later: s after which the next one gets up.
   * rises: s in which one breaks out of the plain, so far ahead of its place among those who walk in that it is where it would be once it stands.
   */
  way: { seen: 6600, out: [1500, 5200], minDist: 1500, pace: 1.6, apart: 620, behind: 390, later: 3.5, rises: 8 },
  /**
   * Where one that comes `close` gets up: behind the base as one comes to it from the wall before, so far from its middle [least, most], as straight behind as can be, no more than `rough` between the highest and the lowest ground under it, and where few of the player's
   * side stand within `clear`. They have the `stir` s to walk off in which the ground trembles before it shows.
   */
  beside: { base: [820, 1100], rough: 260, clear: 460, stir: 6 },
  /**
   * Where one that `lies` does so (sim/worldgen/lair.ts), `shows` of its height out of the ground, until it climbs down to the floor of the valley `down` before the border: beyond the border to the north, beside
   * its valley by `beside` [least, most] and `out` [least, most] beyond, looked at every `step`, on a back of the mountains `foot` [least, most] high that is even out to back[0] around it and falls to the land as
   * it was at back[1] (rough: its rim runs in and out by so much, over so much; crags: [height, width] of the broken rock on its sides; keeps: share of the old ups and downs left on it). It is the place that those who hold the lines see best (at their doors, `behind`
   * them and `round` the core; more than `well` of it counts no further, and less the steeper they have to look up: `over` [none taken off, nothing left], height by distance), `moved` off for every unit of height the land has to change.
   */
  lair: {
    shows: 0.5, down: 500, beside: [1300, 3100], out: [250, 1250], step: 200, foot: [500, 1600],
    back: [420, 1000], rough: [320, 420], crags: [520, 330], keeps: 0.12, moved: 0.0004, behind: [46, 260],
    round: 280, well: 0.6, over: [0.45, 0.9]
  },
  /**
   * How it falls apart: at these shares of its hull a slab of it breaks away. It reels for `stagger` s, drops what it was about to do, and a pack pours out of its flank (n machines by slab; mix: their weights). Where the slab was
   * (`wounds` in VISUALS.giants) its shell is torn open for good and counts as level `torn`.
   */
  slabs: { at: [0.92, 0.7, 0.42], stagger: 6, torn: 4, pack: { n: [70, 95, 120], mix: { mite: 40, leaper: 1, bomber: 1 } } },

  /**
   * The strikes it calls down on the player, one kind at a time and never the same twice in a row. first: s after it is seen; reach: how far whoever they are for may be away (ENEMY_AI.marks); retry: s until it looks again where nobody is a mark; pause: s
   * between two, nearer than `near` and from farther off, × `rage` below the enrage share of its hull; flight: s a shot is in the air,
   * by its way; each round is aimed anew, by `lead` at where whoever it is for will be if they go on as they go now (share of their way until it lands, at most so far ahead): one who keeps running one way runs into it, one who turns or stops is out of it. Per kind: rounds, gap (s between them), then its pattern and what
   * lands: r, damage, burn {time, dps} (stays on the ground), brood {type, count} (climbs out of it).
   */
  volley: {
    first: 9, retry: 1, near: 2400, reach: 4200, pause: { near: [7.5, 10.5], far: [10, 14] }, rage: 0.6, lead: { share: 0.9, most: 620 },
    flight: { speed: 1750, least: 2.1, most: 3.4 },
    kinds: {
      // a rain of spores over a wide area: always room to walk between two of them (`apart`)
      spore: { rounds: 3, gap: 1.35, count: 26, scatter: 840, apart: 218, stagger: 0.07, r: 80, damage: 45 },
      // a line that walks over the ground: the first along the giant's own heading, the next across it (`turn`, rad)
      trail: { rounds: 6, gap: 1.1, count: 11, step: 150, turn: 1.15, stagger: 0.13, r: 98, damage: 75 },
      // burning resin: one at the player's feet, the others on a ring around it with wide ways out between them
      resin: { rounds: 1, gap: 0, count: 8, ring: [420, 680], stagger: 0.14, r: 118, damage: 45, burn: { time: 7, dps: 45 } },
      // husks that burst and let mites out
      husk: { rounds: 1, gap: 0, count: 10, ring: [430, 760], stagger: 0.15, r: 88, damage: 55, brood: { type: 'mite', count: 7 } },
    },
  },
} satisfies Tuning;
export const GIANT = giantConfig as typeof giantConfig & { when: Catalog<typeof giantConfig.when> };
