// Settings screen, and the button that copies the performance record.
import { DIFFICULTY, SETTINGS } from '../../config/index.ts';
import { LANGUAGES, T } from '../../text/index.ts';
import { h } from '../dom.ts';
import { teachAgain } from '../taught.ts';
import { panel, sectionHead } from './kit.ts';
import type { SOUND } from '../../config/index.ts';
import type { QualityName } from '../../render/types.ts';
import type { Kit } from './kit.ts';

type Volume = keyof typeof SOUND.volume;
export type Settings = Omit<typeof SETTINGS.defaults, 'quality'> & Record<Volume, number> & { quality: QualityName; language?: string };
type Editable = Omit<Settings, 'language'> & { language: string | null; difficulty?: string };
export type PerfCopy = ReturnType<typeof createPerfCopy>;

const percent = (fraction: number) => Math.round(fraction * 100) + '%';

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
export function createSettings({ audio, menu, button, segmented, toast }: Kit, perfCopy: PerfCopy) {
  return (current: Editable) => menu<Editable>((done) => {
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

    return panel({ width: 560 },
      h('h2', {}, T.screens.settings),
      edited.language ? pick('language', words.language, LANGUAGES) : null,
      sectionHead(words.play),
      range('sensitivity', words.sensitivity, SETTINGS.sensitivity, (value) => value.toFixed(2)),
      check('invertY', words.invertY),
      check('fullscreen', words.fullscreen),
      sectionHead(words.screen),
      range('fov', words.fov, SETTINGS.fov, (value) => value + '°'),
      pick('quality', words.quality, words.qualities),
      range('swarm', words.swarm, SETTINGS.swarm, (value) => `×${value.toFixed(1)}`),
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
  });
}
