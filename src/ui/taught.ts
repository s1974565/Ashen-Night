// What the game has taught, by id: a key, what a sign means, how a machine is met. Each is told once and not again, neither on a later night nor in a new
// campaign, a night played again or a free mode; the settings can bring it all back. Kept beside the saves, and for as long as the page is open where nothing can be kept.
import { GAME } from '../config/index.ts';
import { RECORDS } from '../config/presentation/ui.ts';
import { forget, loadList, store } from '../core/storage.ts';

const KEY = GAME.saveKey + RECORDS.taughtKey;
let known: Set<string> | null = null; // read once

const all = () => (known ??= new Set(loadList(KEY)));

export const isTaught = (id: string) => all().has(id);

export function setTaught(id: string) {
  if (isTaught(id)) return;
  all().add(id);
  store(KEY, [...all()]);
}

/** Everything is told once more. */
export function teachAgain() {
  known = new Set();
  forget(KEY);
}
