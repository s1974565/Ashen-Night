// The line of barricades around the station (STATION.line, map.anchors.line): it holds as long as few of the swarm get through it. Once `many` machines are within it at the same time, for `long` s,
// it has given way for good: whoever is inside screams and runs, and from then on the fight is among them. Until then no strike falls behind it, and on the hall and the platforms none all night (sim/ward.js).
import { OUTER_LINE as L, STATION as S } from '../../config/index.js';
import { insidePolygon } from '../../core/geom.js';
import { setupWard } from '../ward.js';

const box = (x0, x1, y0, y1, o) => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, hw: (x1 - x0) / 2, hh: (y1 - y0) / 2, ...o });

export function setupLine(world) {
  const { line, station } = world.map.anchors;
  if (!line) return;
  const [hx, hy] = station, xs = line.map(([x]) => x), ys = line.map(([, y]) => y), [wide, from, to] = L.hall;
  const x0 = Math.min(...xs) + L.inset, x1 = Math.max(...xs) - L.inset, y0 = Math.min(...ys) + L.inset, y1 = Math.max(...ys) - L.inset, west = hx + S.lines[0] - L.beside, east = hx + S.lines.at(-1) + L.beside;
  setupWard(world, {
    inside: (x, y) => insidePolygon(line, x, y), limit: { count: L.many[world.difficulty], time: L.long, large: 1 }, event: 'stationBroken',
    cores: [
      box(x0, x1, y0, hy + from, { why: 'station' }), box(x0, west, hy + from, y1, { why: 'station' }), box(east, x1, hy + from, y1, { why: 'station' }),
      box(hx - wide, hx + wide, hy + from, hy + to, { why: 'station', lasts: true }), box(west, east, hy + to, y1, { why: 'platform', lasts: true }),
    ],
  });
}
