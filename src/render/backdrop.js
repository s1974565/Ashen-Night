// Animated backdrop for menus and story scenes (#bg, 2D canvas): night sky and moon, valley ridges with
// silhouetted mechs on watch, the capital beyond them, burning villages and smoke, a far swarm's glinting eyes, searchlights,
// the orbital station crossing and the odd strike falling far away. Static layers are cached per size.
import { capitalPicture } from './sky/capital/silhouette.js';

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
const RIDGES = { far: [0.685, 0.028, 5, 1.3, '#121821'], mid: [0.77, 0.035, 8, 4.1, '#0b0e13'], near: [0.88, 0.03, 13, 2.2, '#060709'] };

// Mech silhouette in unit space (height ≈ 110, facing +x, feet at y = 0).
const HULL = [[-30, -60], [16, -63], [36, -74], [38, -86], [22, -97], [-10, -102], [-31, -92]];
const LEGS = [[[-10, -58], [8, -34], [-4, -8], [-18, 0], [6, 0]], [[10, -58], [26, -32], [16, -8], [2, 0], [28, 0]]]; // hip, knee, ankle, heel, toe

/** Returns draw(dt, mood) where mood 0 = cold night, 1 = later nights (warmer, smokier). */
export function createBackdrop(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const rnd = Math.random;
  const ash = Array.from({ length: ASH }, () => ({ x: rnd(), y: rnd(), s: 0.5 + rnd() * 2, v: 0.004 + rnd() * 0.012, d: rnd() * 6 }));
  const stars = Array.from({ length: 170 }, () => ({ x: rnd(), y: rnd() * 0.55, a: rnd(), s: rnd() < 0.1 ? 2 : 1.2 }));
  const swarm = Array.from({ length: SWARM }, () => ({ x: rnd(), y: 0.715 + rnd() * 0.035, v: 0.004 + rnd() * 0.01, p: rnd() * 6 }));
  const strike = { t: 3, x: 0.7 };
  const layers = { back: document.createElement('canvas'), front: document.createElement('canvas'), key: '' };
  let t = 0, capital = null; // the city's picture, made once and scaled

  function fit() {
    const dpr = Math.min(DPR_CAP, globalThis.devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; }
  }

  const ridgeY = (W, H, [base, amp, freq, seed], x) => {
    const u = x / W;
    return H * (base + Math.sin(u * freq + seed) * amp + Math.sin(u * freq * 2.7 + seed * 2) * amp * 0.4);
  };

  function ridge(c, W, H, spec) {
    c.fillStyle = spec[4];
    c.beginPath();
    c.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8) c.lineTo(x, ridgeY(W, H, spec, x));
    c.lineTo(W, H);
    c.closePath();
    c.fill();
  }

  function glow(c, x, y, r, rgb, a) {
    if (r <= 0) return;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }

  /** A standing mech silhouette with a rim of firelight. */
  function mech(c, x, y, s, face) {
    c.save();
    c.translate(x, y);
    c.scale(s * face, s);
    c.lineJoin = c.lineCap = 'round';
    c.strokeStyle = c.fillStyle = '#05070a';
    for (const [hip, knee, ankle, heel, toe] of LEGS) {
      c.lineWidth = 10;
      c.beginPath(); c.moveTo(...hip); c.lineTo(...knee); c.stroke(); // thigh
      c.lineWidth = 6;
      c.beginPath(); c.moveTo(...knee); c.lineTo(...ankle); c.moveTo(...heel); c.lineTo(...toe); c.stroke(); // shin, foot
      c.beginPath(); c.arc(...knee, 6, 0, Math.PI * 2); c.fill();
    }
    c.beginPath();
    HULL.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
    c.closePath();
    c.fill();
    c.fillRect(8, -80, 50, 10); // cannon shroud
    c.fillRect(56, -77, 22, 4); // barrel
    c.fillRect(-26, -114, 30, 13); // rocket pod
    c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(-22, -101); c.lineTo(-27, -132); c.stroke(); // antenna
    c.strokeStyle = 'rgba(255,140,70,0.28)'; // firelight on the back edges
    c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(-31, -92); c.lineTo(-10, -102); c.lineTo(22, -97); c.moveTo(-26, -114); c.lineTo(4, -114); c.stroke();
    c.restore();
  }

  function buildLayers(W, H) {
    for (const cv of [layers.back, layers.front]) { cv.width = W; cv.height = H; }
    const b = layers.back.getContext('2d');
    capital ??= capitalPicture(CAPITAL.pixels);
    const w = CAPITAL.width * W, h = (w * capital.height) / capital.width;
    b.drawImage(capital, CAPITAL.x * W - w / 2, CAPITAL.y * H - h, w, h);
    ridge(b, W, H, RIDGES.far);
    const f = layers.front.getContext('2d');
    ridge(f, W, H, RIDGES.mid);
    for (const m of MECHS) {
      const x = m.x * W, s = (m.scale * H) / 900;
      mech(f, x, ridgeY(W, H, m.ground > 0.85 ? RIDGES.near : RIDGES.mid, x) + 4 * s, s, m.face);
    }
    ridge(f, W, H, RIDGES.near);
    layers.key = `${W}x${H}`;
  }

  function sky(W, H, mood) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#04060a');
    g.addColorStop(0.5, mood ? '#17161c' : '#0d121a');
    g.addColorStop(0.72, mood ? '#3a2620' : '#22201c');
    g.addColorStop(1, '#0a0a0c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (const s of stars) {
      ctx.fillStyle = `rgba(220,230,255,${0.2 + 0.25 * Math.sin(t * 0.8 + s.a * 10)})`;
      ctx.fillRect(s.x * W, s.y * H, s.s, s.s);
    }
    const mx = W * 0.8, my = H * 0.2, mr = H * 0.045;
    glow(ctx, mx, my, mr * 6, '170,190,215', 0.12);
    ctx.fillStyle = '#c9ced6';
    ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(40,46,58,0.08)';
    ctx.beginPath();
    ctx.arc(mx - mr * 0.3, my + mr * 0.2, mr * 0.35, 0, Math.PI * 2);
    ctx.arc(mx + mr * 0.35, my - mr * 0.3, mr * 0.2, 0, Math.PI * 2);
    ctx.fill();
    glow(ctx, mx + mr * 0.9, my + mr * 0.5, mr * 1.6, '6,9,14', 0.35); // shaded limb
  }

  function station(W, H) {
    const ox = ((t * 0.006) % 1.2 - 0.1) * W;
    glow(ctx, ox, H * 0.12, 10, '255,224,140', 0.5);
    ctx.fillStyle = 'rgba(255,230,160,0.95)';
    ctx.fillRect(ox - 1, H * 0.12 - 1, 2.5, 2.5);
  }

  /** A far strike: a falling streak, then a flash on the valley floor. */
  function farStrike(W, H, dt) {
    strike.t -= dt;
    if (strike.t < -STRIKE_LEN) { strike.t = STRIKE_EVERY * (0.6 + rnd() * 0.8); strike.x = 0.25 + rnd() * 0.6; }
    if (strike.t >= 0) return;
    const k = -strike.t / STRIKE_LEN, sx = strike.x * W;
    if (k < 0.35) {
      const y = H * (0.1 + k * 1.75);
      ctx.strokeStyle = 'rgba(255,236,180,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx, y - H * 0.09); ctx.lineTo(sx, y); ctx.stroke();
    } else {
      glow(ctx, sx, H * 0.72, W * 0.14 * (1.3 - k), '255,170,80', 0.6 * (1 - k));
      glow(ctx, sx, H * 0.72, W * 0.03, '255,240,200', 0.8 * (1 - k) ** 2);
    }
  }

  function fires(W, H, mood) {
    for (const [fx, fy, size] of FIRES) {
      const x = fx * W, y = fy * H, fl = 0.85 + 0.15 * Math.sin(t * 7 + fx * 30) * Math.sin(t * 3.1 + fx * 9);
      glow(ctx, x, y, W * 0.09 * size, '255,110,40', (0.22 + mood * 0.08) * fl);
      glow(ctx, x, y, W * 0.012 * size, '255,200,120', 0.7 * fl);
      for (let i = 0; i < 4; i++) { // smoke column
        const u = ((t * 0.04 + i / 4 + fx) % 1), r = W * (0.02 + u * 0.05) * size;
        glow(ctx, x + Math.sin(t * 0.3 + i) * W * 0.01 + u * W * 0.04, y - u * H * 0.42, r, '22,20,22', 0.5 * (1 - u));
      }
    }
    glow(ctx, W * 0.55, H * 0.78, W * 0.5, '255,120,50', 0.1 + 0.03 * Math.sin(t * 1.3) + mood * 0.05);
  }

  function swarmEyes(W, H, dt) {
    ctx.fillStyle = 'rgba(255,120,50,0.9)';
    for (const e of swarm) {
      e.x -= e.v * dt;
      if (e.x < -0.02) e.x = 1.02;
      if (Math.sin(t * 2 + e.p) < -0.6) continue; // blink
      ctx.fillRect(e.x * W, e.y * H + Math.sin(t * 6 + e.p) * 1.2, 2, 1.5);
    }
  }

  function searchlights(W, H) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const m of MECHS) {
      const s = (m.scale * H) / 900, x = m.x * W + 32 * s * m.face;
      const y = ridgeY(W, H, m.ground > 0.85 ? RIDGES.near : RIDGES.mid, m.x * W) - 84 * s;
      const a = (m.face > 0 ? 0 : Math.PI) + Math.sin(t * 0.25 + m.light) * 0.35 * m.face + 0.12 * m.face;
      const L = W * 0.32 * Math.min(1.2, s), spread = 0.06;
      const g = ctx.createRadialGradient(x, y, 0, x, y, L);
      g.addColorStop(0, 'rgba(170,215,255,0.13)');
      g.addColorStop(1, 'rgba(170,215,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a - spread) * L, y + Math.sin(a - spread) * L);
      ctx.lineTo(x + Math.cos(a + spread) * L, y + Math.sin(a + spread) * L);
      ctx.fill();
      glow(ctx, x, y, 7 * s + 3, '140,220,255', 0.9); // visor
    }
    ctx.restore();
  }

  function ashFall(W, H, dt) {
    for (const a of ash) {
      a.y += a.v * dt;
      a.x += Math.sin(t * 0.5 + a.d) * 0.0004;
      if (a.y > 1) { a.y = 0; a.x = rnd(); }
      ctx.fillStyle = `rgba(200,190,180,${0.22 + 0.2 * Math.sin(t + a.d)})`;
      ctx.fillRect(a.x * W, a.y * H, a.s, a.s);
    }
  }

  return function draw(dt, mood = 0) {
    fit();
    t += dt;
    const W = canvas.width, H = canvas.height;
    if (layers.key !== `${W}x${H}`) buildLayers(W, H);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    sky(W, H, mood);
    station(W, H);
    farStrike(W, H, dt);
    ctx.drawImage(layers.back, 0, 0);
    fires(W, H, mood);
    swarmEyes(W, H, dt);
    ctx.drawImage(layers.front, 0, 0);
    searchlights(W, H);
    ashFall(W, H, dt);
  };
}
