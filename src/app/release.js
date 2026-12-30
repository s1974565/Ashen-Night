// Whether a newer version of the game is out, for whoever plays a copy that was passed on.
import { GAME, RELEASE, TRIAL } from '../config/index.js';
import { isLater } from '../core/version.js';

/**
 * Resolves with the version that is out if it is later than this page's, else with null: also without a network, when nobody answers in time and on
 * the trial page, which does not ask. The question carries nothing of the player or their save.
 */
export async function newerRelease() {
  if (TRIAL) return null;
  try {
    const answer = await fetch(RELEASE.source, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(RELEASE.wait * 1000) });
    const { version } = await answer.json();
    return isLater(version, GAME.version) ? version : null;
  } catch {
    return null;
  }
}
