// Numbers as the player reads them in every language.

/** Seconds as "3:07". */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
