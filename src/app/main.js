// App controller: title → story ↔ missions → ending. Owns the frame loop, saving and settings (loading.js and mission.js
// prepare and play one battlefield).
import storyJson from 'story-json';
import workerCode from 'sound-worker';
import { GAME, STRIKES, DIFFICULTY, LOADING, MISSIONS, SCREENS, SETTINGS } from '../config/index.js';
import { kitFor, newCampaign, newSeed, restoreCampaign, unlockStrike } from '../core/campaign.js';
import { createPerf } from '../core/perf.js';
import { forget, load, store } from '../core/storage.js';
import { inBackground } from '../core/tasks.js';
import { markFinished, modesOpen } from '../core/unlocks.js';
import { buildMissionMap } from '../sim/world.js';
import { explode } from '../sim/combat.js';
import { createStory } from '../story/story.js';
import { readStory } from '../story/reader.js';
import { nightAhead, resumeStory, STORY_EDITION } from '../story/resume.js';
import { missionModsFromStory, applyMissionResult, describeMods } from '../story/consequences.js';
import { createRenderer } from '../render/renderer3d.js';
import { createBackdrop } from '../render/backdrop.js';
import { createAudio } from '../audio/index.js';
import { createHud } from '../ui/hud.js';
import { createScreens } from '../ui/screens.js';
import { createPerfOverlay, perfReport } from '../ui/perf.js';
import { codeText } from '../ui/dom.js';
import { shareCode } from '../ui/skirmish.js';
import { createInput } from './input.js';
import { createLoader } from './loading.js';
import { createMissionRunner } from './mission.js';
import { SHORTCUT_SALVAGE, breachOf, defenceOf, nightOf, skipTo, skirmishOf } from './shortcuts.js';

const canvas = document.getElementById('game');
const audio = createAudio({ workerCode });
const perf = createPerf();
const screens = createScreens(document.getElementById('screen'), audio, { perfText });
const hud = createHud(document.getElementById('hud'));
const input = createInput(canvas);
const settings = input.settings;
audio.setVolume(settings);
hud.applySettings(settings);
let renderer, backdrop, loader, missions, overlay; // made in start()
let campaign = null, story = null;

function save() {
  campaign.storyState = story.save();
  campaign.edition = STORY_EDITION;
  store(GAME.saveKey, campaign);
}

// ---------- frame loop ----------
/** mode: 'menu' (2D backdrop), 'loading' (nothing is drawn: the loading screen covers the page) or 'mission' (onFrame). */
const loop = { mode: 'menu', world: null, last: 0, mood: 0, onFrame: null };
function frame(now) {
  const dt = Math.min(GAME.maxFrame, (now - (loop.last || now)) / 1000);
  loop.last = now;
  if (loop.mode === 'mission') {
    perf.frame(now);
    loop.onFrame(dt);
  } else if (loop.mode === 'menu') backdrop(dt, loop.mood);
  requestAnimationFrame(frame);
}

// ---------- story ----------
async function runStory() {
  const view = screens.createStoryView();
  const openView = () => {
    view.mount();
    audio.startMusic('story');
  };
  loop.mode = 'menu';
  openView();
  const finished = await readStory(story, view, {
    onUnlock: unlock,
    async onMission(id) {
      campaign.pendingMission = id;
      save();
      if (!(await playMission(id))) return false;
      openView();
      loop.mood = id >= SCREENS.lateFrom ? 1 : 0;
      return true;
    },
  });
  view.close();
  if (!finished) return boot();
  const opened = !modesOpen(settings);
  markFinished();
  forget(GAME.saveKey);
  await screens.ending(story.get('final'), opened);
  campaign = null;
  return boot();
}

function unlock(id) {
  if (!unlockStrike(campaign, id)) return;
  const { name, code } = STRIKES[id];
  screens.toast(`새 폭격: ${name}  ${codeText(code)}`);
}

// ---------- missions ----------
/** Play a night until it is won. Resolves false when the player left for the title. */
async function playMission(id) {
  const mods = missionModsFromStory(id, story);
  campaign.seed ??= newSeed(); // saves from before generated maps
  const { title, brief } = MISSIONS[id];
  for (;;) {
    // fresh each attempt: the last one may lie in ruins
    const mapJob = inBackground(buildMissionMap(id, { seed: campaign.seed }), LOADING.idleBudget);
    let pick;
    do {
      pick = await screens.prep(campaign, id, describeMods(mods), mapJob.done);
      if (pick === 'controls') await screens.controls();
    } while (pick !== 'go');
    const out = await missions.run(id, { ...kitFor(campaign, id), mods }, { mapJob, info: { title, brief } });
    if (out.status === 'won') {
      campaign.salvage += out.result.salvage;
      applyMissionResult(id, story, out.result);
      campaign.pendingMission = null;
      save(); // before the results: a page closed on them has still won the night
      await screens.results(out.result, id);
      return true;
    }
    if (out.status === 'title') { campaign = null; return false; }
    if (out.status === 'restart') continue;
    const order = Object.keys(DIFFICULTY);
    const di = order.indexOf(campaign.difficulty);
    const pickFail = await screens.fail(di > 0);
    if (pickFail === 'ease') campaign.difficulty = order[di - 1];
    if (pickFail === 'title') { save(); campaign = null; return false; }
  }
}

const walledMode = (id, fromAddress) => ({
  setup: screens[id], results: (result, setup) => screens.walledResults(id, result, setup), fromAddress, title: (_, title) => title,
});

/** The modes beside the story, which never touch its save: the setup screen, the results, what the address asks for and the title of a setup while loading. */
const FREE_MODES = {
  skirmish: {
    setup: screens.skirmish, results: screens.endlessResults, fromAddress: addressedSkirmish,
    title: ({ name }, title) => (name ? `자유 전투 · ${name}` : title),
  },
  defence: walledMode('defence', defenceOf),
  breach: walledMode('breach', breachOf),
};

