// The country between the places a recipe names: hamlets, farms, camps, yards and ruins where there is still room, each
// on a lane to the nearest road, so there is somewhere to go in every direction.
import { COUNTRY, PLAN } from '../../config/worldgen.js';
import { MAP_RULES } from '../../config/maps.js';
import { baseGround } from './context.js';
import { polyDist } from './grid.js';
import { findSpot, makeSite, siteAvoid } from './plan.js';

/** Distance from (x, y) to the edge of the nearest place: settlement, base or the start. */
export function roomAt(ctx, x, y) {
  const places = [...ctx.sites, ...baseGround(ctx.anchors)];
  const [px, py] = ctx.anchors.player;
  return places.reduce((m, p) => Math.min(m, Math.hypot(x - p.x, y - p.y) - p.r), Math.hypot(x - px, y - py) - MAP_RULES.startClear);
}

function siteFree(ctx, x, y, r, avoid) {
  const [px, py] = ctx.anchors.player, road = ctx.anchors.road;
  return Math.hypot(x - px, y - py) > COUNTRY.fromStart + r && roomAt(ctx, x, y) > r + PLAN.siteGap
    && !avoid.some(([ax, ay, ar]) => Math.hypot(x - ax, y - ay) < ar + r)
    && !(road && polyDist(road.pts, x, y) < MAP_RULES.roadClear + r * 0.8)
    && !ctx.legs.some((leg) => leg.straight && polyDist(leg.way, x, y) < r)
    && !ctx.rivers.some((rv) => polyDist(rv.pts, x, y) < rv.half + r)
    && !ctx.lakes.some((l) => Math.hypot(x - l.x, y - l.y) < l.r * 1.3 + r);
}

/** Settle the open country: one place per COUNTRY.area of arena (those of the recipe count), each linked to the road network. */
export function* planCountry(ctx) {
  const C = COUNTRY, kinds = C.kinds[ctx.biomeId], avoid = siteAvoid(ctx);
  if (!kinds || ctx.recipe.country === false) return;
  for (let left = Math.round((ctx.w * ctx.h) / C.area) - ctx.sites.length; left > 0; left--) {
    yield;
    const type = ctx.rng.weighted(kinds), r = ctx.rng.range(...C.radius[type]);
    const spot = findSpot(ctx, r + C.edge, (x, y) => siteFree(ctx, x, y, r, avoid), {
      score: (x, y) => Math.min(roomAt(ctx, x, y), C.room) + ctx.rng.next() * C.chance,
    });
    if (!spot) continue;
    const site = makeSite(ctx, { type, small: true }, ...spot, r);
    site.axis = site.rot;
    ctx.sites.push(site);
    ctx.legs.push({ kind: 'dirt', way: [spot], exits: [], link: true });
  }
}
