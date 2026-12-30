// How a blast thins out from its middle to its rim. A fall {full, edge}: up to the share `full` of the way to the rim it does everything, from there on it falls off by one power law, as pressure does,
// down to the share `edge` at the rim.
const power = ({ full, edge }) => Math.log(edge) / Math.log(full);

/** (d, rim) => the share of its damage that a blast still does at distance d from its middle (0 or less: inside a body that it goes off in). */
export function fading(fall) {
  const { full, edge } = fall, n = power(fall);
  return (d, rim) => {
    const u = rim > 0 ? d / rim : 0;
    return u <= full ? 1 : u >= 1 ? edge : (full / u) ** n;
  };
}

/** How far out, as a share of the way to the rim, it still does at least the share `least`; below 0 if nowhere. */
export const reachOf = (fall, least) => (least > 1 ? -1 : least <= fall.edge ? 1 : fall.full * least ** (-1 / power(fall)));
