// What is still burning once a battle is over: where the largest blasts were, where large machines fell and buildings came down there are small fires, and smoke stands over
// the field for as long as the player stays.
import { ENEMIES, FX } from '../../config/index.js';
import { dist2 } from '../../core/math.js';
import { hash, pick, rand, rgb, emits } from './util.js';

const F = FX.aftermath;

export function createAftermath(fx) {
  const { flameField, smokePuff, streaks, ground, camPos } = fx;
  const C = { flame: rgb(FX.burn.color), glow: rgb(FX.burn.glowColor), smoke: rgb(F.smoke.color) };
  const sites = []; // {x, z, r, near2 (to the eye), up (0..1, how far it has come up)}
  let sorted = 0;

  /** Something burnt out here during the fight; places near each other are one. */
  function note(x, z, r) {
    const near = sites.find((s) => dist2(s.x, s.z, x, z) < F.apart ** 2);
    if (near) { near.r = Math.max(near.r, r); return; }
    const site = { x, z, r, near2: 0, up: 0 };
    if (sites.length < F.most) sites.push(site);
    else if (Math.random() < 0.35) sites[Math.floor(Math.random() * sites.length)] = site;
  }

  function burn(s, i, dt) {
    const g = ground(s.x, s.z), k = s.up, sway = 0.75 + 0.25 * Math.sin(fx.now * 0.7 + s.x), M = F.smoke, [wx, wz] = fx.wind();
    if (i < F.flames && s.near2 < F.near ** 2) flameField(s.x, s.z, g, s.r, k * sway, dt, FX.burn, C.flame, C.glow, s, F.share, i < 2);
    else streaks.glow(s.x, g + 8, s.z, F.glow * (0.8 + 0.4 * hash(Math.floor(fx.now * 9) + s.x)), C.glow, 0.8 * k);
    for (let n = emits(M.rate * k * fx.em * dt); n > 0; n--) {
      smokePuff(s.x + rand(-1, 1) * s.r * 0.5, g + 10, s.z + rand(-1, 1) * s.r * 0.5, wx * M.wind, pick(M.rise), wz * M.wind, C.smoke,
        M.size[0], M.size[1] * rand(0.7, 1.3), pick(M.life), M.rise[1], 0.25, 0, g, Math.random() < 0.3 ? 0.3 : 0, null, M.alpha);
    }
  }

  return {
    handlers: {
      explosion: ({ x, y, radius = 0, source }) => { if (radius >= F.blast && source !== 'ark' && !fx.world?.dawn) note(x, y, Math.min(F.r[1], radius * 0.2)); },
      kill: ({ x, y, enemy }) => { if (ENEMIES[enemy]?.radius >= F.machine) note(x, y, F.r[0]); },
      collapse: ({ x, y, by }) => { if (by !== 'carrier') note(x, y, F.r[1]); }, // what one threw over as it landed does not burn
      structureDown: ({ x, y }) => note(x, y, F.r[1]),
    },
    draw(w, dt) {
      if (!w.dawn || dt <= 0) return;
      if (fx.now > sorted || fx.now < sorted - 2) { // those near the eye come first
        sorted = fx.now + 0.5;
        for (const s of sites) s.near2 = dist2(s.x, s.z, camPos.x, camPos.z);
        sites.sort((a, b) => a.near2 - b.near2);
      }
      for (let i = 0; i < Math.min(sites.length, F.shown); i++) {
        const s = sites[i];
        s.up = Math.min(1, s.up + dt / F.rise);
        burn(s, i, dt);
      }
    },
  };
}
