// Top-left panel: the main goal with what stands or falls, the side goals, a quiet line of kills and score, the extraction prompt and
// short notices. The boss bar of the top centre is here too.
import { ENEMIES, HUD } from '../../config/index.js';
import { OBJECTIVE_UI } from '../../config/ui.js';
import { bosses, endlessScore, foeOf } from '../../sim/director.js';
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
    const kills = T.hud.panel.kills(world.stats.kills);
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
  for (const { type } of bosses(w)) n[type] = (n[type] ?? 0) + 1;
  return Object.keys(n).filter((type) => type !== foe.type || n[type] > 1).map((type) => T.hud.events.bossesLeft(ENEMIES[type].name, n[type])).join(' · ');
}

/** The health of the boss the player fights, and how many others are left. */
export function createBossBar() {
  const set = createDiff();
  const name = h('div', { class: 'nm' }), left = h('span', { class: 'left' }), percent = h('span', { class: 'pct' }), bar = h('i', { class: 'hp' }), trail = h('i', { class: 'trail' });
  const el = h('div', { class: 'hud-boss hidden' }, h('div', { class: 'head' }, name, left, percent), h('div', { class: 'bar' }, trail, bar));
  let boss = null;
  return {
    el,
    update(w) {
      boss = foeOf(w, boss);
      set('on', !!boss, (v) => el.classList.toggle('hidden', !v));
      if (!boss) return;
      set('name', ENEMIES[boss.type].name, (v) => { name.textContent = v; });
      set('left', othersLeft(w, boss), (v) => { left.textContent = v; });
      set('hp', Math.round((boss.hp / boss.maxHp) * 1000) / 10, (v) => {
        bar.style.width = trail.style.width = v + '%'; // the trail follows after a CSS delay
        percent.textContent = Math.ceil(v) + '%';
      });
    },
  };
}
