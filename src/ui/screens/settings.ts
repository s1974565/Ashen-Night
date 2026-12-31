// Settings screen, and the button that copies the performance record.
import { DIFFICULTY, SETTINGS } from '../../config/index.ts';
import { LANGUAGES, T } from '../../text/index.ts';
import { h } from '../dom.ts';
import { teachAgain } from '../taught.ts';
import { panel, sectionHead } from './kit.ts';
import type { SOUND } from '../../config/index.ts';
import type { QualityName } from '../../render/types.ts';
import type { Kit } from './kit.ts';
import type { VideoTrial, VideoPreset } from '../../core/perf.ts';

type Volume = keyof typeof SOUND.volume;
export type Settings = Omit<typeof SETTINGS.defaults, 'quality'> & Record<Volume, number> & { quality: QualityName; language?: string };
type Editable = Omit<Settings, 'language'> & { language: string | null; difficulty?: string };
export type PerfCopy = ReturnType<typeof createPerfCopy>;

const percent = (fraction: number) => Math.round(fraction * 100) + '%';
const multiplier = (value: number) => `×${value.toFixed(1)}`;

export function createBenchmarkScreens({ menu, button, show }: Kit) {
  const heading = (title: string) => h('h2', {}, title);
  const detail = (text: string) => h('p', { class: 'muted' }, text);
  const describe = ({ quality, swarm }: VideoPreset) => `${T.screens.options.qualities[quality]} · ${multiplier(swarm)}`;
  return {
    benchmarkOffer(first: boolean) {
      const words = T.screens.benchmark;
      return menu<boolean>((done) => panel({ width: 500, cls: 'benchmark' },
        heading(words.title), h('p', {}, words.recommend), detail(words.about),
        button(words.start, () => done(true), { primary: true }),
        button(first ? T.screens.story.skip : T.screens.back, () => done(false), { quiet: true })));
    },
    benchmarkProgress() {
      const words = T.screens.benchmark, controller = new AbortController();
      const candidate = h('p', { class: 'muted', role: 'status' });
      const label = h('span', { role: 'status' }, words.preparing), value = h('span', { class: 'pc' }, '0%');
      const fill = h('i'), bar = h('div', { class: 'load-bar' }, fill, h('b'));
      const cancel = button(words.cancel, () => {
        controller.abort();
        cancel.disabled = true;
        label.textContent = words.stopping;
      }, { quiet: true });
      const screen = panel({ width: 500, cls: 'benchmark' }, heading(words.title), candidate,
        h('div', { class: 'load-line' }, label, value), bar, cancel);
      screen.classList.add('benchmark-cover');
      show(screen);
      let shown = 0;
      return {
        signal: controller.signal,
        begin(round: number, preset: VideoPreset) {
          candidate.textContent = words.trial(round, describe(preset));
          label.textContent = words.preparing;
          shown = 0;
          fill.style.transform = 'scaleX(0)';
          value.textContent = '0%';
        },
        update(fraction: number) {
          const amount = Math.min(100, Math.floor(fraction * 100));
          if (amount <= shown || controller.signal.aborted) return;
          if (shown < 40 && amount >= 40) label.textContent = words.measuring;
          shown = amount;
          fill.style.transform = `scaleX(${amount / 100})`;
          value.textContent = amount + '%';
        },
      };
    },
    benchmarkResult(result: VideoTrial, trials: readonly VideoTrial[], current: VideoPreset) {
      const { preset } = result;
      const { benchmark: words, options } = T.screens;
      const reading = (name: string, value: string) => h('div', {}, h('span', {}, name), h('b', {}, value));
      const same = preset.quality === current.quality && preset.swarm === current.swarm;
      const comparison = h('table', {},
        h('thead', {}, h('tr', {}, [words.trialName, words.average, words.crowd].map((name) => h('th', {}, name)))),
        h('tbody', {}, trials.map((trial) => h('tr', { class: result === trial ? 'chosen' : '' },
          h('td', {}, describe(trial.preset)), h('td', {}, Math.round(trial.sample.fps)),
          h('td', {}, Math.round(trial.sample.crowdFps))))));
      return menu<boolean>((done) => panel({ width: 500, cls: 'benchmark' },
        heading(words.complete), comparison, sectionHead(words.recommended),
        h('div', { class: 'benchmark-stats' }, reading(options.quality, options.qualities[preset.quality]),
          reading(options.swarm, multiplier(preset.swarm))),
        detail(words.changeLater),
        button(words.apply, () => done(!same), { primary: true }),
        !same && button(words.keep, () => done(false), { quiet: true })));
    },
    benchmarkFailed() {
      const words = T.screens.benchmark;
      return menu<void>((done) => panel({ width: 500, cls: 'benchmark' }, heading(words.title),
        detail(words.failed), button(T.screens.back, () => done(), { primary: true })));
    },
  };
}

