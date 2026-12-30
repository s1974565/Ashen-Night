// Animated backdrop for menus and story scenes (#bg, 2D canvas): night sky and moon, valley ridges with
// silhouetted mechs on watch, the capital beyond them, burning villages and smoke, a far swarm's glinting eyes, searchlights,
// the orbital station crossing and the odd strike falling far away. Static layers are cached per size.
import * as pigment from '../theme/effects.ts';
import { capitalPicture } from './sky/capital/silhouette.ts';

const DPR_CAP = 1.5;
const CAPITAL = { x: 0.5, y: 0.71, width: 0.86, pixels: 1600 }; // where it stands and how wide it is: shares of the width and height; pixels: width of the picture
const STRIKE_EVERY = 7; // s between distant orbital strikes
const STRIKE_LEN = 1.2; // s from streak to fading flash
const SWARM = 70; // glinting eyes in the far valley
const ASH = 140;
const FIRES = [[0.34, 0.735, 1], [0.58, 0.745, 1.4], [0.9, 0.73, 0.8]]; // x, y (of H), size
const MECHS = [
  { x: 0.13, ground: 0.93, scale: 2.2, face: 1, light: 0.0 },
  { x: 0.74, ground: 0.815, scale: 1.05, face: -1, light: 2.1 },
  { x: 0.83, ground: 0.8, scale: 0.8, face: -1, light: 4.0 },
];
type Ridge = [number, number, number, number, string];
const RIDGES: Record<string, Ridge> = { far: [0.685, 0.028, 5, 1.3, pigment.slate207], mid: [0.77, 0.035, 8, 4.1, pigment.slate163], near: [0.88, 0.03, 13, 2.2, pigment.gray128] };

// Mech silhouette in unit space (height ≈ 110, facing +x, feet at y = 0).
const HULL: [number, number][] = [[-30, -60], [16, -63], [36, -74], [38, -86], [22, -97], [-10, -102], [-31, -92]];
const LEGS: [number, number][][] = [[[-10, -58], [8, -34], [-4, -8], [-18, 0], [6, 0]], [[10, -58], [26, -32], [16, -8], [2, 0], [28, 0]]]; // hip, knee, ankle, heel, toe

