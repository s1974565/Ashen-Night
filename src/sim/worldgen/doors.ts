import type { Context, Door, ObjectSpec } from './types.ts';
// The flood doors of the valley (DEFENCE; ground: valley.ts): at each the abutments to both sides of the opening, walls of concrete that hold the hills back from the river, with the towers
// the leaves hang from; and on the hills behind it the post that holds it: shelters, stores, lamps along the way up and over.
// Leaves map.anchors.lines [{gates: [[x, y]], heads: [[x, y]]}] and anchors.core.
import { DEFENCE } from '../../config/missions/defence.ts';
import { STRONGHOLD } from '../../config/world/worldgen.ts';
import { besideGate, hillRise } from '../../core/world/gate.ts';
import { keepClear } from './context.ts';
import { addDecor, commitObstacle, makeObstacle } from './place.ts';

const DOOR = STRONGHOLD.door, SIDES = [-1, 1], { over: OVER, deck: [, BACK], hill: HILL, ramp: RAMP } = DEFENCE.barrage;

/**
 * What stands beside door g to both sides: a wing wall before the hill, from the opening into the rock, over which nobody gets from outside, with the two legs of the tower at its end, and a spur from it back into the rock before it, so that nobody
 * walks around its end; and behind the bridge the abutment that holds the hill back from the river, in parts whose tops go down with the hill.
 * Between them the way from the hill onto the bridge is free.
 */
function abutments(context: Context, door: Door) {
  const { hh, behind, parts, kerb, wing, spur, piers } = DOOR.abutment, long = behind / parts, { step } = context.valley!.def, floor = step! * (door.line + 1);
  const put = (side: number, offsetX: number, offsetY: number, spec: Partial<ObjectSpec>) => {
    const [positionX, positionY] = besideGate(door, side * offsetX, offsetY), scenery = commitObstacle(
      context,
      makeObstacle(context, 'floodgate', { x: positionX, y: positionY, rot: door.rot - Math.PI / 2, height: OVER, shots: false, group: context.groupSeq++, ...spec })
    );
    scenery.side = side; // of the opening
    scenery.level = floor;
    context.fixed.add(scenery);
  };
  const { wing: { from, front, cut } } = DEFENCE.barrage;
  const across = (from + HILL.wide) / 2, half = (HILL.wide - from) / 2, reach = front - cut;
  const platform = { height: step! + OVER, crest: floor + OVER, style: 'platform' };
  for (const side of SIDES) {
    // The two rotated squares follow the bevels at the front of the firing platform.
    put(side, door.half + across, -reach / 2, { ...platform, hw: reach / 2, hh: half });
    put(side, door.half + across, -front + cut / 2, { ...platform, hw: cut / 2, hh: half - cut });
    for (const corner of [from + cut, HILL.wide - cut]) put(side, door.half + corner, -reach, {
      ...platform, rot: door.rot + Math.PI / 4, hw: cut * Math.SQRT1_2, hh: cut * Math.SQRT1_2
    });
    put(side, door.half + wing.long / 2, -wing.hw, { hw: wing.hw, hh: wing.long / 2, height: step! + OVER + wing.over, crest: floor + OVER + wing.over, style: 'wing' });
    for (const offsetY of piers.at) put(side, door.half + piers.hh, offsetY, { hw: piers.hw, hh: piers.hh, height: piers.height, shots: true, style: 'pier' });
    put(side, door.half + spur.from, -wing.hw * 2 - spur.hw, { hw: spur.hw, hh: spur.hh, height: step! + OVER + wing.over, crest: floor + OVER + wing.over, style: 'spur' });
    for (let index = 0; index < parts; index++) put(
      side, door.half + hh, BACK + 6 + long * (index + 0.5),
      { hw: long / 2, hh, crest: floor + OVER * hillRise(HILL, BACK + 6 + long * index) + kerb, style: index ? 'back' : 'head' }
    );
  }
}

/** The post behind it, and room at the foot of the ramps. */
function post(context: Context, door: Door) {
  const group = context.groupSeq++, { foot, shelter, lamps, stores } = DOOR.post;
  for (const side of SIDES) {
    const lane = side * (door.half + RAMP.from + RAMP.wide / 2);
    keepClear(context, ...besideGate(door, lane, HILL.crest), foot, ...besideGate(door, lane, HILL.crest + HILL.back + foot / 2));
    keepClear(context, ...besideGate(door, side * (door.half + HILL.wide / 2), 0), HILL.wide / 2);
    for (const [kind, [offsetX, offsetY], style] of [['bunker', shelter, 'shelter'], ['crate', stores, 'locker']] as const) {
      const [positionX, positionY] = besideGate(door, side * (door.half + offsetX), offsetY);
      commitObstacle(context, makeObstacle(context, kind, { x: positionX, y: positionY, rot: door.rot, group, style }));
    }
    for (const [offsetX, offsetY] of lamps) addDecor(context, 'doorlight', ...besideGate(door, side * (door.half + offsetX), offsetY), door.rot + (side * Math.PI) / 2 + Math.PI / 2);
  }
}

export function doors(context: Context, { lines, core, gate }: typeof DEFENCE) {
  context.anchors.lines = lines.map(({ gates }, line) => {
    for (const door of context.valley!.gates.filter((door) => door.line === line)) {
      abutments(context, door);
      post(context, door);
      keepClear(context, door.x, door.y, gate.clear);
      keepClear(context, ...besideGate(door, 0, -gate.clear), DOOR.way, ...door.head);
    }
    return { gates: gates.map((gun) => [gun.x, gun.y]), heads: gates.map((gun) => gun.head) };
  });
  context.anchors.core = [core.x, core.y];
  keepClear(context, core.x, core.y, STRONGHOLD.way);
}
