// Bridges from map.bridges (without them the one crossing of map.river): deck with road and markings, kerbs, railings, lamps,
// girders, piers down to the river bed and abutments; long spans get steel trusses.
import { PROPS } from '../../config/index.js';
import { truss } from './parts.js';

const B = PROPS.bridge;

/** Deck records {x, y, rot, c, s, len, half, top} for the map (sim units; top is the absolute deck height). */
export function bridgeDecks(ctx, map) {
  if (map.bridges?.length) {
    return map.bridges.map((br) => ({ x: br.x, y: br.y, rot: br.rot || 0, c: Math.cos(br.rot || 0), s: Math.sin(br.rot || 0),
      len: br.len, half: br.half, top: br.top }));
  }
  const rv = map.river;
  if (!rv) return [];
  const xa = rv.x - rv.half - B.extra, xb = rv.x + rv.half + B.extra;
  const top = Math.max(ctx.heightAt(xa, rv.bridgeY), ctx.heightAt(xb, rv.bridgeY)) + 1;
  return [{ x: rv.x, y: rv.bridgeY, rot: 0, c: 1, s: 0, len: xb - xa, half: rv.bridgeHalf + B.side, top }];
}

/** The deck under (x, y), or null. */
export function onDeck(decks, x, y) {
  for (const d of decks) {
    const dx = x - d.x, dy = y - d.y;
    if (Math.abs(dx * d.c + dy * d.s) < d.len / 2 && Math.abs(-dx * d.s + dy * d.c) < d.half) return d;
  }
  return null;
}

/** Model every deck into the builder. */
export function* buildBridges(b, ctx, decks, chunkOf) {
  for (const d of decks) {
    b.begin(d.x, d.top, d.y, -d.rot, { chunk: chunkOf(d.x, d.y), cast: true, seed: Math.round(d.x + d.y) });
    deck(b, ctx, d);
    yield;
  }
}

function deck(b, ctx, d) {
  const L = d.len, Hf = d.half, road = Hf - 9;
  b.box('concrete', 0, -B.deck, 0, L, B.deck, Hf * 2, { tint: 0xb8b4ac, closed: true });
  b.box('asphalt', 0, 0, 0, L, 0.5, road * 2, { cast: false });
  for (let t = -L / 2 + 10; t < L / 2 - 10; t += 40) b.box('paint', t + 10, 0.5, 0, 20, 0.3, 2.5, { tint: 0xe0c060, cast: false });
  for (const s of [-1, 1]) {
    b.box('paint', 0, 0.5, s * (road - 3), L, 0.3, 1.6, { tint: 0xd8d8d0, cast: false });
    b.box('concrete', 0, 0, s * (road + 4.5), L, 2.2, 9, { tint: 0x9a968c });
    b.box('concreteDark', 0, 0, s * (Hf - 1.5), L, B.railHeight * 0.45, 3);
    for (let t = -L / 2 + 6; t < L / 2; t += 12) b.box('metalDark', t, B.railHeight * 0.45, s * (Hf - 1.5), 1.2, B.railHeight * 0.6, 1.2, { cast: false });
    b.beam('metalLight', -L / 2, B.railHeight, s * (Hf - 1.5), L / 2, B.railHeight, s * (Hf - 1.5), 1.4, { cast: false });
    for (let t = -L / 2 + 40; t < L / 2; t += B.lampEvery) {
      b.cyl('metalDark', t, 2, s * (Hf - 4), 0.9, 62);
      b.beam('metalDark', t, 62, s * (Hf - 4), t, 63, s * (Hf - 12), 1);
      b.lamp(t, 61, s * (Hf - 13), 3);
      b.cone(t, 61, s * (Hf - 13), 26);
    }
    // girders under the deck
    b.box('metalDark', 0, -B.deck - B.girder, s * Hf * 0.55, L, B.girder, 4, { closed: true });
  }
  for (let t = -L / 2 + 12; t < L / 2; t += 30) b.box('metalDark', t, -B.deck - B.girder * 0.7, 0, 3, B.girder * 0.6, Hf * 1.2, { cast: false });
  // piers down to the bed and abutments at both ends
  for (let t = -L / 2 + B.pillarEvery * 0.75; t < L / 2 - B.pillarEvery * 0.5; t += B.pillarEvery) {
    for (const s of [-0.55, 0.55]) {
      const [wx, wy, wz] = b.toWorld(t, 0, s * Hf);
      const depth = wy - ctx.heightAt(wx, wz) + 30;
      b.cyl('concreteDark', t, -depth, s * Hf, 9, depth - B.deck - B.girder);
    }
    b.box('concreteDark', t, -B.deck - B.girder - 6, 0, 22, 6, Hf * 1.6);
  }
  for (const e of [-1, 1]) {
    const [wx, wy, wz] = b.toWorld(e * L / 2, 0, 0);
    const depth = Math.max(10, wy - ctx.heightAt(wx, wz) + 24);
    b.box('concrete', e * (L / 2 + 6), -depth, 0, 14, depth, Hf * 2 + 6, { tint: 0xa8a49c, closed: true });
  }
  if (L > 300) for (const s of [-1, 1]) truss(b, 'metalDark', -L * 0.45, 46, s * (Hf + 1), L * 0.45, 46, s * (Hf + 1), 40, Math.round(L / 40), 2);
}
