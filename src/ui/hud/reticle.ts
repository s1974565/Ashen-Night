// Crosshair: a thin cockpit reticle with feedback for hits (by how much got through the armour), weak points and kills, a multi-kill
// count. Styles live in page.html (.hud-xhair). The DOM is written only while something changes.
import { HUD, PLAYER, RETICLE } from '../../config/index.ts';
import { lerp } from '../../core/math.ts';
import { inFlight } from '../../sim/player.ts';
import { T } from '../../text/index.ts';
import { h, createDiff } from '../dom.ts';
import { createMechCall } from './calltray.ts';
import type { World } from '../../sim/types.ts';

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
  const feedback = { hitUntil: 0, how: '', critUntil: 0, killUntil: 0, killAt: -1e9, lastKill: -1e9, count: 0, countedAt: -1e9, bloomOn: false };

  /** A player's shot landed: on a weak point (`ev.crit`), in full, in part (`ev.part`) or off the armour (`ev.bounce`). */
  function hit(ev: { bounce?: boolean; part?: unknown; crit?: boolean }, now: number) {
    feedback.hitUntil = now + HUD.hitMarker;
    feedback.how = ev.bounce ? 'bounce' : ev.part ? 'part' : '';
    if (ev.crit) feedback.critUntil = now + RETICLE.crit;
  }

  /** The player killed something: marker, opening ring and the multi-kill count. Kills come by the dozen: a ring runs to its end first. */
  function kill(ev: { crit?: boolean }, now: number) {
    feedback.killUntil = now + HUD.killMarker;
    if (ev.crit) feedback.critUntil = feedback.killUntil;
    if (now - feedback.killAt >= RETICLE.flourish) {
      feedback.killAt = now;
      bloom.classList.toggle('crit', !!ev.crit);
    }
    feedback.count = now - feedback.lastKill < RETICLE.streak.window ? feedback.count + 1 : 1;
    feedback.lastKill = now;
  }

  function update(world: World, now: number) {
    const player = world.player;
    set('thrusts', inFlight(player) ? player.thrusts : -1, (leaps) => {
      thrusts.textContent = leaps < 0 ? '' : T.hud.reticle.thrusts(leaps, PLAYER.pilot.jump.leaps);
      thrusts.classList.toggle('on', leaps >= 0);
    });
    mechCall.update(world);
    set('pilot', player.mode === 'pilot', (value) => el.classList.toggle('pilot', value));
    set('hit', now < feedback.hitUntil, (value) => hitm.classList.toggle('on', value));
    set('how', now < feedback.killUntil ? '' : feedback.how, (value) => {
      hitm.classList.toggle('bounce', value === 'bounce');
      hitm.classList.toggle('part', value === 'part');
    });
    set('crit', now < feedback.critUntil, (value) => el.classList.toggle('crit', value));
    set('kill', now < feedback.killUntil, (value) => hitm.classList.toggle('kill', value));
    updateBloom(now);
    const { min, life, step } = RETICLE.streak;
    const showStreak = feedback.count >= min && now - feedback.lastKill < life;
    if (!showStreak || now - feedback.countedAt >= step) set('streak', showStreak ? feedback.count : 0, (value) => {
      feedback.countedAt = now;
      streak.textContent = value ? `×${value}` : '';
      if (value) streak.animate?.([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], 160);
    });
    set('streakFade', showStreak && now - feedback.lastKill > life - 0.4, (value) => streak.classList.toggle('fade', value));
  }

  /** The kill ring opens and fades over RETICLE.flourish seconds (one style write per frame while it runs). */
  function updateBloom(now: number) {
    const progress = (now - feedback.killAt) / RETICLE.flourish;
    if (progress >= 1) {
      if (feedback.bloomOn) { feedback.bloomOn = false; bloom.style.opacity = '0'; }
      return;
    }
    feedback.bloomOn = true;
    const [initial, final] = RETICLE.flourishScale;
    bloom.style.opacity = ((1 - progress) * 0.9).toFixed(2);
    bloom.style.transform = `scale(${lerp(initial, final, Math.sqrt(progress)).toFixed(3)})`;
  }

  return { el, armLbl, armOurs, hit, kill, update };
}
