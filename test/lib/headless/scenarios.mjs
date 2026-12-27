// What dev-headless.mjs plays: each scenario is one visit to the page, on its own. `page`: what openPage() gets; run(player, note) plays
// it with the hands of player.mjs and throws where the game does not go on; note(text) goes into the report.
import fs from 'node:fs';
import { BASES, FREE_PARTS, HORDE, MISSIONS, STRIKES } from '../../../src/config/index.js';
import { partsSpent } from '../../../src/core/campaign.js';
import { T, setLanguage } from '../../../src/text/index.js';
import { codeInputs } from './player.mjs';

setLanguage(process.env.GAME_LANGUAGE ?? 'ko');

export const SETTINGS = 'ashen-night-settings-v2';
const SAVE = 'ashen-night-save-v2', FINISHED = `${SAVE}:finished`, REPLAYS = `${SAVE}:replay`;
const ALL_MODES = { storage: { [FINISHED]: true } }; // the modes beside the story are open
const fixture = (name) => JSON.parse(fs.readFileSync(new URL(`../../fixtures/${name}.json`, import.meta.url), 'utf8'));
const COARSE = 1 / 12; // s a frame stands for where the time only has to pass
const SHOT = { first: 20, every: 3, radius: 60, damage: 1e6 }; // the blasts that clear the field: s until the first, between two, how hard
const LAPSE = 420; // s of battle after which a night that does not end counts as stuck
const BEFORE_DAWN = HORDE.lead + 2; // s left on a night's clock after the jump: the whole last horde comes
const BARRAGE = 'DURD';
const LAST_NIGHT = 7;
const UPGRADES = { armor: 2, cannon: 1, uplink: 1 };
const CROWD = { settle: 4, seconds: 8, topUp: 60, count: +(process.env.CROWD || 600) };

const check = (ok, what) => { if (!ok) throw new Error(`expected ${what}`); };
const heading = (g, words) => g.all('h2').some((el) => el.textContent.includes(words));
const showing = (g, words) => g.until(`the heading "${words}"`, () => heading(g, words));
/** While figures build up a press only finishes that. */
const figuresStand = (g) => g.until('the figures of the results', () => !g.all('.results.building').length);
function inMission(g) {
  const { missionId, time, enemies, stats } = g.world();
  return `${missionId}: ${time.toFixed(0)} s, ${enemies.length} enemies, ${stats.kills} kills`;
}

/** Everything the seat offers, within half a minute; the strike is thrown with the fire button. */
const HANDS = [
  { at: 0.2, press: 'KeyW', for: 3 }, { at: 0.5, look: [500, 0], for: 1 }, { at: 1.5, look: [-300, -60], for: 1 }, { at: 1, press: 'left', for: 2 },
  { at: 3, press: 'right' }, { at: 3.4, press: 'KeyD', for: 2 }, { at: 4, press: 'ShiftLeft' }, { at: 4.6, press: 'KeyS', for: 1 },
  { at: 5, press: 'Space' }, { at: 5.6, press: 'KeyA', for: 1.5 }, { at: 6, press: 'Space', for: 0.6 },
  ...codeInputs(7, BARRAGE), { at: 8, press: 'left' }, { at: 9, press: 'Tab', for: 1 },
  ...codeInputs(10.5, 'UU'), { at: 11, press: 'KeyX' }, { at: 11.5, press: 'KeyM', for: 0.5 }, { at: 12, press: 'left', for: 4 }, { at: 12, look: [120, 0], for: 6 },
];

/** Lets the battle run in coarse steps with the player unhurt and the field cleared now and then, until ready(world) or the night is over. */
async function lapse(g, ready = () => false) {
  let blast = SHOT.first;
  const played = await g.play(LAPSE, { dt: COARSE, each: (world) => {
    if (ready(world)) return true;
    world.player.hp = world.player.maxHp;
    if ((blast -= COARSE) > 0) return false;
    blast = SHOT.every;
    for (const e of [...world.enemies]) g.app().explode(e.x, e.y, SHOT.radius, SHOT.damage);
    return false;
  } });
  check(played < LAPSE, `an end of the night within ${LAPSE} s`);
}

/** From a running night to its results, with the figures standing; a night that ends by the clock is moved close to its dawn first. */
async function toDawn(g, note) {
  const world = g.world(), { duration } = world.mission;
  if (duration) world.time = Math.max(world.time, duration - BEFORE_DAWN);
  let most = 0;
  await lapse(g, (w) => { most = Math.max(most, w.enemies.length); return w.dawn; });
  note(`dawn of ${inMission(g)}, at most ${most} at once`);
  await lapse(g);
  await showing(g, T.screens.results.title);
  await figuresStand(g);
}

