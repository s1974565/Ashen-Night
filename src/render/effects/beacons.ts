// Strike beacons: the thrown head with its glowing arc and the marker where it will come down, the landing, the pillar of light while
// its timer runs, and the reticle on the machine a railgun has picked. That of the fleet (FX.beacon.great) is far brighter, and burns on.
// All in the colour of the strike; the head, the trail and the pillar shine through fog and keep a least size on screen, so that a throw can be followed to the far end of its range.
import type { Beacon, ThrownBeacon, StrikeDef, GunTarget } from '../../sim/types.ts';
import type { Point } from '../../core/math.ts';
import type { Position, HeightAt } from '../types.ts';
import type { Toolkit, Color } from './toolkit.ts';
import { ENEMIES, FX } from '../../config/index.ts';
import { TAU, clamp, lerp } from '../../core/math.ts';
import { rand, pick, count, emits } from './util.ts';
import { MARK } from './marks.ts';

const beaconLook = FX.beacon, greatLook = beaconLook.great, GREAT = {
  ...beaconLook, head: { ...beaconLook.head, ...greatLook.head },
  trail: { ...beaconLook.trail, ...greatLook.trail }, pillar: { ...beaconLook.pillar, ...greatLook.pillar }
};
const looksOf = (def: StrikeDef) => (def.kind === greatLook.kind ? GREAT : beaconLook);
const LIFT = FX.telegraph.lift;

