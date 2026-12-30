// 등대 and the ships like it, by their design: SHIP is our own, FLEET.ships are the others; both say where the ports, the guns and the lamp are and
// which hull holds them together (`hull`: a file of ships/). Ship space as in config/ship.js; what moves or lights up is marked by `ship`
// (aShip, see render/sky/ship.js).
import { collect } from '../../models/kit.js';
import { listLamp, listRail, listTurrets } from './shipparts.js';
import * as bearer from './ships/bearer.js';
import * as blade from './ships/blade.js';
import * as fortress from './ships/fortress.js';

const HULLS = { blade, fortress, bearer };

/** The position lights of a design, [x, y, z, size, colour (SHIP.look.beacons), blinks per second, phase]. */
export function shipLights(design) {
  const lights = [], add = (at, size, color, rate = 0, late = 0) => lights.push([...at, size, color, rate, late]);
  const { bays, hangar: [[x, y, z]] } = design.ports;
  HULLS[design.hull].listLights(add, design);
  for (const [bx, by, bz] of bays) add([bx, by + 6, bz], 12, 'bay');
  add([x, y + 10, z - 30], 20, 'bay');
  return lights;
}

/** Step generator: { body, glow } geometries of a ship, with aShip for what moves (render/sky/ship.js). */
export function* buildShipModel(design) {
  const { look, ports, guns } = design;
  const model = yield* collect({ ...look.palette, gain: look.gain }, 1, (k) => {
    HULLS[design.hull].listShip(k, design);
    listLamp(k, ports.lamp[0]);
    listTurrets(k, guns);
    listRail(k, guns);
  }).build();
  for (const geometry of [model.body, model.glow]) {
    geometry.setAttribute('aShip', geometry.attributes.aLeg);
    for (const name of ['aLeg', 'aPivot', 'aMat']) geometry.deleteAttribute(name); // joints and surfaces of units
  }
  return model;
}
