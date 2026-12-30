// 등대 and the ships like it, by their design: SHIP is our own, FLEET.ships are the others; both say where the ports, the guns and the lamp are and
// which hull holds them together (`hull`: a file of ships/). Ship space as in config/fleet/ship.ts; what moves or lights up is marked by `ship`
// (aShip, see render/sky/ship.ts).
import { collect } from '../../models/kit.ts';
import { listLamp, listRail, listTurrets } from './shipparts.ts';
import * as bearer from './ships/bearer.ts';
import * as blade from './ships/blade.ts';
import * as fortress from './ships/fortress.ts';

import type { SHIP, FLEET } from '../../config/index.ts';
export type ShipDesign = typeof SHIP | (typeof FLEET.ships)[number];
export type AddLight = (at: readonly number[], size: number, color: string, rate?: number, late?: number) => void;
export type BeaconLight = [number, number, number, number, string, number, number];

const HULLS = { blade, fortress, bearer };

/** The position lights of a design, [x, y, z, size, colour (SHIP.look.beacons), blinks per second, phase]. */
export function shipLights(design: ShipDesign) {
  const lights: BeaconLight[] = [], add = (at: readonly number[], size: number, color: string, rate = 0, late = 0) => lights.push([...at, size, color, rate, late] as BeaconLight);
  const { bays, hangar: [[posX, posY, posZ]] } = design.ports;
  HULLS[design.hull as keyof typeof HULLS].listLights(add, design);
  for (const [bx, by, bz] of bays) add([bx, by + 6, bz], 12, 'bay');
  add([posX, posY + 10, posZ - 30], 20, 'bay');
  return lights;
}

/** Step generator: { body, glow } geometries of a ship, with aShip for what moves (render/sky/ship.ts). */
export function* buildShipModel(design: ShipDesign) {
  const { look, ports, guns } = design;
  const model = yield* collect({ ...look.palette, gain: look.gain }, 1, (kit) => {
    HULLS[design.hull as keyof typeof HULLS].listShip(kit, design);
    listLamp(kit, ports.lamp[0]);
    listTurrets(kit, guns);
    listRail(kit, guns);
  }).build();
  for (const geometry of [model.body, model.glow!]) {
    geometry.setAttribute('aShip', geometry.attributes.aLeg);
    for (const name of ['aLeg', 'aPivot', 'aMat']) geometry.deleteAttribute(name); // joints and surfaces of units
  }
  return model as typeof model & { glow: NonNullable<typeof model.glow> };
}