/** Blow up the furnaces of a gate of the swarm's or of a base, one after the other, with the player unhurt. */
async function putOut(g, { furnaces }) {
  const each = ({ player }) => { player.hp = player.maxHp; };
  await lapse(g, () => !furnaces[0].screened); // covered until the lull after the wall before is over
  for (const { x, y } of furnaces) {
    g.app().explode(x, y, SHOT.radius, SHOT.damage);
    await g.play(1, { each });
  }
}

/** Pause with the key, look into both sub-screens, go on. */
async function pauseAndBack(g) {
  g.key('KeyP');
  await showing(g, T.screens.pause.title);
  await g.press(T.screens.controls);
  await g.press(T.screens.close);
  await g.press(T.screens.settings);
  await g.press(T.screens.done);
  await g.press(T.screens.perf.copy);
  await g.until('the copied record', () => g.page.copied);
  const { time } = g.world();
  await g.play(0.5);
  check(g.world().time === time, 'a paused world to stand still');
  await g.press(T.screens.pause.resume);
  await g.until('the seat after the pause', () => g.app().input.state.locked);
}

function buyEverything(g) {
  let n = 0;
  const priced = () => g.all('.card .btn').find((b) => !b.disabled && b.textContent.includes(T.screens.prep.price('')));
  for (let buy; n < 60 && (buy = priced()); n++) g.click(buy);
  return n;
}

/** Every control of the settings screen, there and back. */
async function turnEverything(g) {
  await g.press(T.screens.settings);
  await showing(g, T.screens.settings);
  for (const input of g.all('.set-row input')) {
    if (input.getAttribute('type') === 'checkbox') {
      for (const checked of [!input.checked, input.checked]) { input.checked = checked; g.page.dispatch(input, 'change'); }
    } else {
      const { value } = input;
      for (const v of [input.getAttribute('min'), input.getAttribute('max'), value]) { input.value = v; g.page.dispatch(input, 'input'); }
    }
  }
}

async function continueSave(g, note, upgrades) {
  await g.press(T.screens.title.resume);
  await g.readTo(T.screens.drop);
  const same = Object.entries(upgrades).every(([id, level]) => g.app().campaign.upgrades[id] === level);
  check(same, `the upgrades ${JSON.stringify(upgrades)}, not ${JSON.stringify(g.app().campaign.upgrades)}`);
  await g.press(T.screens.drop);
  await g.drop();
  check(g.world().cannonMult > 1, 'the better cannon in the battle');
  await g.play(3, { inputs: HANDS });
  note(inMission(g));
  await toDawn(g, note);
  const { upgrades: kept } = JSON.parse(localStorage.getItem(SAVE));
  check(Object.entries(upgrades).every(([id, level]) => kept[id] === level), 'the upgrades in the save after the night');
  await g.press(T.screens.next);
}

/** Night `n` from its own address to the next one's preparation, or to the ending. */
const night = (n) => ({
  page: { query: `night=${n}` },
  async run(g, note) {
    await g.until('the shop', () => g.button(T.screens.drop));
    note(`bought ${buyEverything(g)}`);
    await g.press(T.screens.drop);
    await g.drop();
    await g.play(4, { inputs: HANDS });
    await toDawn(g, note);
    await g.press(T.screens.next);
    if (n < LAST_NIGHT) return g.readTo(T.screens.drop, n % 3);
    await g.readTo(T.screens.toTitle);
    await g.press(T.screens.toTitle);
    await g.until('the title', () => g.button(T.screens.title.start));
    check(g.button(MISSIONS.breach.title), 'the other modes to be open after the ending');
    return check(!g.button(T.screens.title.resume), 'no save to go on with after the ending');
  },
});

const oldSave = (save) => ({ page: { storage: { [SAVE]: save } }, run: (g, note) => continueSave(g, note, save.upgrades) });

