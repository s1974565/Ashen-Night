// The language of the page: which one it opens in, and switching it. What a menu or a mission shows is drawn anew by whoever shows it.
import { SETTINGS, TRIAL } from '../config/index.ts';
import { load, store } from '../core/storage.ts';
import { T, firstLanguage, language, setLanguage } from '../text/index.ts';

/** The language that was picked, or the browser's, which is remembered as if it had been. */
export function rememberedLanguage() {
  const settings = load<{ language?: string }>(SETTINGS.storageKey);
  if (settings?.language) return settings.language;
  const id = firstLanguage(navigator.languages);
  store(SETTINGS.storageKey, { ...settings, language: id });
  return id;
}

/** Turns a language on, for the page itself too. */
export function speak(id: string) {
  setLanguage(id);
  document.documentElement.lang = language;
  document.title = TRIAL ? TRIAL.titles[language] : T.title;
}
