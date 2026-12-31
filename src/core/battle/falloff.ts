export interface Falloff { full: number; edge: number }

/** Vertical distance from an airburst to the nearest point on a target. */
export const verticalGap = (z: number, base: number, height: number) => Math.max(0, base - z, z - base - height);

// How a blast thins out from its middle to its rim. A fall {full, edge}: up to the share `full` of the way to the rim it does everything, from there on it falls off by one power law, as pressure does,
// down to the share `edge` at the rim.
const power = ({ full, edge }: Falloff) => Math.log(edge) / Math.log(full);

/** (d, rim) => the share of its damage that a blast still does at distance d from its middle (0 or less: inside a body that it goes off in). */
export function fading(fall: Falloff) {
  const { full, edge } = fall, exponent = power(fall);
  return (distance: number, rim: number) => {
    const fraction = rim > 0 ? distance / rim : 0;
    return fraction <= full ? 1 : fraction >= 1 ? edge : (full / fraction) ** exponent;
  };
}

/** How far out, as a share of the way to the rim, it still does at least the share `least`; below 0 if nowhere. */
export const reachOf = (fall: Falloff, least: number) => (least > 1 ? -1 : least <= fall.edge ? 1 : fall.full * least ** (-1 / power(fall)));
