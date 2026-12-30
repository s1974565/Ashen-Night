// App controller: title → story ↔ missions → ending. Owns the frame loop, saving and settings (loading.js and mission.js
// prepare and play one battlefield).
import stories from 'story-json';
import workerCode from 'sound-worker';
import song from 'song-file';
import { GAME, STRIKES, DIFFICULTY, LOADING, MISSIONS, SCREENS } from '../config/index.js';
import { fillSlots, fitLevels, kitFor, newCampaign, refundClosed, unlockStrike } from '../core/campaign.js';
import { nthOf } from '../core/nights.js';
import { createPerf } from '../core/perf.js';
import { forget, load, store } from '../core/storage.js';
import { inBackground } from '../core/tasks.js';
import { markFinished, modesOpen, noteChoices } from '../core/unlocks.js';
import { buildMissionMap } from '../sim/world.js';
import { explode } from '../sim/combat.js';
import { createStory } from '../story/story.js';
import { readStory } from '../story/reader.js';
import { nightAhead, printOf, resumeStory } from '../story/resume.js';
import { applyMissionResult, describeMods, factsOf } from '../story/consequences.js';
import { T, language } from '../text/index.js';
import { createRenderer } from '../render/renderer3d.js';
import { createBackdrop } from '../render/backdrop.js';
import { createAudio } from '../audio/index.js';
import { createHud } from '../ui/hud.js';
import { forgetMet } from '../ui/met.js';
import { landOf, ordersOf } from '../ui/orders.js';
import { createScreens } from '../ui/screens.js';
import { createPerfOverlay, perfReport } from '../ui/perf.js';
import { codeText } from '../ui/dom.js';
import { shareCode } from '../ui/skirmish.js';
import { createInput } from './input.js';
import { rememberedLanguage, speak } from './language.js';
import { createLoader } from './loading.js';
import { createMissionRunner } from './mission.js';
import { newerRelease } from './release.js';
import { keepNight, nightAgain } from './replays.js';
import { createResults } from '../story/results.js';
import { SHORTCUT_SALVAGE, nightOf, skipTo, skirmishOf } from './shortcuts.js';
import { steady } from './steady.js';

speak(rememberedLanguage());

const canvas = document.getElementById('game');
const audio = createAudio({ workerCode, song });
const perf = createPerf();
const screens = createScreens(document.getElementById('screen'), audio, { perfText, calm: () => settings.reduceShake || matchMedia('(prefers-reduced-motion: reduce)').matches });
const hud = createHud(document.getElementById('hud'));
const input = createInput(canvas);
const settings = input.settings;
audio.setVolume(settings);
hud.applySettings(settings);
let renderer, backdrop, loader, missions, overlay; // made in start()
let campaign = null, story = null;
const storyPrint = printOf(stories), newer = newerRelease();

function save() {
  campaign.storyState = story.save();
  campaign.print = storyPrint;
  store(GAME.saveKey, campaign);
}

// ---------- frame loop ----------
/** mode: 'menu' (2D backdrop), 'loading' (nothing is drawn: the loading screen covers the page) or 'mission' (onFrame). */
const loop = { mode: 'menu', world: null, last: 0, mood: 0, onFrame: null };
const draw = steady((now, dt) => {
  if (loop.mode === 'mission') {
    perf.frame(now);
    loop.onFrame(dt);
  } else if (loop.mode === 'menu') backdrop(dt, loop.mood);
});
function frame(now) {
  requestAnimationFrame(frame); // first: whatever goes wrong in this one, there is a next
  const dt = Math.min(GAME.maxFrame, (now - (loop.last || now)) / 1000);
  loop.last = now;
  draw(now, dt);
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
      loop.mood = nthOf(id) >= SCREENS.lateFrom ? 1 : 0;
      return true;
    },
  });
  view.close();
  if (!finished) return boot();
  const opened = !modesOpen(settings);
  markFinished();
  forget(GAME.saveKey);
  await screens.ending(opened);
  campaign = null;
  return boot();
}

function unlock(id) {
  if (!unlockStrike(campaign, id)) return;
  const { name, code } = STRIKES[id];
  screens.toast(`${T.screens.app.newStrike(name)}  ${codeText(code)}`);
}

