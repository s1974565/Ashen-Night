// Whether a newer version of the game is out, for whoever plays a copy that was passed on.
import { GAME, RELEASE, TRIAL } from '../config/index.ts';

// Versions as '0.20.0': which of two is the later one.
const PARTS = /^(\d+)\.(\d+)\.(\d+)$/;

/** Is `version` later than `than`? What is no version is never later. */
export function isLater(version: unknown, than: string) {
  if (typeof version !== 'string') return false;
  const [candidate, current] = [version, than].map((text) => PARTS.exec(text)?.slice(1).map(Number));
  if (!candidate || !current) return false;
  const first = candidate.findIndex((part, index) => part !== current[index]);
  return first >= 0 && candidate[first] > current[first];
}

/**
 * Resolves with the version that is out if it is later than this page's, else with null: also without a network, when nobody answers in time and on
 * the trial page, which does not ask. The question carries nothing of the player or their save.
 */
export async function newerRelease(): Promise<string | null> {
  if (TRIAL) return null;
  try {
    const answer = await fetch(RELEASE.source, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(RELEASE.wait * 1000) });
    const { version } = await answer.json();
    return isLater(version, GAME.version) ? version : null;
  } catch {
    return null;
  }
}