/** Beacon effects on the shared toolkit; ground(x, y): how high whatever stands there is met. */
export function createBeacons(fx: Toolkit, ground: HeightAt) {
  const { tracers, marks, spark, sparkBurst, flash, transient, lights, outline, camPos, C: colors } = fx;
  const distance = (posX: number, posY: number, posZ: number) => Math.hypot(posX - camPos.x, posY - camPos.y, posZ - camPos.z);
  /** `size` kept between the shares `least` and `most` of its distance d: it neither vanishes far away nor fills the view up close. */
  const seen = (size: number, range: number, { least, most = Infinity }: { least: number; most?: number }) => clamp(size, range * least, range * most);
  const markerRadius = (range: number) => seen(beaconLook.marker.radius, range, beaconLook.marker);

  const at = {} as Position, before = {} as Position; // scratch points on an arc
  /** Point at share s of a beacon's flight. */
  function arc(beacon: ThrownBeacon, scale: number, out: Position) {
    out.x = lerp(beacon.sx, beacon.tx, scale);
    out.z = lerp(beacon.sy, beacon.ty, scale);
    out.y = lerp(beacon.from, ground(beacon.tx, beacon.ty), scale) + 4 * beacon.apex * scale * (1 - scale);
    return out;
  }

  /** The way it has flown, each piece glowing for `linger` s after the head went through. */
  function drawTrail(beacon: ThrownBeacon, def: StrikeDef, color: Color) {
    const trailLook = looksOf(def).trail, flown = Math.min(1, beacon.t / beacon.flight);
    let old = 0;
    arc(beacon, 0, before);
    for (let index = 0; index < trailLook.segments * flown; index++) {
      const end = Math.min(flown, (index + 1) / trailLook.segments), glow = clamp(1 - (beacon.t - end * beacon.flight) / trailLook.linger, 0, 1) ** 2;
      arc(beacon, end, at);
      if (glow > 0) {
        const width = seen(trailLook.width, distance(at.x, at.y, at.z), trailLook) * (0.4 + 0.6 * glow);
        tracers.add(before.x, before.y, before.z, at.x, at.y, at.z, width, color, trailLook.gain * glow, old / glow);
        tracers.add(before.x, before.y, before.z, at.x, at.y, at.z, width * trailLook.core, colors.white, trailLook.gain * glow * glow, old / glow);
      }
      old = glow;
      Object.assign(before, at);
    }
  }

  /** The spinning head: a glow around a white core and two arms that turn across the flight. */
  function drawHead(beacon: ThrownBeacon, def: StrikeDef, color: Color) {
    const headLook = looksOf(def).head, sparksLook = beaconLook.sparks, { x: posX, y: posY, z: posZ } = arc(beacon, Math.min(1, beacon.t / beacon.flight), at);
    const radius = seen(headLook.size, distance(posX, posY, posZ), headLook), groundY = ground(posX, posZ);
    tracers.glow(posX, posY, posZ, radius * (1 + headLook.beat[0] * Math.sin(beacon.t * headLook.beat[1])), color, headLook.gain);
    tracers.glow(posX, posY, posZ, radius * headLook.core, colors.white, headLook.gain);
    for (let index = 0; index < 2; index++) {
      const angle = beacon.t * headLook.spin + (index * TAU) / 4, side = Math.cos(angle) * radius * headLook.arm, up = Math.sin(angle) * radius * headLook.arm;
      tracers.add(
        posX + beacon.dirY * side, posY - up, posZ - beacon.dirX * side, posX - beacon.dirY * side, posY + up,
        posZ + beacon.dirX * side, radius * headLook.armWidth, index ? color : colors.white, headLook.gain, 1
      );
    }
    for (let index = emits(sparksLook.rate * fx.em * fx.dt); index > 0; index--) {
      spark(
        posX, posY, posZ, rand(-sparksLook.side, sparksLook.side), pick(sparksLook.up),
        rand(-sparksLook.side, sparksLook.side), color, sparksLook.gain, pick(sparksLook.life), sparksLook.width,
        sparksLook.width * 0.3, sparksLook.gravity, 0.6, 0.04, groundY
      );
    }
    lights.pulse(posX, posY, posZ, def.color, headLook.light.level, headLook.light.reach, 0.1, beacon);
  }

  /** Where it will land: a pulsing ring, and a circle that reaches its middle together with the beacon. */
  function drawMarker(beacon: ThrownBeacon, color: Color) {
    const markerLook = beaconLook.marker, posX = beacon.tx, posZ = beacon.ty, groundY = ground(posX, posZ), range = distance(posX, groundY, posZ);
    const left = 1 - Math.min(1, beacon.t / beacon.flight), radius = markerRadius(range), width = seen(markerLook.width, range, markerLook.line);
    const gain = markerLook.gain[0] + markerLook.gain[1] * Math.sin(fx.now * markerLook.pulse * TAU);
    outline.ring(posX, posZ, radius, color, gain, 1, fx.now * markerLook.turn, radius * markerLook.posts, width);
    if (left > 0) outline.ring(posX, posZ, radius * markerLook.from * left, color, markerLook.gain[0], 1, 0, 0, width);
    marks.add(MARK.GLOW, posX, groundY + LIFT, posZ, 0, radius * 2, radius * 2, 0, color, markerLook.glow, 0, 0);
    tracers.add(posX, groundY + markerLook.column, posZ, posX, groundY, posZ, width, color, markerLook.columnGain * gain, 0);
  }

  /** The pillar over a beacon that has landed, bursting out wide at first, and the ring that fills as its timer runs down. */
  function drawPillar(beacon: Beacon, def: StrikeDef, color: Color) {
    const pillarLook = looksOf(def).pillar, groundY = ground(beacon.x, beacon.y), range = distance(beacon.x, groundY, beacon.y), prog = clamp(1 - beacon.timer / beacon.delay, 0, 1);
    const beat = 0.8 + 0.2 * Math.sin(fx.now * (6 + prog * 16)), flare = 1 + pillarLook.flare[0] * clamp(1 - (beacon.delay - beacon.timer) / pillarLook.flare[1], 0, 1);
    const width = seen(pillarLook.width, range, pillarLook) * flare, radius = markerRadius(range);
    tracers.add(beacon.x, groundY + pillarLook.height, beacon.y, beacon.x, groundY, beacon.y, width, color, pillarLook.gain * beat, 0);
    tracers.add(beacon.x, groundY + pillarLook.height * 0.6, beacon.y, beacon.x, groundY, beacon.y, width * pillarLook.core, colors.white, pillarLook.coreGain * beat, 0);
    tracers.glow(beacon.x, groundY + 4, beacon.y, width * pillarLook.foot, color, pillarLook.footGain * beat);
    marks.add(MARK.RING, beacon.x, groundY + LIFT, beacon.y, 0, radius, radius, prog, color, 1.6, 0.25, 6 + prog * 16);
    marks.add(MARK.GLOW, beacon.x, groundY + LIFT, beacon.y, 0, radius * 1.6, radius * 1.6, 0, color, 0.5, 0, 6 + prog * 16);
    if (pillarLook === GREAT.pillar) shine(beacon.x, groundY, beacon.y, def, 1);
  }

  /** The light of the fleet's beacon on the ground around it, at `k` of its strength. */
  const shine = (posX: number, posY: number, posZ: number, def: StrikeDef, gain: number) => lights.pulse(
    posX, posY + greatLook.light.up, posZ, def.color, greatLook.light.level * gain, greatLook.light.reach, 0.15,
    greatLook
  );

  const facing = { x: 0, y: 0, z: 0, across: 0, along: 0 }; // a disc square to the view: its middle and the way to its right
  /** Point of that disc at angle a, `far` from its middle. */
  function onDisc(angle: number, far: number, out: Position) {
    out.x = facing.x + facing.across * Math.cos(angle) * far;
    out.y = facing.y + Math.sin(angle) * far;
    out.z = facing.z + facing.along * Math.cos(angle) * far;
    return out;
  }

  /** Four brackets and ticks around a machine, square to the view, that close in on it as q goes 0 → 1, and a ring at its feet. */
  function drawReticle(prey: GunTarget, color: Color, share: number) {
    const reticleLook = beaconLook.reticle, { radius, height } = ENEMIES[prey.type], groundY = ground(prey.x, prey.y) + (prey.z || 0), posY = groundY + height / 2;
    const dx = prey.x - camPos.x, dz = prey.y - camPos.z, flat = Math.hypot(dx, dz) || 1, range = distance(prey.x, posY, prey.y);
    const extent = seen(Math.max(radius, height / 2) * reticleLook.size, range, reticleLook) * (1 + reticleLook.open * (1 - share)), width = seen(reticleLook.width, range, reticleLook.line);
    Object.assign(facing, { x: prey.x, y: posY, z: prey.y, across: -dz / flat, along: dx / flat });
    for (let index = 0; index < 4; index++) {
      const mid = fx.now * reticleLook.turn + (index * TAU) / 4;
      onDisc(mid, extent * reticleLook.tick, before);
      onDisc(mid, extent, at);
      tracers.add(before.x, before.y, before.z, at.x, at.y, at.z, width, colors.white, reticleLook.gain, 1);
      onDisc(mid - reticleLook.bracket, extent, before);
      for (let scale = 1 - reticleLook.segments; scale <= reticleLook.segments; scale++) {
        onDisc(mid + (reticleLook.bracket * scale) / reticleLook.segments, extent, at);
        tracers.add(before.x, before.y, before.z, at.x, at.y, at.z, width, color, reticleLook.gain, 1);
        Object.assign(before, at);
      }
    }
    marks.add(MARK.RING, prey.x, groundY + LIFT, prey.y, 0, radius * reticleLook.feet, radius * reticleLook.feet, share, color, reticleLook.gain, 0.15);
  }

  return {
    /** A beacon in the air or on the ground, without the area of its strike. */
    draw(beacon: Beacon, def: StrikeDef, color: Color) {
      if (beacon.flight) drawTrail(beacon, def, color); // a strike nobody threw has no way behind it
      if (!beacon.landed) {
        drawHead(beacon, def, color);
        drawMarker(beacon, color);
        return;
      }
      drawPillar(beacon, def, color);
      if (beacon.prey) drawReticle(beacon.prey, color, clamp(1 - beacon.timer / beacon.delay, 0, 1));
    },
    /** The fleet's beacon goes on burning at (x, y) while its guns fire, t s after they began. */
    burn({ x: posX, y: posY, t: time }: Point & { t: number }, def: StrikeDef, color: Color) {
      if (time >= greatLook.burns) return;
      const pillarLook = GREAT.pillar, groundY = ground(posX, posY), gain = clamp((greatLook.burns - time) / greatLook.fades, 0, 1), width = seen(pillarLook.width, distance(posX, groundY, posY), pillarLook) * (0.4 + 0.6 * gain);
      tracers.add(posX, groundY + pillarLook.height, posY, posX, groundY, posY, width, color, pillarLook.gain * gain, 0);
      tracers.add(posX, groundY + pillarLook.height * 0.6, posY, posX, groundY, posY, width * pillarLook.core, colors.white, pillarLook.coreGain * gain, 0);
      tracers.glow(posX, groundY + 4, posY, width * pillarLook.foot, color, pillarLook.footGain * gain);
      shine(posX, groundY, posY, def, gain * (greatLook.light.rest + (1 - greatLook.light.rest) * Math.exp(-time / greatLook.pillar.flare[1] / 3)));
    },
    /** It has come down at (x, y): a flash, a shock ring and sparks. */
    land({ x: posX, y: posY }: Point, def: StrikeDef, color: Color) {
      const landingLook = beaconLook.landing, groundY = ground(posX, posY), range = distance(posX, groundY, posY);
      flash(posX, groundY + landingLook.lift, posY, seen(landingLook.flash, range, landingLook), color, landingLook.gain, landingLook.flashLife, 1.6);
      if (def.kind === greatLook.kind) flash(
        posX, groundY + landingLook.lift, posY, seen(greatLook.blind.size, range, greatLook.blind), colors.white,
        greatLook.blind.gain, greatLook.blind.life, 1.2
      );
      transient('shock', posX, posY, groundY, Math.max(landingLook.ring, markerRadius(range) * 2), landingLook.life, color, landingLook.ringGain);
      sparkBurst(posX, groundY + 4, posY, count(landingLook.sparks * fx.em, 6), landingLook.speed, color, 0.6, 1.1, 600, 0.05, groundY + 0.5, 0.5);
      lights.pulse(posX, groundY + landingLook.lift * 2, posY, def.color, landingLook.light, landingLook.reach, landingLook.life);
    },
  };
}
