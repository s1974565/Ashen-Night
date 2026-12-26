// Side objectives: optional jobs on the map with a reward (sim/director/sides.js).

/**
 * Side objectives (world.sides): optional jobs on the map with a reward. Hold kinds fill `progress` while the player
 * stands inside r and fewer than SIDE_RULES.contest machines are in it; `limit` s to finish (0: none). `near`:
 * 'building' puts it at a house or block (r grows by the footprint). `guard`: machines already at the site. `score`: free-play points.
 * reward.kind: squad (stopped machines wake and join; for those the field has no room for a mech goes into reserve), strike (a free
 * salvo on the swarm nearby, cooldowns cut), salvage, reinforce. `some`, `none`: its name when only part of it could be given.
 */
export const SIDES = {
  survivors: {
    name: '멈춘 경기갑 재가동', hold: 9, r: 80, limit: 150, near: 'building', guard: { mite: 8, leaper: 1 }, score: 150,
    reward: { kind: 'squad', name: '경기갑 합류', amount: 5, ring: 40, some: '경기갑 {n}기 합류', none: '예비 기갑 확보' },
  },
  beacon: {
    name: '방공 표지 재점화', hold: 10, r: 80, limit: 180, guard: { mite: 6, beetle: 1 }, score: 120,
    reward: { kind: 'strike', name: '무상 포화 지원', strike: 'barrage', cut: 0.35, none: '지원 대기 시간 단축' },
  },
  cache: {
    name: '자료 회수', hold: 6, r: 70, limit: 200, guard: { mite: 5 }, score: 100,
    reward: { kind: 'salvage', name: '부품 +40', amount: 40 },
  },
};

/** Where side objectives go and how they resolve (sim/director/sides.js). */
export const SIDE_RULES = {
  dist: [550, 1300], // from the player when the job comes up
  edge: 180, // kept this far inside the arena
  clear: 45, // free radius around an open-ground site (an enemy site uses its body radius)
  contest: 3, // this many machines inside the circle pause the progress
  guardRing: [110, 220],
  buildings: ['house', 'shop', 'church', 'barn', 'apartment', 'building', 'warehouse'],
  strikeReach: 800, // a free strike falls on the machine nearest the site within this
  strikeMargin: 60, // and its outermost blast stays this far from the player
  linger: 4, // s a finished or failed job stays in world.sides (HUD fade)
};
