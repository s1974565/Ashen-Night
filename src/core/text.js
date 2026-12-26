// Numbers as the player reads them in every language.

/** Seconds as "3:07". */
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