export const SCENARIOS = {
  menus: {
    async run(g, note) {
      await g.until('the story on the title', () => g.button(T.screens.title.start));
      check(g.all('.modes .btn').length === 4 && g.all('.modes .btn').every((b) => b.disabled), 'the other modes to be locked');
      await g.press(T.screens.controls);
      await g.press(T.screens.close);
      await turnEverything(g);
      const all = g.all('.set-row').find((row) => row.textContent.includes(T.screens.options.allModes)).querySelectorAll('input')[0];
      all.checked = true;
      g.page.dispatch(all, 'change');
      await g.press(T.screens.done);
      await g.press(T.screens.freePlay);
      for (const pick of await g.until('the options', () => (g.all('.seg .btn').length ? g.all('.seg .btn') : null))) g.click(pick);
      await g.press(T.screens.free.reroll);
      await g.press(T.screens.pickLoadout);
      const chosen = g.all('.card.sel').length;
      g.all('.card.sel')[0].focus();
      g.key('Space');
      check(g.all('.card.sel').length === chosen - 1, 'a strike put down by keyboard');
      g.key('Space');
      await g.press(T.screens.back);
      await g.press(T.screens.back);
      for (const battle of [MISSIONS.defence.title, MISSIONS.breach.title]) {
        await g.press(battle);
        await g.press(T.screens.pickLoadout);
        await g.press(T.screens.back);
        await g.press(T.screens.back);
      }
      await g.press(T.screens.replay);
      await g.press(MISSIONS[6].title);
      await g.until('the shop', () => g.button(T.screens.drop));
      check(g.button(T.screens.back), 'a way back from a night played again');
      await g.press(T.screens.back);
      await g.press(T.screens.back);
      await g.press(T.screens.title.start);
      await g.press(T.screens.back);
      await g.press(T.screens.title.start);
      await g.press(T.screens.difficulties.story);
      note(`${await g.readTo(T.screens.drop, 1)} presses to the first night`);
      await g.press(T.screens.controls);
      await g.press(T.screens.close);
      await g.until('the shop', () => g.button(T.screens.drop));
    },
  },

  /** A night won twice from the title, begun with more parts than there are to have, beside a save that must stay as it is. */
  replay: {
    page: { storage: { [FINISHED]: true, [SAVE]: fixture('save-v9'), [REPLAYS]: { 3: { campaign: { ...fixture('save-v9'), salvage: 9000 }, mods: {} } } } },
    async run(g, note) {
      await g.until('the title', () => g.button(T.screens.replay));
      const saved = () => localStorage.getItem(SAVE), before = saved();
      await g.press(T.screens.replay);
      const begin = async () => {
        await g.press(MISSIONS[3].title);
        await g.until('the shop', () => g.button(T.screens.drop));
      };
      const win = async () => {
        await g.press(T.screens.drop);
        await g.drop();
        await toDawn(g, note);
        check(!g.all('.results .gain').length, 'no parts promised that are not kept');
        await g.press(T.screens.next);
        await g.until('the nights', () => g.button(MISSIONS[7].title));
      };
      const total = () => g.app().campaign.salvage + partsSpent(g.app().campaign);
      await begin();
      check(total() === FREE_PARTS, `${FREE_PARTS} parts in all, not ${total()}`);
      await g.press(T.screens.prep.reset);
      const { salvage } = g.app().campaign, bought = buyEverything(g), left = g.app().campaign.salvage;
      check(bought > 0 && left < salvage, 'something bought');
      await g.press(T.screens.prep.reset);
      check(g.app().campaign.salvage === salvage, `the ${salvage} parts back, not ${g.app().campaign.salvage}`);
      check(g.all('.stock b')[0].textContent === String(salvage), 'the parts in the bar at the top');
      note(`bought ${bought}, gave it back, bought ${buyEverything(g)}`);
      const kept = g.app().campaign.salvage;
      for (let wins = 1; wins <= 2; wins++) {
        await win();
        await begin();
        check(g.app().campaign.salvage === kept && total() === FREE_PARTS, `${kept} parts left after win ${wins}, not ${g.app().campaign.salvage}`);
      }
      check(saved() === before, 'the save of the story to stay as it was');
    },
  },

  night1: {
    async run(g, note) {
      await g.press(T.screens.title.start);
      await g.press(T.screens.difficulties.normal);
      await g.readTo(T.screens.drop);
      await g.press(T.screens.drop);
      await g.drop();
      const { x, y } = g.world().player;
      await g.play(20, { inputs: HANDS });
      const { player, stats } = g.world();
      check(Math.hypot(player.x - x, player.y - y) > 50, 'the player to have walked');
      check(stats.strikesCalled > 0, 'a strike called by its code');
      note(inMission(g));
      await pauseAndBack(g);
      await g.play(4, { inputs: HANDS });
      await toDawn(g, note);
      await g.press(T.screens.next);
      await g.readTo(T.screens.drop);
      check(g.app().campaign.salvage > 0, 'the parts of the night');
      note(`${g.app().campaign.salvage} parts, bought ${buyEverything(g)}`);
      await g.press(T.screens.drop);
      await g.drop();
      await g.play(4, { inputs: HANDS });
      note(inMission(g));
    },
  },

  night2: night(2), night3: night(3), night4: night(4), night5: night(5), night6: night(6), night7: night(7),

  /** Falling, trying again an easier way, and leaving in the middle. */
  lost: {
    page: { storage: { [SAVE]: fixture('saves-v6')[2] } },
    async run(g, note) {
      await g.press(T.screens.title.resume);
      await g.press(T.screens.drop);
      await g.drop();
      await g.play(120, { dt: COARSE, each: (world) => {
        world.reinforce = 0;
        g.app().explode(world.player.x, world.player.y, SHOT.radius, SHOT.damage);
      } });
      await g.press(T.screens.fail.ease);
      await g.press(T.screens.drop);
      await g.drop();
      check(g.app().campaign.difficulty === 'story', 'the easier difficulty');
      await g.play(2, { inputs: HANDS });
      note(inMission(g));
      g.key('KeyP');
      await g.press(T.screens.pause.restart);
      await g.press(T.screens.drop);
      await g.drop();
      g.key('KeyP');
      await g.press(T.screens.toTitle);
      await g.press(T.screens.title.resume);
      await g.until('the shop', () => g.button(T.screens.drop));
      note(`gone on with as ${g.app().campaign.difficulty}`);
    },
  },

  skirmish: {
    page: { query: 'skirmish=metro:storm&seed=7' },
    async run(g, note) {
      await g.drop();
      await g.play(12, { inputs: HANDS });
      let wave = 0, picks = 0, asked = 0;
      await lapse(g, (world) => {
        wave = world.endless.wave;
        if (world.picks && world.time - asked > 1) { asked = world.time; picks++; g.key(`Digit${1 + (picks % 3)}`); }
        if (world.canExtract) g.key('KeyV');
        const { extract, player } = world;
        if (extract) Object.assign(player, { x: extract.x, y: extract.y });
        return false;
      });
      note(`wave ${wave}, ${picks} perks picked`);
      await showing(g, T.screens.results.title);
      await figuresStand(g);
      check(picks > 0, 'a perk to pick');
      await g.press(T.screens.results.samePlace);
      await g.drop();
      await g.play(4, { inputs: HANDS });
      note(inMission(g));
    },
  },

  /** Free play from its own screen, left and taken up again: the map of the preview is the one that is played. */
  freeplay: {
    page: ALL_MODES,
    async run(g, note) {
      for (let i = 0; i < 2; i++) {
        await g.press(T.screens.freePlay);
        await g.press(T.screens.pickLoadout);
        if (!i) check(buyEverything(g) > 10, 'parts for many upgrades');
        await g.press(T.screens.drop);
        await g.drop();
        const { cannonMult, arsenal, abilities } = g.world();
        check(cannonMult > 1 && arsenal.barrage.count > STRIKES.barrage.count && abilities.has('dash'), 'what was bought in the battle, and remembered');
        await g.play(4, { inputs: HANDS });
        note(inMission(g));
        g.key('KeyP');
        await g.press(T.screens.toTitle);
      }
      await g.until('the title', () => g.button(T.screens.title.start));
    },
  },

  defence: {
    page: ALL_MODES,
    async run(g, note) {
      await g.press(MISSIONS.defence.title);
      await g.press(T.screens.pickLoadout);
      await g.press(T.screens.drop);
      await g.drop();
      await g.until('three gates on the HUD', () => g.all('.gate').length === 3);
      await g.play(12, { inputs: HANDS });
      note(inMission(g));
      for (let line = 1; line < 3; line++) {
        const { defence, events } = g.world(), site = defence.stands[defence.index].sites[0];
        site.hp = 0;
        events.emit('structureDown', { x: site.x, y: site.y, kind: site.kind, name: site.name });
        await g.play(2);
        check(defence.phase === 'fallback', 'a fall back to the next line');
        defence.t = 100;
        await lapse(g, (world) => world.defence.phase === 'hold');
        await g.play(2);
        check(defence.index === line, `the line ${line + 1} to be held`);
      }
      await toDawn(g, note);
      check(g.text('.figure.main').includes('1 / 3'), 'one line held on the results');
      await g.press(T.screens.results.again);
      await g.drop();
      await g.play(3, { inputs: HANDS });
      note(inMission(g));
    },
  },

  /** The breakthrough: the first wall by its middle gate, the held map before and after, then on to the base. */
  breach: {
    page: ALL_MODES,
    async run(g, note) {
      await g.press(MISSIONS.breach.title);
      await g.until('the bases explained', () => g.text('.base-guide').includes(BASES.sizes.large.label));
      await g.press(T.screens.pickLoadout);
      await g.press(T.screens.drop);
      await g.drop();
      await g.until('three gates on the HUD', () => g.all('.gate.hostile').length === 3);
      await g.play(12, { inputs: HANDS });
      const { breach } = g.world(), { lines, base } = breach;
      await putOut(g, lines[0].gates[1]);
      check(breach.index === 1, 'the first wall to fall');
      await g.until('the lull on the HUD', () => g.text('.goal').includes(T.hud.goals.regroup));
      await g.play(3, { inputs: [{ at: 0.5, press: 'Tab', for: 2 }] });
      check(g.all('.gate.hostile').length === 2, 'two gates of the second wall');
      for (const { gates } of lines.slice(1)) await putOut(g, gates[0]);
      await lapse(g, () => g.text('.goal').includes(T.hud.goals.baseShield) && !base.shield.locked);
      g.app().explode(base.x, base.y, SHOT.radius, base.shield.hp / BASES.shield.blast);
      await lapse(g, () => g.text('.goal').includes(T.hud.goals.baseFurnaces));
      await putOut(g, base);
      check(!base.core.screened, 'the core laid bare');
      note(`through three walls: ${inMission(g)}`);
      await g.play(2);
      await toDawn(g, note);
      check(g.text('.figure.main').includes('3 / 3'), 'three walls on the results');
      await g.press(T.screens.results.again);
      await g.drop();
      await g.play(3, { inputs: HANDS });
      note(inMission(g));
    },
  },

  'save-v6': oldSave({ ...fixture('saves-v6')[4], upgrades: UPGRADES }),
  'save-v9': oldSave(fixture('save-v9')),

  /** The other presets in the middle of a battle, and a graphics context that goes and comes back. */
  quality: {
    page: { query: 'night=1', storage: { [SETTINGS]: { quality: 'high' } } },
    async run(g, note) {
      await g.press(T.screens.drop);
      await g.drop();
      await g.play(3, { inputs: HANDS });
      for (const name of [T.screens.options.qualities.low, T.screens.options.qualities.medium]) {
        g.key('KeyP');
        await g.press(T.screens.settings);
        await g.press(name);
        await g.press(T.screens.done);
        await g.press(T.screens.pause.resume);
        await g.until('the seat', () => g.world() && g.app().input.state.locked);
        await g.play(2, { inputs: HANDS });
        note(`${name}: ${g.app().renderer.stats().calls} draws`);
      }
      const lose = g.page.ids.game.getContext('webgl2').getExtension('WEBGL_lose_context');
      lose.loseContext();
      await g.play(0.3);
      lose.restoreContext();
      await g.press(T.screens.pause.resume); // draws the scene anew and asks again, because the seat needs a click
      await showing(g, T.screens.pause.title);
      await g.press(T.screens.pause.resume);
      await g.until('the seat', () => g.world() && g.app().input.state.locked);
      await g.play(2, { inputs: HANDS });
      note(`after the lost context: ${inMission(g)}`);
    },
  },

  /** What a frame costs the processor with CROWD machines about; nothing is checked, so that only the game is measured. */
  crowd: {
    page: { query: 'night=1', checks: false },
    async run(g, note) {
      await g.press(T.screens.drop);
      await g.drop();
      const world = g.world(), { page } = g;
      const keep = () => {
        world.player.hp = world.player.maxHp;
        if (page.frames % CROWD.topUp || world.enemies.length >= CROWD.count) return;
        world.mission.events.push({ t: world.time, spawn: 'mite', count: CROWD.count - world.enemies.length, at: 'front' });
      };
      await g.play(CROWD.settle, { each: keep });
      Object.assign(page.counts, { calls: 0, instances: 0, triangles: 0 });
      const costs = [], alive = [];
      await g.play(CROWD.seconds, { inputs: [{ at: 0, press: 'left', for: CROWD.seconds }], each: () => { keep(); costs.push(page.cost); alive.push(world.enemies.length); } });
      const n = costs.length, mean = (list) => list.reduce((sum, v) => sum + v, 0) / n, ranked = [...costs].sort((a, b) => a - b);
      const { sections } = g.app().perf.snapshot(), { calls, instances, triangles } = page.counts;
      note(`${mean(alive).toFixed(0)} enemies: ${mean(costs).toFixed(2)} ms a frame (a tenth under ${ranked[Math.floor(n / 10)].toFixed(2)}, half under ${ranked[n >> 1].toFixed(2)}, 95% under ${ranked[Math.floor(n * 0.95)].toFixed(2)})`);
      note(Object.entries(sections).map(([name, { avg }]) => `${name} ${avg.toFixed(2)}`).join(', ') + ' ms');
      note(`${(calls / n).toFixed(0)} draws, ${(instances / n).toFixed(0)} instances, ${(triangles / n / 1e6).toFixed(2)}M triangles a frame`);
    },
  },
};
