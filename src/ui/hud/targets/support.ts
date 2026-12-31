// What the player and their side have put up, called or lost: beacons, turrets, the guns of settlements and walls, the machines beside them, what waits on the ground.
// Each source takes (world, add(kind, x, y, height)) and fills in the targets it is given (hud/targets.ts).
import { ALLIES, HUD_COLORS, STRIKE_RULES, STRIKES } from '../../../config/index.ts';
import { SUPPORT_UI } from '../../../config/presentation/ui.ts';
import { callsUnderWay } from '../../../sim/calls.ts';
import { hullOf } from '../../../sim/combat.ts';
import { T } from '../../../text/index.ts';
import { callTime } from '../support.ts';
import { healthLeft, seconds, turretLeft } from '../util.ts';
import type { AddTarget, Target } from '../targets.ts';
import type { Sentry, World } from '../../../sim/types.ts';

/** Beacons in the air and those of others, then the player's calls with the time they still take. */
export function strikes(world: World, add: AddTarget) {
  for (const beacon of world.beacons) if (!beacon.landed || beacon.brings) add('beacon', beacon.tx, beacon.ty).color = STRIKES[beacon.id]?.color ?? HUD_COLORS.objective;
  for (const { def, x: pointX, y: pointY, left, coming } of callsUnderWay(world)) {
    const target = add('beacon', pointX, pointY);
    target.color = def.color;
    target.marker = true;
    target.label = callTime(left, coming);
  }
}

/** Whose it is, and what is left of it: with the look of a warning once it is about to go. foot: how high it stands over the ground. */
function ours(target: Target, of: object, foot: number, hull: { hp: number; maxHp: number }) {
  target.of = of;
  target.foot = foot;
  if (!Number.isFinite(hull.maxHp)) return;
  target.bar = hull.hp / hull.maxHp;
  target.low = target.bar < SUPPORT_UI.ending.hp;
}

function turretStatus(target: Target, sentry: Sentry) {
  ours(target, sentry, sentry.up, hullOf(sentry));
  if (sentry.town && !Number.isFinite(sentry.maxAmmo)) {
    target.label = sentry.def.name!;
    return;
  }
  target.label = turretLeft(sentry);
  target.icon = sentry.def;
  if (sentry.def.refills && sentry.ammo < sentry.maxAmmo * STRIKE_RULES.sentry.lowAmmo) {
    target.color = HUD_COLORS[sentry.empty ? 'danger' : 'low'];
  }
}

export function turrets(world: World, add: AddTarget) {
  for (const sentry of world.sentries) {
    if (sentry.town) continue;
    const target = add('turret', sentry.x, sentry.y, sentry.up + SUPPORT_UI.turretHeight);
    turretStatus(target, sentry);
  }
}

/** The guns of the settlements and of the walls. */
export function posts(world: World, add: AddTarget) {
  for (const sentry of world.sentries) {
    if (!sentry.place) continue;
    const target = add('post', sentry.x, sentry.y, sentry.up + (SUPPORT_UI.gunHeight[sentry.kind as keyof typeof SUPPORT_UI.gunHeight] ?? SUPPORT_UI.turretHeight));
    turretStatus(target, sentry);
  }
}

export function allies(world: World, add: AddTarget) {
  for (const ally of world.allies) {
    if (ally.dead) continue;
    const target = add('ally', ally.x, ally.y, ALLIES[ally.type].height + SUPPORT_UI.allyGap);
    target.label = ally.name;
    ours(target, ally, 0, ally);
  }
}

export function pickups(world: World, add: AddTarget) {
  for (const pickup of world.pickups) {
    if (pickup.kind === 'mech') add('mech', pickup.x, pickup.y, SUPPORT_UI.mechHeight).label = T.hud.marks.mech;
    if (pickup.kind !== 'resupply') continue;
    const target = add('station', pickup.x, pickup.y, SUPPORT_UI.stationHeight);
    target.label = pickup.dome && pickup.dome.hp > 0 ? T.hud.marks.dome(seconds(pickup.life), healthLeft(pickup.dome)) : seconds(pickup.life);
    target.icon = pickup.def;
    target.of = pickup;
    target.r = pickup.def.radius!;
  }
  if (world.respawn) add('respawn', world.respawn.x, world.respawn.y, SUPPORT_UI.respawnHeight).label = T.hud.marks.respawn;
}
