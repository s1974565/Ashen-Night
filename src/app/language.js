// The language of the page: which one it opens in, and switching it. What a menu or a mission shows is drawn anew by whoever shows it.
import { GAME, SETTINGS } from '../config/index.js';
import { holds, load, store } from '../core/storage.js';
import { T, firstLanguage, language, setLanguage } from '../text/index.js';

/** Somebody who has played before this game had a second language stays with the first. */
const FIRST = 'ko';

/** The language that was picked, or the one to begin with, which is remembered as if it had been. */
export function rememberedLanguage() {
  const settings = load(SETTINGS.storageKey);
  if (settings?.language) return settings.language;
  const id = settings || holds(GAME.saveKey) ? FIRST : firstLanguage(navigator.languages);
  store(SETTINGS.storageKey, { ...settings, language: id });
  return id;
}

/** Turns a language on, for the page itself too. */
export function speak(id) {
  setLanguage(id);
  document.documentElement.lang = language;
  document.title = T.title;
}
