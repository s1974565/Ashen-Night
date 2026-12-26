// What dev-headless.mjs plays: each scenario is one visit to the page, on its own. `page`: what openPage() gets; run(player, note) plays
// it with the hands of player.mjs and throws where the game does not go on; note(text) goes into the report.
import fs from 'node:fs';
import { HORDE } from '../../../src/config/index.js';
import { codeInputs } from './player.mjs';

const SAVE = 'ashen-night-save-v2', FINISHED = `${SAVE}:finished`, SETTINGS = 'ashen-night-settings-v2';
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

/** From a running night to its results under `title`; a night that ends by the clock is moved close to its dawn first. */
async function toDawn(g, note, title = '동이 텄다') {
  const world = g.world(), { duration } = world.mission;
  if (duration) world.time = Math.max(world.time, duration - BEFORE_DAWN);
  let most = 0;
  await lapse(g, (w) => { most = Math.max(most, w.enemies.length); return w.dawn; });
  note(`dawn of ${inMission(g)}, at most ${most} at once`);
  await lapse(g);
  await showing(g, title);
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
  await showing(g, '일시 정지');
  await g.press('조작법');
  await g.press('닫기');
  await g.press('설정');
  await g.press('확인');
  await g.press('성능 기록 복사');
  await g.until('the copied record', () => g.page.copied);
  const { time } = g.world();
  await g.play(0.5);
  check(g.world().time === time, 'a paused world to stand still');
  await g.press('계속하기');
  await g.until('the seat after the pause', () => g.app().input.state.locked);
}

function buyEverything(g) {
  let n = 0;
  for (let buy; n < 20 && (buy = g.button('부품 ')); n++) g.click(buy);
  return n;
}

/** Every control of the settings screen, there and back. */
async function turnEverything(g) {
  await g.press('설정');
  await showing(g, '설정');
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
  await g.press('이어하기');
  await g.readTo('출격');
  const same = Object.entries(upgrades).every(([id, level]) => g.app().campaign.upgrades[id] === level);
  check(same, `the upgrades ${JSON.stringify(upgrades)}, not ${JSON.stringify(g.app().campaign.upgrades)}`);
  await g.press('출격');
  await g.drop();
  check(g.world().cannonMult > 1, 'the better cannon in the battle');
  await g.play(3, { inputs: HANDS });
  note(inMission(g));
  await toDawn(g, note);
  const { upgrades: kept } = JSON.parse(localStorage.getItem(SAVE));
  check(Object.entries(upgrades).every(([id, level]) => kept[id] === level), 'the upgrades in the save after the night');
  await g.press('계속');
}

/** Night `n` from its own address to the next one's preparation, or to the ending. */
const night = (n) => ({
  page: { query: `night=${n}` },
  async run(g, note) {
    await g.until('the shop', () => g.button('출격'));
    note(`bought ${buyEverything(g)}`);
    await g.press('출격');
    await g.drop();
    await g.play(4, { inputs: HANDS });
    await toDawn(g, note);
    await g.press('계속');
    if (n < LAST_NIGHT) return g.readTo('출격', n % 3);
    await g.readTo('처음 화면으로');
    await g.press('처음 화면으로');
    await g.until('the title', () => g.button('이야기 시작'));
    check(g.button('뚫기'), 'the other modes to be open after the ending');
    return check(!g.button('이어하기'), 'no save to go on with after the ending');
  },
});

const oldSave = (save) => ({ page: { storage: { [SAVE]: save } }, run: (g, note) => continueSave(g, note, save.upgrades) });

