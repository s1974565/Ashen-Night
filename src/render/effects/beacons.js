// Strike beacons: the thrown head with its glowing arc and the marker where it will come down, the landing, the pillar of light while
// its timer runs, and the reticle on the machine a railgun has picked. That of the fleet (FX.beacon.great) is far brighter, and burns on.
// All in the colour of the strike; the head, the trail and the pillar shine through fog and keep a least size on screen, so that a throw can be followed to the far end of its range.
import { ENEMIES, FX } from '../../config/index.js';
import { TAU, clamp, lerp } from '../../core/math.js';
import { rand, pick, count, emits } from './util.js';
import { MARK } from './marks.js';

const B = FX.beacon, G = B.great, GREAT = { ...B, head: { ...B.head, ...G.head }, trail: { ...B.trail, ...G.trail }, pillar: { ...B.pillar, ...G.pillar } };
const looksOf = (def) => (def.kind === G.kind ? GREAT : B);
const LIFT = FX.telegraph.lift;

/** Beacon effects on the shared toolkit; ground(x, y): how high whatever stands there is met. */
export function createBeacons(fx, ground) {
  const { tracers, marks, spark, sparkBurst, flash, transient, lights, outline, camPos, C } = fx;
  const distance = (x, y, z) => Math.hypot(x - camPos.x, y - camPos.y, z - camPos.z);
  /** `size` kept between the shares `least` and `most` of its distance d: it neither vanishes far away nor fills the view up close. */
  const seen = (size, d, { least, most = Infinity }) => clamp(size, d * least, d * most);
  const markerRadius = (d) => seen(B.marker.radius, d, B.marker);

  const at = {}, before = {}; // scratch points on an arc
  /** Point at share s of a beacon's flight. */
  function arc(b, s, out) {
    out.x = lerp(b.sx, b.tx, s);
    out.z = lerp(b.sy, b.ty, s);
    out.y = lerp(b.from, ground(b.tx, b.ty), s) + 4 * b.apex * s * (1 - s);
    return out;
  }

  /** The way it has flown, each piece glowing for `linger` s after the head went through. */
  function drawTrail(b, def, c) {
    const T = looksOf(def).trail, flown = Math.min(1, b.t / b.flight);
    let old = 0;
    arc(b, 0, before);
    for (let i = 0; i < T.segments * flown; i++) {
      const end = Math.min(flown, (i + 1) / T.segments), glow = clamp(1 - (b.t - end * b.flight) / T.linger, 0, 1) ** 2;
      arc(b, end, at);
      if (glow > 0) {
        const w = seen(T.width, distance(at.x, at.y, at.z), T) * (0.4 + 0.6 * glow);
        tracers.add(before.x, before.y, before.z, at.x, at.y, at.z, w, c, T.gain * glow, old / glow);
        tracers.add(before.x, before.y, before.z, at.x, at.y, at.z, w * T.core, C.white, T.gain * glow * glow, old / glow);
      }
      old = glow;
      Object.assign(before, at);
    }
  }

  /** The spinning head: a glow around a white core and two arms that turn across the flight. */
  function drawHead(b, def, c) {
    const H = looksOf(def).head, S = B.sparks, { x, y, z } = arc(b, Math.min(1, b.t / b.flight), at);
    const r = seen(H.size, distance(x, y, z), H), g = ground(x, z);
    tracers.glow(x, y, z, r * (1 + H.beat[0] * Math.sin(b.t * H.beat[1])), c, H.gain);
    tracers.glow(x, y, z, r * H.core, C.white, H.gain);
    for (let i = 0; i < 2; i++) {
      const a = b.t * H.spin + (i * TAU) / 4, side = Math.cos(a) * r * H.arm, up = Math.sin(a) * r * H.arm;
      tracers.add(x + b.dirY * side, y - up, z - b.dirX * side, x - b.dirY * side, y + up, z + b.dirX * side, r * H.armWidth, i ? c : C.white, H.gain, 1);
    }
    for (let i = emits(S.rate * fx.em * fx.dt); i > 0; i--) {
      spark(x, y, z, rand(-S.side, S.side), pick(S.up), rand(-S.side, S.side), c, S.gain, pick(S.life), S.width, S.width * 0.3, S.gravity, 0.6, 0.04, g);
    }
    lights.pulse(x, y, z, def.color, H.light.level, H.light.reach, 0.1, b);
  }

  /** Where it will land: a pulsing ring, and a circle that reaches its middle together with the beacon. */
  function drawMarker(b, c) {
    const M = B.marker, x = b.tx, z = b.ty, y = ground(x, z), d = distance(x, y, z);
    const left = 1 - Math.min(1, b.t / b.flight), r = markerRadius(d), w = seen(M.width, d, M.line);
    const k = M.gain[0] + M.gain[1] * Math.sin(fx.now * M.pulse * TAU);
    outline.ring(x, z, r, c, k, 1, fx.now * M.turn, r * M.posts, w);
    if (left > 0) outline.ring(x, z, r * M.from * left, c, M.gain[0], 1, 0, 0, w);
    marks.add(MARK.GLOW, x, y + LIFT, z, 0, r * 2, r * 2, 0, c, M.glow, 0, 0);
    tracers.add(x, y + M.column, z, x, y, z, w, c, M.columnGain * k, 0);
  }

  /** The pillar over a beacon that has landed, bursting out wide at first, and the ring that fills as its timer runs down. */
  function drawPillar(b, def, c) {
    const P = looksOf(def).pillar, g = ground(b.x, b.y), d = distance(b.x, g, b.y), prog = clamp(1 - b.timer / b.delay, 0, 1);
    const beat = 0.8 + 0.2 * Math.sin(fx.now * (6 + prog * 16)), flare = 1 + P.flare[0] * clamp(1 - (b.delay - b.timer) / P.flare[1], 0, 1);
    const w = seen(P.width, d, P) * flare, r = markerRadius(d);
    tracers.add(b.x, g + P.height, b.y, b.x, g, b.y, w, c, P.gain * beat, 0);
    tracers.add(b.x, g + P.height * 0.6, b.y, b.x, g, b.y, w * P.core, C.white, P.coreGain * beat, 0);
    tracers.glow(b.x, g + 4, b.y, w * P.foot, c, P.footGain * beat);
    marks.add(MARK.RING, b.x, g + LIFT, b.y, 0, r, r, prog, c, 1.6, 0.25, 6 + prog * 16);
    marks.add(MARK.GLOW, b.x, g + LIFT, b.y, 0, r * 1.6, r * 1.6, 0, c, 0.5, 0, 6 + prog * 16);
    if (P === GREAT.pillar) shine(b.x, g, b.y, def, 1);
  }

  /** The light of the fleet's beacon on the ground around it, at `k` of its strength. */
  const shine = (x, y, z, def, k) => lights.pulse(x, y + G.light.up, z, def.color, G.light.level * k, G.light.reach, 0.15, G);

  const facing = { x: 0, y: 0, z: 0, across: 0, along: 0 }; // a disc square to the view: its middle and the way to its right
  /** Point of that disc at angle a, `far` from its middle. */
  function onDisc(a, far, out) {
    out.x = facing.x + facing.across * Math.cos(a) * far;
    out.y = facing.y + Math.sin(a) * far;
    out.z = facing.z + facing.along * Math.cos(a) * far;
    return out;
  }

  /** Four brackets and ticks around a machine, square to the view, that close in on it as q goes 0 → 1, and a ring at its feet. */
  function drawReticle(prey, c, q) {
    const R = B.reticle, { radius, height } = ENEMIES[prey.type], g = ground(prey.x, prey.y) + (prey.z || 0), y = g + height / 2;
    const dx = prey.x - camPos.x, dz = prey.y - camPos.z, flat = Math.hypot(dx, dz) || 1, d = distance(prey.x, y, prey.y);
    const r = seen(Math.max(radius, height / 2) * R.size, d, R) * (1 + R.open * (1 - q)), w = seen(R.width, d, R.line);
    Object.assign(facing, { x: prey.x, y, z: prey.y, across: -dz / flat, along: dx / flat });
    for (let i = 0; i < 4; i++) {
      const mid = fx.now * R.turn + (i * TAU) / 4;
      onDisc(mid, r * R.tick, before);
      onDisc(mid, r, at);
      tracers.add(before.x, before.y, before.z, at.x, at.y, at.z, w, C.white, R.gain, 1);
      onDisc(mid - R.bracket, r, before);
      for (let s = 1 - R.segments; s <= R.segments; s++) {
        onDisc(mid + (R.bracket * s) / R.segments, r, at);
        tracers.add(before.x, before.y, before.z, at.x, at.y, at.z, w, c, R.gain, 1);
        Object.assign(before, at);
      }
    }
    marks.add(MARK.RING, prey.x, g + LIFT, prey.y, 0, radius * R.feet, radius * R.feet, q, c, R.gain, 0.15);
  }

  return {
    /** A beacon in the air or on the ground, without the area of its strike. */
    draw(b, def, c) {
      if (b.flight) drawTrail(b, def, c); // a strike nobody threw has no way behind it
      if (!b.landed) {
        drawHead(b, def, c);
        drawMarker(b, c);
        return;
      }
      drawPillar(b, def, c);
      if (b.prey) drawReticle(b.prey, c, clamp(1 - b.timer / b.delay, 0, 1));
    },
    /** The fleet's beacon goes on burning at (x, y) while its guns fire, t s after they began. */
    burn({ x, y, t }, def, c) {
      if (t >= G.burns) return;
      const P = GREAT.pillar, g = ground(x, y), k = clamp((G.burns - t) / G.fades, 0, 1), w = seen(P.width, distance(x, g, y), P) * (0.4 + 0.6 * k);
      tracers.add(x, g + P.height, y, x, g, y, w, c, P.gain * k, 0);
      tracers.add(x, g + P.height * 0.6, y, x, g, y, w * P.core, C.white, P.coreGain * k, 0);
      tracers.glow(x, g + 4, y, w * P.foot, c, P.footGain * k);
      shine(x, g, y, def, k * (G.light.rest + (1 - G.light.rest) * Math.exp(-t / G.pillar.flare[1] / 3)));
    },
    /** It has come down at (x, y): a flash, a shock ring and sparks. */
    land({ x, y }, def, c) {
      const L = B.landing, g = ground(x, y), d = distance(x, g, y);
      flash(x, g + L.lift, y, seen(L.flash, d, L), c, L.gain, L.flashLife, 1.6);
      if (def.kind === G.kind) flash(x, g + L.lift, y, seen(G.blind.size, d, G.blind), C.white, G.blind.gain, G.blind.life, 1.2);
      transient('shock', x, y, g, Math.max(L.ring, markerRadius(d) * 2), L.life, c, L.ringGain);
      sparkBurst(x, g + 4, y, count(L.sparks * fx.em, 6), L.speed, c, 0.6, 1.1, 600, 0.05, g + 0.5, 0.5);
      lights.pulse(x, g + L.lift * 2, y, def.color, L.light, L.reach, L.life);
    },
  };
}