/** Returns draw(dt, mood) where mood 0 = cold night, 1 = later nights (warmer, smokier). */
export function createBackdrop(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const rnd = Math.random;
  const ash = Array.from({ length: ASH }, () => ({ x: rnd(), y: rnd(), s: 0.5 + rnd() * 2, v: 0.004 + rnd() * 0.012, d: rnd() * 6 }));
  const stars = Array.from({ length: 170 }, () => ({ x: rnd(), y: rnd() * 0.55, a: rnd(), s: rnd() < 0.1 ? 2 : 1.2 }));
  const swarm = Array.from({ length: SWARM }, () => ({ x: rnd(), y: 0.715 + rnd() * 0.035, v: 0.004 + rnd() * 0.01, p: rnd() * 6 }));
  const strike = { t: 3, x: 0.7 };
  const layers = { back: document.createElement('canvas'), front: document.createElement('canvas'), key: '' };
  let time = 0, capital: ReturnType<typeof capitalPicture> | null = null; // the city's picture, made once and scaled

  function fit() {
    const dpr = Math.min(DPR_CAP, globalThis.devicePixelRatio || 1);
    const width = Math.round(canvas.clientWidth * dpr), height = Math.round(canvas.clientHeight * dpr);
    if (width && height && (canvas.width !== width || canvas.height !== height)) { canvas.width = width; canvas.height = height; }
  }

  const ridgeY = (width: number, height: number, [base, amp, freq, seed]: Ridge, screenX: number) => {
    const progress = screenX / width;
    return height * (base + Math.sin(progress * freq + seed) * amp + Math.sin(progress * freq * 2.7 + seed * 2) * amp * 0.4);
  };

  function ridge(context: CanvasRenderingContext2D, width: number, height: number, spec: Ridge) {
    context.fillStyle = spec[4];
    context.beginPath();
    context.moveTo(0, height);
    for (let col = 0; col <= width + 8; col += 8) context.lineTo(col, ridgeY(width, height, spec, col));
    context.lineTo(width, height);
    context.closePath();
    context.fill();
  }

  function glow(context: CanvasRenderingContext2D, screenX: number, screenY: number, radius: number, rgb: string, opacity: number) {
    if (radius <= 0) return;
    const gradient = context.createRadialGradient(screenX, screenY, 0, screenX, screenY, radius);
    gradient.addColorStop(0, `rgba(${rgb},${opacity})`);
    gradient.addColorStop(1, `rgba(${rgb},0)`);
    context.fillStyle = gradient;
    context.fillRect(screenX - radius, screenY - radius, radius * 2, radius * 2);
  }

  /** A standing mech silhouette with a rim of firelight. */
  function mech(context: CanvasRenderingContext2D, screenX: number, screenY: number, scale: number, face: number) {
    context.save();
    context.translate(screenX, screenY);
    context.scale(scale * face, scale);
    context.lineJoin = context.lineCap = 'round';
    context.strokeStyle = context.fillStyle = pigment.slate127;
    for (const [hip, knee, ankle, heel, toe] of LEGS) {
      context.lineWidth = 10;
      context.beginPath(); context.moveTo(...hip); context.lineTo(...knee); context.stroke(); // thigh
      context.lineWidth = 6;
      context.beginPath(); context.moveTo(...knee); context.lineTo(...ankle); context.moveTo(...heel); context.lineTo(...toe); context.stroke(); // shin, foot
      context.beginPath(); context.arc(...knee, 6, 0, Math.PI * 2); context.fill();
    }
    context.beginPath();
    HULL.forEach(([px, py], index) => (index ? context.lineTo(px, py) : context.moveTo(px, py)));
    context.closePath();
    context.fill();
    context.fillRect(8, -80, 50, 10); // cannon shroud
    context.fillRect(56, -77, 22, 4); // barrel
    context.fillRect(-26, -114, 30, 13); // rocket pod
    context.lineWidth = 1.2;
    context.beginPath(); context.moveTo(-22, -101); context.lineTo(-27, -132); context.stroke(); // antenna
    context.strokeStyle = pigment.backdrop.rim; // firelight on the back edges
    context.lineWidth = 1.5;
    context.beginPath(); context.moveTo(-31, -92); context.lineTo(-10, -102); context.lineTo(22, -97); context.moveTo(-26, -114); context.lineTo(4, -114); context.stroke();
    context.restore();
  }

  function buildLayers(width: number, height: number) {
    for (const cv of [layers.back, layers.front]) { cv.width = width; cv.height = height; }
    const context = layers.back.getContext('2d')!;
    capital ??= capitalPicture(CAPITAL.pixels);
    const span = CAPITAL.width * width, elevation = (span * capital.height) / capital.width;
    context.drawImage(capital, CAPITAL.x * width - span / 2, CAPITAL.y * height - elevation, span, elevation);
    ridge(context, width, height, RIDGES.far);
    const canvasContext = layers.front.getContext('2d')!;
    ridge(canvasContext, width, height, RIDGES.mid);
    for (const machine of MECHS) {
      const posX = machine.x * width, scale = (machine.scale * height) / 900;
      mech(canvasContext, posX, ridgeY(width, height, machine.ground > 0.85 ? RIDGES.near : RIDGES.mid, posX) + 4 * scale, scale, machine.face);
    }
    ridge(canvasContext, width, height, RIDGES.near);
    layers.key = `${width}x${height}`;
  }

  function sky(width: number, height: number, mood: number) {
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, pigment.slate121);
    gradient.addColorStop(0.5, mood ? pigment.smoke204 : pigment.slate181);
    gradient.addColorStop(0.72, mood ? pigment.brick291 : pigment.stone244);
    gradient.addColorStop(1, pigment.gray146);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    for (const star of stars) {
      ctx.fillStyle = `rgba(${pigment.backdrop.stars},${0.2 + 0.25 * Math.sin(time * 0.8 + star.a * 10)})`;
      ctx.fillRect(star.x * width, star.y * height, star.s, star.s);
    }
    const mx = width * 0.8, my = height * 0.2, mr = height * 0.045;
    glow(ctx, mx, my, mr * 6, pigment.backdrop.moon, 0.12);
    ctx.fillStyle = pigment.slate850;
    ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pigment.backdrop.crater;
    ctx.beginPath();
    ctx.arc(mx - mr * 0.3, my + mr * 0.2, mr * 0.35, 0, Math.PI * 2);
    ctx.arc(mx + mr * 0.35, my - mr * 0.3, mr * 0.2, 0, Math.PI * 2);
    ctx.fill();
    glow(ctx, mx + mr * 0.9, my + mr * 0.5, mr * 1.6, pigment.backdrop.shadow, 0.35); // shaded limb
  }

  function station(width: number, height: number) {
    const ox = ((time * 0.006) % 1.2 - 0.1) * width;
    glow(ctx, ox, height * 0.12, 10, pigment.backdrop.stationGlow, 0.5);
    ctx.fillStyle = pigment.backdrop.station;
    ctx.fillRect(ox - 1, height * 0.12 - 1, 2.5, 2.5);
  }

  /** A far strike: a falling streak, then a flash on the valley floor. */
  function farStrike(width: number, height: number, dt: number) {
    strike.t -= dt;
    if (strike.t < -STRIKE_LEN) { strike.t = STRIKE_EVERY * (0.6 + rnd() * 0.8); strike.x = 0.25 + rnd() * 0.6; }
    if (strike.t >= 0) return;
    const gain = -strike.t / STRIKE_LEN, sx = strike.x * width;
    if (gain < 0.35) {
      const posY = height * (0.1 + gain * 1.75);
      ctx.strokeStyle = pigment.backdrop.streak;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx, posY - height * 0.09); ctx.lineTo(sx, posY); ctx.stroke();
    } else {
      glow(ctx, sx, height * 0.72, width * 0.14 * (1.3 - gain), pigment.backdrop.blast, 0.6 * (1 - gain));
      glow(ctx, sx, height * 0.72, width * 0.03, pigment.backdrop.flash, 0.8 * (1 - gain) ** 2);
    }
  }

  function fires(width: number, height: number, mood: number) {
    for (const [fx, fy, size] of FIRES) {
      const posX = fx * width, posY = fy * height, fl = 0.85 + 0.15 * Math.sin(time * 7 + fx * 30) * Math.sin(time * 3.1 + fx * 9);
      glow(ctx, posX, posY, width * 0.09 * size, pigment.backdrop.fire, (0.22 + mood * 0.08) * fl);
      glow(ctx, posX, posY, width * 0.012 * size, pigment.backdrop.ember, 0.7 * fl);
      for (let index = 0; index < 4; index++) { // smoke column
        const progress = ((time * 0.04 + index / 4 + fx) % 1), radius = width * (0.02 + progress * 0.05) * size;
        glow(ctx, posX + Math.sin(time * 0.3 + index) * width * 0.01 + progress * width * 0.04, posY - progress * height * 0.42, radius, pigment.backdrop.smoke, 0.5 * (1 - progress));
      }
    }
    glow(ctx, width * 0.55, height * 0.78, width * 0.5, pigment.backdrop.haze, 0.1 + 0.03 * Math.sin(time * 1.3) + mood * 0.05);
  }

  function swarmEyes(width: number, height: number, dt: number) {
    ctx.fillStyle = `rgba(${pigment.backdrop.haze},0.9)`;
    for (const enemy of swarm) {
      enemy.x -= enemy.v * dt;
      if (enemy.x < -0.02) enemy.x = 1.02;
      if (Math.sin(time * 2 + enemy.p) < -0.6) continue; // blink
      ctx.fillRect(enemy.x * width, enemy.y * height + Math.sin(time * 6 + enemy.p) * 1.2, 2, 1.5);
    }
  }

  function searchlights(width: number, height: number) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const mech of MECHS) {
      const scale = (mech.scale * height) / 900, posX = mech.x * width + 32 * scale * mech.face;
      const posY = ridgeY(width, height, mech.ground > 0.85 ? RIDGES.near : RIDGES.mid, mech.x * width) - 84 * scale;
      const angle = (mech.face > 0 ? 0 : Math.PI) + Math.sin(time * 0.25 + mech.light) * 0.35 * mech.face + 0.12 * mech.face;
      const length = width * 0.32 * Math.min(1.2, scale), spread = 0.06;
      const gradient = ctx.createRadialGradient(posX, posY, 0, posX, posY, length);
      gradient.addColorStop(0, `rgba(${pigment.backdrop.beam},0.13)`);
      gradient.addColorStop(1, `rgba(${pigment.backdrop.beam},0)`);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(posX, posY);
      ctx.lineTo(posX + Math.cos(angle - spread) * length, posY + Math.sin(angle - spread) * length);
      ctx.lineTo(posX + Math.cos(angle + spread) * length, posY + Math.sin(angle + spread) * length);
      ctx.fill();
      glow(ctx, posX, posY, 7 * scale + 3, pigment.backdrop.visor, 0.9); // visor
    }
    ctx.restore();
  }

  function ashFall(width: number, height: number, dt: number) {
    for (const flake of ash) {
      flake.y += flake.v * dt;
      flake.x += Math.sin(time * 0.5 + flake.d) * 0.0004;
      if (flake.y > 1) { flake.y = 0; flake.x = rnd(); }
      ctx.fillStyle = `rgba(${pigment.backdrop.ash},${0.22 + 0.2 * Math.sin(time + flake.d)})`;
      ctx.fillRect(flake.x * width, flake.y * height, flake.s, flake.s);
    }
  }

  return function draw(dt: number, mood = 0) {
    fit();
    time += dt;
    const widthLook = canvas.width, heightLook = canvas.height;
    if (layers.key !== `${widthLook}x${heightLook}`) buildLayers(widthLook, heightLook);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    sky(widthLook, heightLook, mood);
    station(widthLook, heightLook);
    farStrike(widthLook, heightLook, dt);
    ctx.drawImage(layers.back, 0, 0);
    fires(widthLook, heightLook, mood);
    swarmEyes(widthLook, heightLook, dt);
    ctx.drawImage(layers.front, 0, 0);
    searchlights(widthLook, heightLook);
    ashFall(widthLook, heightLook, dt);
  };
}
