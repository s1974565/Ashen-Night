// What the player and their side have put up, called or lost: beacons, turrets, the guns of settlements and walls, the machines beside them, what waits on the ground.
// Each source takes (world, add(kind, x, y, height)) and fills in the targets it is given (hud/targets.js).
import { ALLIES, HUD_COLORS, POSITIONS, STRIKES } from '../../../config/index.js';
import { SUPPORT_UI } from '../../../config/ui.js';
import { callsUnderWay } from '../../../sim/calls.js';
import { hullOf } from '../../../sim/combat.js';
import { T } from '../../../text/index.js';
import { callTime } from '../support.js';
import { healthLeft, seconds, turretLeft } from '../util.js';

/** Beacons in the air and those of others, then the player's calls with the time they still take. */
export function strikes(w, add) {
  for (const b of w.beacons) if (!b.landed || b.brings) add('beacon', b.tx, b.ty).color = STRIKES[b.id]?.color ?? HUD_COLORS.objective;
  for (const { def, x, y, left, coming } of callsUnderWay(w)) {
    const t = add('beacon', x, y);
    t.color = def.color;
    t.marker = true;
    t.label = callTime(left, coming);
  }
}

/** Whose it is, and what is left of it: with the look of a warning once it is about to go. foot: how high it stands over the ground. */
function ours(t, of, foot, hull) {
  t.of = of;
  t.foot = foot;
  if (!Number.isFinite(hull.maxHp)) return;
  t.bar = hull.hp / hull.maxHp;
  t.low = t.bar < SUPPORT_UI.ending.hp;
}

export function turrets(w, add) {
  for (const s of w.sentries) {
    if (s.town) continue;
    const t = add('turret', s.x, s.y, s.up + SUPPORT_UI.turretHeight);
    t.label = turretLeft(s);
    t.icon = s.def;
    ours(t, s, s.up, hullOf(s));
  }
}

/** The guns of the settlements and of the walls. */
export function posts(w, add) {
  for (const s of w.sentries) {
    if (!s.place) continue;
    const t = add('post', s.x, s.y, s.up + (SUPPORT_UI.gunHeight[s.kind] ?? SUPPORT_UI.turretHeight));
    t.label = s.def.name;
    ours(t, s, s.up, hullOf(s));
    if (s.def.refills && s.ammo < s.maxAmmo * POSITIONS.low) t.color = HUD_COLORS[s.empty ? 'danger' : 'low']; // it wants rounds
  }
}

export function allies(w, add) {
  for (const a of w.allies) {
    if (a.dead) continue;
    const t = add('ally', a.x, a.y, ALLIES[a.type].height + SUPPORT_UI.allyGap);
    t.label = a.name;
    ours(t, a, 0, a);
  }
}

export function pickups(w, add) {
  for (const k of w.pickups) {
    if (k.kind === 'mech') add('mech', k.x, k.y, SUPPORT_UI.mechHeight).label = T.hud.marks.mech;
    if (k.kind !== 'resupply') continue;
    const t = add('station', k.x, k.y, SUPPORT_UI.stationHeight);
    t.label = k.dome?.hp > 0 ? T.hud.marks.dome(seconds(k.life), healthLeft(k.dome)) : seconds(k.life);
    t.icon = k.def;
    t.of = k;
    t.r = k.def.radius;
  }
  if (w.respawn) add('respawn', w.respawn.x, w.respawn.y, SUPPORT_UI.respawnHeight).label = T.hud.marks.respawn;
}
