// Top-left panel: the main goal with what stands or falls, the side goals, a quiet line of kills and score, the extraction prompt and
// short notices. The bars of the top centre are here too: the boss's and that of the shield over the last base.
import { ENEMIES, HUD } from '../../config/index.js';
import { OBJECTIVE_UI, WORLD_HUD } from '../../config/ui.js';
import { domeLeft } from '../../sim/domehull.js';
import { endlessScore, foeOf, foes } from '../../sim/director.js';
import { T } from '../../text/index.js';
import { h, createDiff } from '../dom.js';
import { bestFor } from '../skirmish.js';
import { createFeed } from './feed.js';
import { createGateList } from './gates.js';
import { createMainGoal, createSideGoals } from './goalpanel.js';
import { mainGoal, sideGoals } from './goals.js';

/** prompt: the extraction prompt. onRecord() runs once, when the record of free play falls. */
export function createMissionPanel(world, prompt, onRecord) {
  const set = createDiff(), best = world.endless ? bestFor(world.map.biome)?.score : undefined;
  const gates = createGateList(world), main = createMainGoal(gates.el), sides = createSideGoals();
  const tally = h('div', { class: 'tally' }), notices = h('div', { class: 'notices' }), feed = createFeed(notices, HUD.noticeMax, HUD.noticeLife);
  const el = h('div', { class: 'hud-obj' }, main.el, sides.el, tally, prompt, notices);
  let shownAt = Infinity; // when the player first sat in the mech: the panel stands large for a moment

  function tallyLine() {
    const dead = world.people?.lost, kills = [T.hud.panel.kills(world.stats.kills), dead && T.hud.panel.lost(dead)].filter(Boolean).join(' · ');
    if (!world.endless) return kills;
    const score = endlessScore(world), record = score > best;
    set('record', record, (v) => { if (v) onRecord(); });
    return [kills, T.hud.panel.score(score.toLocaleString()), record ? T.hud.panel.newRecord : best && T.hud.panel.best(best.toLocaleString())].filter(Boolean).join(' · ');
  }
  return {
    el,
    notice(line, kind) { feed.push(h('div', { class: `nt ${kind}` }, line), world.time); },
    update() {
      const now = world.time;
      if (world.player.mode !== 'dropping') shownAt = Math.min(shownAt, now);
      set('intro', now < shownAt + OBJECTIVE_UI.intro, (v) => el.classList.toggle('intro', v));
      main.update(mainGoal(world));
      gates.update();
      sides.update(sideGoals(world), now);
      set('tally', tallyLine(), (v) => { tally.textContent = v; });
      feed.update(now);
    },
  };
}

/** How many bosses of each kind are left, but for a kind that `foe` alone is left of. */
function othersLeft(w, foe) {
  const n = {};
  for (const { type } of foes(w)) n[type] = (n[type] ?? 0) + 1;
  return Object.keys(n).filter((type) => type !== foe.type || n[type] > 1).map((type) => T.hud.events.bossesLeft(ENEMIES[type].name, n[type])).join(' · ');
}

/** A bar of the top centre, hidden until it has something to show: show(null), or {name, left (words beside it), share (0..1)}. */
function createTopBar(kind = '') {
  const set = createDiff();
  const name = h('div', { class: 'nm' }), left = h('span', { class: 'left' }), percent = h('span', { class: 'pct' }), bar = h('i', { class: 'hp' }), trail = h('i', { class: 'trail' });
  const el = h('div', { class: `hud-boss ${kind} hidden` }, h('div', { class: 'head' }, name, left, percent), h('div', { class: 'bar' }, trail, bar));
  return {
    el,
    show(what) {
      set('on', !!what, (v) => el.classList.toggle('hidden', !v));
      if (!what) return;
      set('name', what.name, (v) => { name.textContent = v; });
      set('left', what.left, (v) => { left.textContent = v; });
      set('hp', Math.round(what.share * 1000) / 10, (v) => {
        bar.style.width = trail.style.width = v + '%'; // the trail follows after a CSS delay
        percent.textContent = `${v.toFixed(1)}%`; // a gun takes tenths, and one wants to see that it does
      });
    },
  };
}

/** The health of the boss the player fights, and how many others are left. */
export function createBossBar() {
  const { el, show } = createTopBar();
  let boss = null;
  return {
    el,
    update(w) {
      boss = foeOf(w, boss);
      show(boss && { name: ENEMIES[boss.type].name, left: othersLeft(w, boss), share: boss.hp / boss.maxHp });
    },
  };
}

/** What is left of the shield that furnaces feed, over the last base, while the player or their strikes are at it or it has just lost a furnace. */
export function createShieldBar() {
  const { el, show } = createTopBar('shield');
  return {
    el,
    update(w) {
      const base = w.shielded.find((b) => b.def.takes && w.time - b.shield.foughtAt < WORLD_HUD.shieldBar);
      show(base && { name: T.hud.events.baseShield, left: base.lit ? T.hud.events.furnacesLeft(base.lit) : '', share: domeLeft(base.shield) });
    },
  };
}
