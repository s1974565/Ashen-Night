// The capital of Haran: the city of millions behind the nights of the story, south of the road the swarm comes down; but not at the dam, which lies up in the mountains, with the city far down its river. One city, made once
// (render/sky/capital/), seen from where each night is fought. Its own measures are metres (10 units); x east, z south, from its middle.

const RADIUS = 5.6; // km from its middle to its wall

const FRONTAL = 20; // degrees off due south up to which its model, which has only the faces one sees from the north, stands as it is; from farther aside it turns them there
/**
 * How a night's field sees it: km to its middle, az: where that lies (rad, given in degrees from due south toward the west, below 0 toward the east), half: half the angle it fills (rad),
 * turn: how far its model is turned about its middle (rad, as three.js turns about y).
 */
const from = (km: number, off = 0) => {
  const side = (off * Math.PI) / 180;
  return { km, az: Math.PI / 2 + side, half: Math.asin(RADIUS / km), turn: Math.abs(off) > FRONTAL ? -side : 0 };
};
const TOWN = from(8.1), MINE = from(17, -3); // the town of the first and the last night, and the map of night 6

export const CAPITAL = {
  radius: RADIUS * 1000,
  // night 5 is a drive toward it: it lies ahead, a little to the right of the road's end (config/missions/arrival.ts)
  views: { 1: TOWN, 2: from(8.6, -4), 3: from(11.5), 5: from(8.8, -61), 6: MINE, 7: TOWN, breach: MINE } as Partial<Record<string, typeof TOWN>>,
  glow: 0.5, // of the haze toward it (RENDER.atmosphere.city)
  // the land between: how much of the mountains, hills, ridges and woods is left in the middle of the gap, and how far (rad)
  // beside the city the gap ends and is closed again
  gap: { land: 0.05, ridge: 0.16, trees: 0.06, beside: 0.1, closed: 0.5 },
};
