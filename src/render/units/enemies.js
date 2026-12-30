// Poses of the swarm.
import { noteMaw } from './maw.js';
import { ENEMIES, VISUALS } from '../../config/index.js';
import { approach, lerp } from '../../core/math.js';
import { languageOf, risen, stampOf, stepStance } from '../../sim/enemies.js';
import { heightAt } from '../../sim/terrain.js';
import { ACT, hitFlash } from './pose.js';

const ANIM = VISUALS.enemyAnim, { bare: BARE } = VISUALS.material;

/**
 * Writes an enemy's pose: how it holds itself (sim/enemies/stance.js: its own stance, or for one of the many small ones that in its track t), and over that what only shows: hit flash, stun, glow, thinned armour, trembling, how far a sound has it.
 * site: {map, heightAt}.
 */
export function poseEnemy(o, e, t, site, dt, time) {
  const def = ENEMIES[e.type], vis = VISUALS.enemies[e.type], poise = vis.poise ?? 1, stunned = e.stun > 0, S = languageOf(e), s = e.stance ?? t.stance;
  if (!e.stance) stepStance(s, e, site.map, dt, time, t.batch.height);
  t.phase = s.phase;
  const out = e.abroad ? site.heightAt(e.x, e.y) - heightAt(site.map, e.x, e.y) : 0; // beyond the ground of the map it stands on the land as it is drawn there
  Object.assign(o, { x: s.x, y: s.y + out - s.under, z: s.z, yaw: s.yaw, pitch: s.pitch, roll: s.roll, sx: s.sx, sy: s.sy, sz: s.sx, amp: s.amp, phase: s.phase });
  o.atk = ACT[s.act] + s.atk - s.sag;
  o.open = s.open;
  o.flash = hitFlash(e, t, dt, def.radius);
  o.stun = stunned ? 1 : 0;
  o.bare = Math.min(1, e.bare / BARE.fade);
  o.glow = vis.glow * (s.glow ?? (S.glow ?? 1) * (stunned ? ANIM.stunGlow : 1));
  if (vis.blink) o.glow *= 1 - vis.blink.dim * (0.5 + 0.5 * Math.sin(time * vis.blink.rate + (e.id || 0)));
  o.glow *= lerp(ANIM.rise.dark, 1, risen(e));
  o.fold = S.fold || 0;
  if (e.slabs) t.char += (vis.scorched[e.slabs - 1] - t.char) * (vis.settle ? approach(vis.settle, dt) : 1); // its hull blackens and its fires sink with every slab it loses
  o.char = t.char;

  const rears = stampOf(e) && s.stateT < stampOf(e).windup, shake = rears ? 0 : (S.shake || 0) * ANIM.shake * s.sx * poise, id = e.id || 0;
  o.x += Math.sin(time * ANIM.shakeRate + id) * shake;
  o.z += Math.cos(time * ANIM.shakeRate * 1.3 + id) * shake;
  o.rapt = e.rapt || 0;
  if (vis.maw) noteMaw(e, o, vis.maw, s.act === 'attack' ? s.atk : 0);
}
