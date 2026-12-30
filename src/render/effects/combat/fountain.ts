// The earth a heavy shell throws up: narrow jets, each a string of clumps that thins out toward its tip, over a stout foot, and what
// lies loose around the crater whipped up low over the ground for a moment. No light of its own.
import type { Toolkit, Color } from '../toolkit.ts';
import type { Variant } from '../../../config/records.ts';
import { FX } from '../../../config/index.ts';
import { TAU } from '../../../core/math.ts';
import { rand, pick, emits, hash } from '../util.ts';

type Fountain = Variant<NonNullable<ReturnType<typeof import('./style.ts').resolveSource>['fountain']>>;

const fountainLook = FX.explosion.fountain;

/** Speed that carries earth `h` units up. */
const speedTo = (height: number) => fountainLook.speed[0] + fountainLook.speed[1] * height;

/** Colour of the earth thrown up from ground whose dust is `dust`. */
export const earthOf = (dust: Color) => {
  const gain = (fountainLook.earth[0] / Math.max(1e-3, dust[0] * 0.21 + dust[1] * 0.72 + dust[2] * 0.07)) ** fountainLook.earth[1];
  return dust.map((channel) => channel * gain);
};

/** Fountains on the shared toolkit. Returns fountain(x, z, y0, R, style, dust, k): style: `fountain` of the blast's source, c: colour of the earth, k: count multiplier. */
export function createFountain({ droplet, varied }: Toolkit) {
  function jet(posX: number, posZ: number, y0: number, height: number, size: number, color: Color) {
    const { jet: jetLook } = fountainLook, angle = Math.random() * TAU, lean = jetLook.lean * Math.sqrt(Math.random()), up = speedTo(height * pick(jetLook.height)), life = pick(jetLook.life);
    const dx = Math.cos(angle) * lean, dz = Math.sin(angle) * lean;
    for (let index = 0; index < jetLook.clumps; index++) {
      const progress = index / (jetLook.clumps - 1), speed = up * (1 - jetLook.string * (1 - progress)), scale = size * (1 - jetLook.thin * progress) * rand(0.8, 1.2);
      droplet(
        posX + dx * size, y0 + 2, posZ + dz * size, dx * speed, speed, dz * speed,
        varied(color, pick(jetLook.tone)), scale * jetLook.grow[0], scale * jetLook.grow[1], life, 0,
        fountainLook.drag, 0, y0, 0, fountainLook.gravity, 1, jetLook.stretch
      );
    }
  }

  return function fountain(posX: number, posZ: number, y0: number, radius: number, { height, jets, dust, big }: Fountain, color: Color, gain: number) {
    const large = big && hash(posX * 0.37 + posZ) < big.share; // which rounds go deeper than the others hangs on where they land
    const scale = radius * pick(fountainLook.vary) * (large ? big.scale : 1), elevation = scale * height, { foot, skirt } = fountainLook;
    for (let index = emits(jets * gain); index > 0; index--) jet(posX, posZ, y0, elevation, scale * pick(fountainLook.jet.size), color);
    for (let index = emits(foot.count * gain); index > 0; index--) {
      droplet(posX + rand(-0.12, 0.12) * scale, y0 + scale * 0.1, posZ + rand(-0.12, 0.12) * scale, rand(-0.2, 0.2) * scale, speedTo(elevation * pick(foot.height)), rand(-0.2, 0.2) * scale,
        varied(color, pick(foot.tone)), scale * foot.size[0], scale * foot.size[1], pick(foot.life), 0, fountainLook.drag, 0, y0, 0, fountainLook.gravity, foot.opacity, foot.stretch);
    }
    for (let index = 0, count = emits(skirt.count * dust * gain), from = Math.random() * TAU; index < count; index++) {
      const angle = from + (index / count) * TAU, sp = scale * pick(skirt.speed);
      droplet(posX + Math.cos(angle) * scale * 0.2, y0 + 3, posZ + Math.sin(angle) * scale * 0.2, Math.cos(angle) * sp, rand(4, 16), Math.sin(angle) * sp,
        color, scale * skirt.size[0], scale * skirt.size[1], pick(skirt.life), 4, skirt.drag, 0, y0, 0, null, skirt.opacity, skirt.flat);
    }
  };
}