// ---------- missions ----------
/** Play a night of the story until it is won. Resolves false when the player left for the title. */
async function playMission(id) {
  let paid = null; // the salvage of the night as far as it has been given out
  const facts = factsOf(story);
  noteChoices(facts);
  const left = await playNight(id, createResults(id, facts, true, undefined, settings.swarm), {
    keep: save,
    begun: () => keepNight(id, campaign, facts),
    onWon(result) { // as soon as the night is won, and again before the results: a page closed in between has still won it
      campaign.salvage += result.salvage - (paid ?? 0);
      if (paid === null) applyMissionResult(id, story, result);
      paid = result.salvage;
      campaign.pendingMission = null;
      save();
    },
  });
  if (left) campaign = null;
  return !left;
}

/** Any night once more, from the title. Neither the story nor its save hears of it, and it earns no parts. */
async function runReplay() {
  story = null; // the settings of the pause would save it with this mech
  let setup = {};
  while ((setup = await screens.replay(setup))) {
    const { night, difficulty } = setup, again = nightAgain(night, stories[language], settings.swarm);
    campaign = { ...again.campaign, difficulty };
    const keep = () => keepNight(night, campaign);
    const left = await playNight(night, again.results, { keep, begun: keep, replay: true });
    setup.difficulty = campaign.difficulty; // it may have been changed on the way
    campaign = null;
    if (left === 'title') return;
  }
}

/**
 * Prepare and play a night with the campaign's mech until it is won, then show the results. results: how the nights before it went (createResults), which can be picked
 * for a past one. how: {keep() stores the campaign when it changed, begun() remembers how the night is begun, onWon(result) once the night is won and once more when the player leaves it, replay: a past night, whose preparation may be left}. Resolves null when won, else how the player left:
 * 'back' or 'title'. The first night of the story has no preparation: there is nothing to spend and nothing to choose from yet.
 */
async function playNight(id, results, { keep, begun, onWon, replay = false }) {
  refundClosed(campaign, id);
  fillSlots(campaign, id);
  const prepared = replay || nthOf(id) > 1, told = () => ({ ...ordersOf(id, results.mods, campaign.refunds), rewards: describeMods(results.mods, undefined, settings.swarm) });
  let again = false; // the last attempt was lost
  for (;;) {
    // fresh each attempt: the last one may lie in ruins
    const mapFor = (mods) => inBackground(buildMissionMap(id, { seed: campaign.seed, mods }), LOADING.idleBudget);
    let mapJob = mapFor(results.mods), place = landOf(id, results.mods);
    /** Other results were picked: what is told of the night then, and its map, a new one where they lead elsewhere. */
    const repick = () => {
      if (landOf(id, results.mods) !== place) {
        mapJob.stop();
        mapJob = mapFor(results.mods);
        place = landOf(id, results.mods);
      }
      return { orders: told(), map: mapJob.done };
    };
    if (prepared && await screens.prep(campaign, id, { orders: told(), ...(replay && { results, repick }) }, mapJob.done, replay) === 'back') {
      mapJob.stop();
      return 'back';
    }
    begun();
    const { mods } = results, orders = told();
    const kit = { ...kitFor(campaign, id), mods };
    const info = { eyebrow: MISSIONS[id].title, title: landOf(id, mods), ...orders, arena: MISSIONS[id].arena };
    const out = await missions.run(id, { ...kit, replay, again }, { mapJob, info, onWon });
    if (out.status === 'won') {
      onWon?.(out.result);
      await screens.results(out.result, id, replay);
      return null;
    }
    if (out.status === 'title') { keep(); return 'title'; }
    if (out.status === 'restart') continue;
    again = true;
    const order = Object.keys(DIFFICULTY);
    const di = order.indexOf(campaign.difficulty);
    const pickFail = await screens.fail(di > 0, out.result);
    if (pickFail === 'ease') campaign.difficulty = order[di - 1];
    if (pickFail === 'title') { keep(); return 'title'; }
  }
}