function addressedSkirmish(params) {
  const setup = skirmishOf(params);
  return setup && { ...setup, code: shareCode(setup.skirmish, setup.seed) };
}

/** Set a mode up (or take the `first` setup as it is), play it, see the record; again with the same setup or with another. */
async function runFreeMode(id, first) {
  const mode = FREE_MODES[id];
  let setup = first ?? await mode.setup();
  while (setup) {
    let map = setup.map; // the exact map the preview showed
    for (;;) {
      const out = await playFreeMode(id, setup, map);
      if (out.status === 'title') return;
      map = undefined; // the played one is wrecked: the seed makes it anew
      if (out.status === 'restart') continue;
      const pick = await mode.results(out.result, { ...out.result.place, ...setup });
      if (pick === 'menu') return;
      if (pick === 'setup') { setup = await mode.setup(); break; }
    }
  }
}

function playFreeMode(id, setup, map) {
  const { skirmish, seed, difficulty, loadout, strikeLevels, weapon } = setup, { title, brief } = MISSIONS[id];
  return missions.run(id, { skirmish, seed, difficulty, loadout, strikeLevels, weapon, map }, { info: { title: FREE_MODES[id].title(setup, title), brief } });
}

/** Settings, with the difficulty of the story `run` if there is one. A new quality preset is the caller's to apply. */
async function openSettings(run = campaign) {
  const { difficulty, ...s } = await screens.settings({ ...settings, difficulty: run?.difficulty });
  input.applySettings(s);
  audio.setVolume(s);
  hud.applySettings(s);
  overlay.show(s.perf);
  if (!run || run.difficulty === difficulty) return;
  run.difficulty = difficulty;
  if (run === campaign) save(); // leaving for the title from the pause must not lose it
}

/** Text of the "copy performance record" buttons. */
function perfText() {
  const world = loop.world;
  return perfReport(perf, renderer.stats(), {
    판: GAME.version, 화질: SETTINGS.qualities[settings.quality],
    장소: world ? `${world.mission.title}${world.map.name ? ` · ${world.map.name}` : ''}` : '메뉴',
  });
}

/** What the address asks for first (see shortcuts.js), then the title. */
async function runShortcut(params) {
  const night = nightOf(params);
  if (night) return jumpTo(night);
  for (const [id, { fromAddress }] of Object.entries(FREE_MODES)) {
    const setup = fromAddress(params);
    if (!setup) continue;
    await runFreeMode(id, setup);
    break;
  }
  return boot();
}

async function jumpTo(night) {
  campaign = newCampaign('normal');
  campaign.salvage = SHORTCUT_SALVAGE * (night - 1);
  story = createStory(storyJson);
  if (!skipTo(story, night, unlock)) return boot();
  return playFrom(night);
}

/** Play a night, then go on with the story unless the player left for the title. */
async function playFrom(night) {
  campaign.pendingMission = night;
  return (await playMission(night)) ? runStory() : boot();
}

// ---------- title ----------
async function boot() {
  loop.mode = 'menu';
  loop.mood = 0;
  audio.stopMusic();
  const saved = load(GAME.saveKey);
  const hasSave = !!(saved && saved.storyState && !saved.finished);
  for (;;) {
    const pick = await screens.title({ night: hasSave ? nightAhead(saved) : null, modesOpen: modesOpen(settings) });
    audio.resume();
    if (pick === 'controls') { await screens.controls(); continue; }
    if (pick === 'settings') {
      await openSettings(hasSave ? saved : null);
      if (hasSave) store(GAME.saveKey, saved);
      if (!renderer.intact(settings.quality)) await loader.setQuality(settings.quality);
      continue;
    }
    if (FREE_MODES[pick]) { await runFreeMode(pick); continue; }
    if (pick === 'new') {
      const diff = await screens.difficulty();
      if (!diff) continue;
      campaign = newCampaign(diff);
      story = createStory(storyJson);
      return runStory();
    }
    if (pick === 'continue') {
      campaign = restoreCampaign(saved);
      story = createStory(storyJson);
      resumeStory(story, campaign);
      if (campaign.pendingMission) {
        audio.startMusic('story');
        return playFrom(campaign.pendingMission);
      }
      return runStory();
    }
  }
}

function start() {
  backdrop = createBackdrop(document.getElementById('bg'));
  try {
    renderer = createRenderer(canvas, { quality: settings.quality, checkShaders: new URLSearchParams(location.search).has('debug') });
  } catch (e) {
    screens.error('이 브라우저나 그래픽 장치에서는 3D 화면(WebGL2)을 켤 수 없어요. 최신 Chrome, Edge, Firefox에서 하드웨어 가속을 켜고 다시 열어 주세요.');
    throw e;
  }
  loader = createLoader({ renderer, audio, hud, screens, perf });
  missions = createMissionRunner({ loop, renderer, loader, audio, hud, input, screens, perf, settings, openSettings });
  overlay = createPerfOverlay(document.body, perf, renderer.stats);
  overlay.show(settings.perf);
  window.addEventListener('resize', renderer.resize);
  document.addEventListener('visibilitychange', perf.resume);
  requestAnimationFrame(frame);
  // for the browser tests
  window.__ashen = { loop, perf, get campaign() { return campaign; }, get story() { return story; }, get renderer() { return renderer; }, input,
    explode: (x, y, r, d) => explode(loop.world, x, y, r, d, { friendly: true, source: 'debug' }) };
  runShortcut(new URLSearchParams(location.search));
}

start();