export const SCENARIOS = {
  menus: {
    async run(g, note) {
      await g.until('the story on the title', () => g.button('이야기 시작'));
      check(g.all('.modes .btn').length === 3 && g.all('.modes .btn').every((b) => b.disabled), 'the other modes to be locked');
      await g.press('조작법');
      await g.press('닫기');
      await turnEverything(g);
      const all = g.all('.set-row').find((row) => row.textContent.includes('모든 모드 열기')).querySelectorAll('input')[0];
      all.checked = true;
      g.page.dispatch(all, 'change');
      await g.press('확인');
      await g.press('자유 전투');
      for (const pick of await g.until('the options', () => (g.all('.seg .btn').length ? g.all('.seg .btn') : null))) g.click(pick);
      await g.press('다시 굴리기');
      await g.press('폭격 고르기');
      const chosen = g.all('.card.sel').length;
      g.all('.card.sel')[0].focus();
      g.key('Space');
      check(g.all('.card.sel').length === chosen - 1, 'a strike put down by keyboard');
      g.key('Space');
      await g.press('뒤로');
      await g.press('뒤로');
      for (const battle of ['세 겹 방어선', '뚫기']) {
        await g.press(battle);
        await g.press('폭격 고르기');
        await g.press('뒤로');
        await g.press('뒤로');
      }
      await g.press('이야기 시작');
      await g.press('뒤로');
      await g.press('이야기 시작');
      await g.press('이야기');
      note(`${await g.readTo('출격', 1)} presses to the first night`);
      await g.press('조작법');
      await g.press('닫기');
      await g.until('the shop', () => g.button('출격'));
    },
  },

  night1: {
    async run(g, note) {
      await g.press('이야기 시작');
      await g.press('처음 하는 분께');
      await g.readTo('출격');
      await g.press('출격');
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
      await g.press('계속');
      await g.readTo('출격');
      note(`bought ${buyEverything(g)}`);
      await g.press('출격');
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
      await g.press('이어하기');
      await g.press('출격');
      await g.drop();
      await g.play(120, { dt: COARSE, each: (world) => {
        world.reinforce = 0;
        g.app().explode(world.player.x, world.player.y, SHOT.radius, SHOT.damage);
      } });
      await g.press('한 단계 쉽게 다시 시도');
      await g.press('출격');
      await g.drop();
      check(g.app().campaign.difficulty === 'story', 'the easier difficulty');
      await g.play(2, { inputs: HANDS });
      note(inMission(g));
      g.key('KeyP');
      await g.press('이 밤 다시 시작');
      await g.press('출격');
      await g.drop();
      g.key('KeyP');
      await g.press('처음 화면으로');
      await g.press('이어하기');
      await g.until('the shop', () => g.button('출격'));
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
      await g.until('the results', () => g.all('.survived').length);
      check(picks > 0, 'a perk to pick');
      await g.press('같은 곳에서 다시');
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
        await g.press('자유 전투');
        await g.press('폭격 고르기');
        await g.press('출격');
        await g.drop();
        await g.play(4, { inputs: HANDS });
        note(inMission(g));
        g.key('KeyP');
        await g.press('처음 화면으로');
      }
      await g.until('the title', () => g.button('이야기 시작'));
    },
  },

  defence: {
    page: ALL_MODES,
    async run(g, note) {
      await g.press('세 겹 방어선');
      await g.press('폭격 고르기');
      await g.press('출격');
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
      check(g.text('.survived').includes('1/3'), 'one line held on the results');
      await g.press('다시 도전하기');
      await g.drop();
      await g.play(3, { inputs: HANDS });
      note(inMission(g));
    },
  },

  /** The breakthrough: the first wall by its middle gate, the held map before and after, then on to the base. */
  breach: {
    page: ALL_MODES,
    async run(g, note) {
      await g.press('뚫기');
      await g.until('the bases explained', () => g.text('.base-guide').includes('대규모 기지'));
      await g.press('폭격 고르기');
      await g.press('출격');
      await g.drop();
      await g.until('three gates on the HUD', () => g.all('.gate.hostile').length === 3);
      await g.play(12, { inputs: HANDS });
      const { breach } = g.world(), { lines, base } = breach;
      await putOut(g, lines[0].gates[1]);
      check(breach.index === 1, 'the first wall to fall');
      await g.until('the lull on the HUD', () => g.text('.goal').includes('집결지로 모이세요'));
      await g.play(3, { inputs: [{ at: 0.5, press: 'Tab', for: 2 }] });
      check(g.all('.gate.hostile').length === 2, 'two gates of the second wall');
      for (const { gates } of lines.slice(1)) await putOut(g, gates[0]);
      await lapse(g, () => g.text('.goal').includes('기지의 화로를 끄세요'));
      await putOut(g, base);
      check(!base.core.screened, 'the core laid bare');
      note(`through three walls: ${inMission(g)}`);
      await g.play(2);
      await toDawn(g, note, '길을 뚫었다');
      check(g.text('.survived').includes('3/3'), 'three walls on the results');
      await g.press('다시 도전하기');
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
      await g.press('출격');
      await g.drop();
      await g.play(3, { inputs: HANDS });
      for (const name of ['낮음', '보통']) {
        g.key('KeyP');
        await g.press('설정');
        await g.press(name);
        await g.press('확인');
        await g.press('계속하기');
        await g.until('the seat', () => g.world() && g.app().input.state.locked);
        await g.play(2, { inputs: HANDS });
        note(`${name}: ${g.app().renderer.stats().calls} draws`);
      }
      const lose = g.page.ids.game.getContext('webgl2').getExtension('WEBGL_lose_context');
      lose.loseContext();
      await g.play(0.3);
      lose.restoreContext();
      await g.press('계속하기'); // draws the scene anew and asks again, because the seat needs a click
      await showing(g, '일시 정지');
      await g.press('계속하기');
      await g.until('the seat', () => g.world() && g.app().input.state.locked);
      await g.play(2, { inputs: HANDS });
      note(`after the lost context: ${inMission(g)}`);
    },
  },

  /** What a frame costs the processor with CROWD machines about; nothing is checked, so that only the game is measured. */
  crowd: {
    page: { query: 'night=1', checks: false },
    async run(g, note) {
      await g.press('출격');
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