/** Free play, which never touches the save of the story: set it up (or take the `setup` as it is), play it, see the record; again with the same setup or with another. */
async function runFreePlay(setup) {
  setup ??= await screens.skirmish();
  while (setup) {
    let map = setup.map; // the exact map the preview showed
    for (;;) {
      const out = await playFreely(setup, map);
      if (out.status === 'title') return;
      map = undefined; // the played one is wrecked: the seed makes it anew
      if (out.status === 'restart') continue;
      const pick = await screens.endlessResults(out.result, { ...out.result.place, ...setup });
      if (pick === 'menu') return;
      if (pick === 'setup') { setup = await screens.skirmish(); break; }
    }
  }
}

function playFreely(setup, map) {
  const id = 'skirmish', kit = kitFor(setup, id);
  return missions.run(id, { ...kit, skirmish: setup.skirmish, map }, { info: { eyebrow: MISSIONS[id].title, title: setup.name ?? landOf(id), ...ordersOf(id) } });
}

/**
 * Settings, with the difficulty of the story `run` if there is one, and the language outside a mission, whose HUD has its words already.
 * A new quality preset is the caller's to apply.
 */
async function openSettings(run = campaign) {
  const { difficulty, language: spoken, ...s } = await screens.settings({ ...settings, difficulty: run?.difficulty, language: loop.world ? null : language });
  if (spoken) speak(spoken);
  input.applySettings({ ...s, language });
  audio.setVolume(s);
  hud.applySettings(s);
  overlay.show(s.perf);
  if (!run || run.difficulty === difficulty) return;
  run.difficulty = difficulty;
  if (run === campaign && story) save(); // leaving for the title from the pause must not lose it
}

/** Text of the "copy performance record" buttons. */
function perfText() {
  const world = loop.world, { perf: words, options } = T.screens;
  return perfReport(perf, renderer.stats(), {
    [words.version]: GAME.version,
    [words.quality]: options.qualities[settings.quality],
    [words.place]: world ? [world.mission.title, world.map.name].filter(Boolean).join(' · ') : words.menu,
  });
}

/** What the address asks for first (see shortcuts.js), then the title. */
async function runShortcut(params) {
  const night = nightOf(params);
  if (night) return jumpTo(night);
  const setup = skirmishOf(params);
  if (setup) await runFreePlay({ ...setup, code: shareCode(setup.skirmish, setup.seed) });
  return boot();
}

async function jumpTo(night) {
  campaign = newCampaign('normal');
  campaign.salvage = SHORTCUT_SALVAGE * (nthOf(night) - 1);
  story = createStory(stories[language]);
  if (!skipTo(story, night, unlock)) return boot();
  return playFrom(night);
}

/** Play a night, then go on with the story unless the player left for the title. */
async function playFrom(night) {
  campaign.pendingMission = night;
  return (await playMission(night)) ? runStory() : boot();
}

// ---------- title ----------
/** The story where a save left it. */
function storyOf(saved) {
  const at = createStory(stories[language]);
  resumeStory(at, saved, storyPrint);
  return at;
}

async function boot() {
  loop.mode = 'menu';
  loop.mood = 0;
  audio.stopMusic();
  const saved = load(GAME.saveKey);
  if (saved) noteChoices(factsOf(storyOf(structuredClone(fitLevels(saved)))));
  for (;;) {
    const pick = await screens.title({ night: saved && nightAhead(saved), modesOpen: modesOpen(settings), newer });
    audio.resume();
    if (pick.language) {
      speak(pick.language);
      input.applySettings({ language });
      continue;
    }
    if (pick === 'controls') { await screens.controls(); continue; }
    if (pick === 'credits') { await screens.credits(); continue; }
    if (pick === 'settings') {
      await openSettings(saved);
      if (saved) store(GAME.saveKey, saved);
      if (!renderer.intact(settings.quality)) await loader.setQuality(settings.quality);
      continue;
    }
    if (pick === 'replay') { await runReplay(); continue; }
    if (pick === 'skirmish') { await runFreePlay(); continue; }
    if (pick === 'new') {
      const diff = await screens.difficulty();
      if (!diff) continue;
      campaign = newCampaign(diff);
      story = createStory(stories[language]);
      forgetMet();
      return runStory();
    }
    if (pick === 'continue') {
      campaign = saved;
      story = storyOf(campaign);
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
    screens.error(T.screens.app.noWebgl);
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
