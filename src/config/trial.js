// The trial page: every night and mode is open from the start, a past night and a free mode have parts for everything there is, and what it stores stays apart from
// the game's. The story is the same.

/** {stored, titles}, which the build writes in place of TRIAL_PAGE (trial.mjs); null in the game and in node. */
export const TRIAL = typeof TRIAL_PAGE === 'undefined' ? null : TRIAL_PAGE;

/** How the keys begin under which anything is stored. */
export const STORED = TRIAL?.stored ?? 'ashen-night';
