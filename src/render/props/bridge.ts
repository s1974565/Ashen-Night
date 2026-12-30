import * as swatch from '../../theme/materials.ts';
import type { RenderContext } from '../types.ts';
import type { GameMap } from '../../sim/terrain.ts';
import type { Builder } from './builder.ts';
// Bridges from map.bridges (without them the one crossing of map.river): deck with road and markings, kerbs, railings, lamps,
// girders, piers down to the river bed and abutments; long spans get steel trusses.
import { PROPS } from '../../config/index.ts';
import { truss } from './parts.ts';

type BridgeDeck = ReturnType<typeof bridgeDecks>[number];

const bridge = PROPS.bridge;

/** Deck records {x, y, rot, c, s, len, half, top} for the map (sim units; top is the absolute deck height). */
export function bridgeDecks(ctx: RenderContext, map: GameMap & { river?: { x: number; half: number; bridgeY: number; bridgeHalf: number } }) {
  if (map.bridges?.length) {
    return map.bridges.map((br) => ({ x: br.x, y: br.y, rot: br.rot || 0, c: Math.cos(br.rot || 0), s: Math.sin(br.rot || 0),
      len: br.len, half: br.half, top: br.top }));
  }
  const rv = map.river;
  if (!rv) return [];
  const xa = rv.x - rv.half - bridge.extra, xb = rv.x + rv.half + bridge.extra;
  const top = Math.max(ctx.heightAt(xa, rv.bridgeY), ctx.heightAt(xb, rv.bridgeY)) + 1;
  return [{ x: rv.x, y: rv.bridgeY, rot: 0, c: 1, s: 0, len: xb - xa, half: rv.bridgeHalf + bridge.side, top }];
}

/** The deck under (x, y), or null. */
export function onDeck(decks: BridgeDeck[], posX: number, posY: number) {
  for (const bridgeDeck of decks) {
    const dx = posX - bridgeDeck.x, dy = posY - bridgeDeck.y;
    if (Math.abs(dx * bridgeDeck.c + dy * bridgeDeck.s) < bridgeDeck.len / 2 && Math.abs(-dx * bridgeDeck.s + dy * bridgeDeck.c) < bridgeDeck.half) return bridgeDeck;
  }
  return null;
}

/** Model every deck into the builder. */
export function* buildBridges(builder: Builder, ctx: RenderContext, decks: BridgeDeck[], chunkOf: (posX: number, posY: number) => string) {
  for (const bridgeDeck of decks) {
    builder.begin(bridgeDeck.x, bridgeDeck.top, bridgeDeck.y, -bridgeDeck.rot, { chunk: chunkOf(bridgeDeck.x, bridgeDeck.y), cast: true, seed: Math.round(bridgeDeck.x + bridgeDeck.y) });
    deck(builder, ctx, bridgeDeck);
    yield;
  }
}

function deck(builder: Builder, ctx: RenderContext, inputDeck: BridgeDeck) {
  const length = inputDeck.len, Hf = inputDeck.half, road = Hf - 9;
  builder.box('concrete', 0, -bridge.deck, 0, length, bridge.deck, Hf * 2, { tint: swatch.stone771, closed: true });
  builder.box('asphalt', 0, 0, 0, length, 0.5, road * 2, { cast: false });
  for (let along = -length / 2 + 10; along < length / 2 - 10; along += 40) builder.box('paint', along + 10, 0.5, 0, 20, 0.3, 2.5, { tint: swatch.gold816, cast: false });
  for (const side of [-1, 1]) {
    builder.box('paint', 0, 0.5, side * (road - 3), length, 0.3, 1.6, { tint: swatch.moss880, cast: false });
    builder.box('concrete', 0, 0, side * (road + 4.5), length, 2.2, 9, { tint: swatch.stone674 });
    builder.box('concreteDark', 0, 0, side * (Hf - 1.5), length, bridge.railHeight * 0.45, 3);
    for (let along = -length / 2 + 6; along < length / 2; along += 12) builder.box(
      'metalDark', along, bridge.railHeight * 0.45, side * (Hf - 1.5), 1.2, bridge.railHeight * 0.6, 1.2,
      { cast: false }
    );
    builder.beam('metalLight', -length / 2, bridge.railHeight, side * (Hf - 1.5), length / 2, bridge.railHeight, side * (Hf - 1.5), 1.4, { cast: false });
    for (let along = -length / 2 + 40; along < length / 2; along += bridge.lampEvery) {
      builder.cyl('metalDark', along, 2, side * (Hf - 4), 0.9, 62);
      builder.beam('metalDark', along, 62, side * (Hf - 4), along, 63, side * (Hf - 12), 1);
      builder.lamp(along, 61, side * (Hf - 13), 3);
      builder.cone(along, 61, side * (Hf - 13), 26);
    }
    // girders under the deck
    builder.box('metalDark', 0, -bridge.deck - bridge.girder, side * Hf * 0.55, length, bridge.girder, 4, { closed: true });
  }
  for (let along = -length / 2 + 12; along < length / 2; along += 30) builder.box('metalDark', along, -bridge.deck - bridge.girder * 0.7, 0, 3, bridge.girder * 0.6, Hf * 1.2, { cast: false });
  // piers down to the bed and abutments at both ends
  for (let along = -length / 2 + bridge.pillarEvery * 0.75; along < length / 2 - bridge.pillarEvery * 0.5; along += bridge.pillarEvery) {
    for (const side of [-0.55, 0.55]) {
      const [wx, wy, wz] = builder.toWorld(along, 0, side * Hf);
      const depth = wy - ctx.heightAt(wx, wz) + 30;
      builder.cyl('concreteDark', along, -depth, side * Hf, 9, depth - bridge.deck - bridge.girder);
    }
    builder.box('concreteDark', along, -bridge.deck - bridge.girder - 6, 0, 22, 6, Hf * 1.6);
  }
  for (const entry of [-1, 1]) {
    const [wx, wy, wz] = builder.toWorld(entry * length / 2, 0, 0);
    const depth = Math.max(10, wy - ctx.heightAt(wx, wz) + 24);
    builder.box('concrete', entry * (length / 2 + 6), -depth, 0, 14, depth, Hf * 2 + 6, { tint: swatch.stone720, closed: true });
  }
  if (length > 300) for (const side of [-1, 1]) truss(builder, 'metalDark', -length * 0.45, 46, side * (Hf + 1), length * 0.45, 46, side * (Hf + 1), 40, Math.round(length / 40), 2);
}
