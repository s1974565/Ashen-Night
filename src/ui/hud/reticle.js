// Crosshair: a thin cockpit reticle with feedback for hits (by how much got through the armour), weak points and kills, a multi-kill
// count. Styles live in page.html (.hud-xhair). The DOM is written only while something changes.
import { HUD, PLAYER, RETICLE } from '../../config/index.js';
import { lerp } from '../../core/math.js';
import { inFlight } from '../../sim/player.js';
import { T } from '../../text/index.js';
import { h, createDiff } from '../dom.js';
import { createMechCall } from './calltray.js';

/** Creates the reticle; `el` goes into the HUD, `armLbl` is the strike landing caption under it, `armOurs` the line below on whom of the player's side it would hit. */
export function createReticle() {
  const set = createDiff();
  const hitm = h('i', { class: 'hitm' });
  const bloom = h('i', { class: 'bloom' });
  const streak = h('b', { class: 'streak' });
  const armLbl = h('div', { class: 'arm-lbl' }), armOurs = h('div', { class: 'arm-lbl ours' }), thrusts = h('div', { class: 'arm-lbl' }); // thrusts: the leaps a pilot in the air has left
  const mechCall = createMechCall();
  const el = h('div', { class: 'hud-xhair' }, h('i', { class: 'ring' }), h('i', { class: 'dot' }),
    h('i', { class: 't n' }), h('i', { class: 't e' }), h('i', { class: 't s' }), h('i', { class: 't w' }),
    hitm, bloom, streak, armLbl, armOurs, thrusts, mechCall.el);
  const s = { hitUntil: 0, how: '', critUntil: 0, killUntil: 0, killAt: -1e9, lastKill: -1e9, count: 0, countedAt: -1e9, bloomOn: false };

  /** A player's shot landed: on a weak point (`ev.crit`), in full, in part (`ev.part`) or off the armour (`ev.bounce`). */
  function hit(ev, now) {
    s.hitUntil = now + HUD.hitMarker;
    s.how = ev.bounce ? 'bounce' : ev.part ? 'part' : '';
    if (ev.crit) s.critUntil = now + RETICLE.crit;
  }

  /** The player killed something: marker, opening ring and the multi-kill count. Kills come by the dozen: a ring runs to its end first. */
  function kill(ev, now) {
    s.killUntil = now + HUD.killMarker;
    if (ev.crit) s.critUntil = s.killUntil;
    if (now - s.killAt >= RETICLE.flourish) {
      s.killAt = now;
      bloom.classList.toggle('crit', !!ev.crit);
    }
    s.count = now - s.lastKill < RETICLE.streak.window ? s.count + 1 : 1;
    s.lastKill = now;
  }

  function update(world, now) {
    const p = world.player;
    set('thrusts', inFlight(p) ? p.thrusts : -1, (n) => {
      thrusts.textContent = n < 0 ? '' : T.hud.reticle.thrusts(n, PLAYER.pilot.jump.leaps);
      thrusts.classList.toggle('on', n >= 0);
    });
    mechCall.update(world);
    set('pilot', p.mode === 'pilot', (v) => el.classList.toggle('pilot', v));
    set('hit', now < s.hitUntil, (v) => hitm.classList.toggle('on', v));
    set('how', now < s.killUntil ? '' : s.how, (v) => {
      hitm.classList.toggle('bounce', v === 'bounce');
      hitm.classList.toggle('part', v === 'part');
    });
    set('crit', now < s.critUntil, (v) => el.classList.toggle('crit', v));
    set('kill', now < s.killUntil, (v) => hitm.classList.toggle('kill', v));
    updateBloom(now);
    const { min, life, step } = RETICLE.streak;
    const showStreak = s.count >= min && now - s.lastKill < life;
    if (!showStreak || now - s.countedAt >= step) set('streak', showStreak ? s.count : 0, (v) => {
      s.countedAt = now;
      streak.textContent = v ? `×${v}` : '';
      if (v) streak.animate?.([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], 160);
    });
    set('streakFade', showStreak && now - s.lastKill > life - 0.4, (v) => streak.classList.toggle('fade', v));
  }

  /** The kill ring opens and fades over RETICLE.flourish seconds (one style write per frame while it runs). */
  function updateBloom(now) {
    const k = (now - s.killAt) / RETICLE.flourish;
    if (k >= 1) {
      if (s.bloomOn) { s.bloomOn = false; bloom.style.opacity = '0'; }
      return;
    }
    s.bloomOn = true;
    const [a, b] = RETICLE.flourishScale;
    bloom.style.opacity = ((1 - k) * 0.9).toFixed(2);
    bloom.style.transform = `scale(${lerp(a, b, Math.sqrt(k)).toFixed(3)})`;
  }

  return { el, armLbl, armOurs, hit, kill, update };
}

