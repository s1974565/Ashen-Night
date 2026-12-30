// The house in the canyon that somebody calls from (recipe.special.signal, SIGNAL): it stands open to one side, nothing brings it down, and the ground before that side stays free.
import { SIGNAL as S } from '../../config/signal.js';
import { M } from './context.js';
import { stampShape } from './grid.js';
import { commitObstacle, makeObstacle } from './place.js';

export function signalHouse(ctx) {
  const { house: { at: [u, v], facing, damage, ...size }, echo, spot } = S, x = u * ctx.w, y = v * ctx.h, c = Math.cos(facing), s = Math.sin(facing);
  const from = (out, side = 0) => ({ x: x + c * out - s * side, y: y + s * out + c * side }), before = from(spot.out);
  commitObstacle(ctx, Object.assign(makeObstacle(ctx, 'house', { x, y, rot: facing, ...size, style: 'open', vital: true }), { damage }));
  stampShape(ctx.grid, before.x, before.y, 0, 0, 0, spot.r + 20, 0, (i) => { ctx.mask[i] |= M.KEEP; });
  ctx.signal = { ...before, r: spot.r, house: { x, y }, echo: { ...from(echo.out, echo.side), up: echo.up } };
}
