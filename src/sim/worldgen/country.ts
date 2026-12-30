import type { Context } from './types.ts';
// The country between the places a recipe names: hamlets, farms, camps, yards and ruins where there is still room, each
// on a lane to the nearest road, so there is somewhere to go in every direction.
import { COUNTRY, PLAN } from '../../config/world/worldgen.ts';
import { MAP_RULES } from '../../config/world/maps.ts';
import { baseGround } from './context.ts';
import { polyDist } from './grid.ts';
import { findSpot, makeSite, siteAvoid } from './plan.ts';

/** Distance from (x, y) to the edge of the nearest place: settlement, base or the start. */
export function roomAt(context: Context, positionX: number, positionY: number) {
  const places = [...context.sites, ...baseGround(context.anchors)];
  const [px, py] = context.anchors.player;
  return places.reduce(
    (middle, point) => Math.min(middle, Math.hypot(positionX - point.x, positionY - point.y) - point.r),
    Math.hypot(positionX - px, positionY - py) - MAP_RULES.startClear
  );
}

function siteFree(context: Context, positionX: number, positionY: number, radius: number, avoid: number[][]) {
  const [px, py] = context.anchors.player, road = context.anchors.road;
  return Math.hypot(positionX - px, positionY - py) > COUNTRY.fromStart + radius && roomAt(context, positionX, positionY) > radius + PLAN.siteGap
    && !avoid.some(([ax, ay, ar]) => Math.hypot(positionX - ax, positionY - ay) < ar + radius)
    && !(road && polyDist(road.pts, positionX, positionY) < MAP_RULES.roadClear + radius * 0.8)
    && !context.legs.some((leg) => leg.straight && polyDist(leg.way, positionX, positionY) < radius)
    && !context.rivers.some((rv) => polyDist(rv.pts, positionX, positionY) < rv.half + radius)
    && !context.lakes.some((lake) => Math.hypot(positionX - lake.x, positionY - lake.y) < lake.r * 1.3 + radius);
}

/** Settle the open country: one place per COUNTRY.area of arena (those of the recipe count), each linked to the road network. */
export function* planCountry(context: Context) {
  const kinds = COUNTRY.kinds[context.biomeId as keyof typeof COUNTRY.kinds], avoid = siteAvoid(context);
  if (!kinds || context.recipe.country === false) return;
  for (let left = Math.round((context.w * context.h) / COUNTRY.area) - context.sites.length; left > 0; left--) {
    yield;
    const type = context.rng.weighted(kinds), otherRadius = context.rng.range(...COUNTRY.radius[type as keyof typeof COUNTRY.radius]);
    const spot = findSpot(context, otherRadius + COUNTRY.edge, (positionX, positionY) => siteFree(context, positionX, positionY, otherRadius, avoid), {
      score: (positionX: number, positionY: number) => Math.min(roomAt(context, positionX, positionY), COUNTRY.room) + context.rng.next() * COUNTRY.chance,
    });
    if (!spot) continue;
    const site = makeSite(context, { type, small: true }, ...spot, otherRadius);
    site.axis = site.rot;
    context.sites.push(site);
    context.legs.push({ kind: 'dirt', way: [spot], exits: [], link: true });
  }
}