/** Returns a maker of the copy button; where the page may not use the clipboard, the text shows in a box to select. */
export function createPerfCopy({ button, toast, copy }: Kit, perfText: (() => string) | null) {
  return () => {
    if (!perfText) return null;
    const box = h('textarea', { class: 'perf-text hidden', readonly: true, rows: 7, 'aria-label': T.screens.perf.record });
    const press = async () => {
      box.value = perfText();
      if (await copy(box.value, T.screens.perf.copied)) return;
      box.classList.remove('hidden');
      box.focus();
      box.select();
      toast(T.screens.perf.byHand);
    };
    return h('div', {}, button(T.screens.perf.copy, press), box);
  };
}

/** settings(current) resolves with the edited copy (volumes, mouse, video, and where it has them the language and the difficulty); volumes are heard at once, those of weapons and strikes by a sample once let go. */
export function createSettings({ audio, menu, button, segmented, toast, show }: Kit, perfCopy: PerfCopy) {
  return (current: Editable, benchmark?: (draft: Editable) => Promise<VideoPreset | undefined>) => menu<Editable>((done) => {
    const edited = { ...current }, words = T.screens.options;
    const row = (tag: 'label' | 'div', label: string, control: HTMLElement, value = h('span')) => h(tag, { class: 'set-row' }, h('span', { class: 'muted' }, label), control, value);
    const range = (
      key: Volume | 'fov' | 'sensitivity' | 'swarm', label: string,
      limits: { min: number; max: number; step: number }, text: (value: number) => string,
      live?: (value: number) => void, settled?: false | (() => void)
    ) => {
      const value = h('span', { class: 'v' }, text(edited[key]));
      const slide = (event: Event) => {
        edited[key] = +(event.target as HTMLInputElement).value;
        value.textContent = text(edited[key]);
        live?.(edited[key]);
      };
      return row('label', label, h('input', { type: 'range', ...limits, value: edited[key], oninput: slide, onchange: settled }), value);
    };
    const volume = (key: Volume, label: string, trial = false) => range(
      key, label, SETTINGS.volume, percent, (value) => audio.setVolume({ [key]: value }),
      trial && (() => audio.trial(key as 'weapons' | 'strikes'))
    );
    const check = (key: 'invertY' | 'fullscreen' | 'reduceShake' | 'perf' | 'allModes', label: string) => row(
      'label', label,
      h('input', { type: 'checkbox', checked: edited[key], onchange: (event: Event) => { edited[key] = (event.target as HTMLInputElement).checked; } })
    );
    const pick = (key: 'language' | 'difficulty' | 'quality', label: string, options: Record<string, string>) => row(
      'div', label,
      segmented(Object.entries(options), edited[key], (id) => { if (key === 'quality') edited.quality = id as QualityName; else edited[key] = id; })
    );

    async function autoSet() {
      const recommendation = await benchmark?.(edited);
      if (recommendation) Object.assign(edited, recommendation);
      const next = build();
      show(next);
      next.querySelector<HTMLButtonElement>('.auto-set')?.focus();
    }
    const build = () => panel({ width: 560 },
      h('h2', {}, T.screens.settings),
      edited.language ? pick('language', words.language, LANGUAGES) : null,
      sectionHead(words.play),
      range('sensitivity', words.sensitivity, SETTINGS.sensitivity, (value) => value.toFixed(2)),
      check('invertY', words.invertY),
      check('fullscreen', words.fullscreen),
      sectionHead(words.screen, benchmark && button(T.screens.benchmark.auto, autoSet, { class: 'btn auto-set' })),
      range('fov', words.fov, SETTINGS.fov, (value) => value + '°'),
      pick('quality', words.quality, words.qualities),
      range('swarm', words.swarm, SETTINGS.swarm, multiplier),
      h('div', { class: 'note small' }, words.swarmNote),
      check('reduceShake', words.reduceShake),
      check('perf', words.perf),
      perfCopy(),
      sectionHead(words.sound),
      volume('master', words.master), volume('music', words.music),
      volume('weapons', words.weapons, true), volume('strikes', words.strikes, true), volume('sfx', words.sfx), volume('ambience', words.ambience),
      sectionHead(words.game),
      edited.difficulty ? pick('difficulty', words.nextDifficulty, Object.fromEntries(Object.entries(DIFFICULTY).map(([id, difficulty]) => [id, difficulty.label]))) : null,
      check('allModes', words.allModes),
      button(words.teachAgain, () => { teachAgain(); toast(words.teachesAgain); }),
      button(T.screens.done, () => done(edited), { primary: true, style: 'margin-top:16px' }));
    return build();
  });
}
