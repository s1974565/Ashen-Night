// Numbers and names as the player reads them.

/** Seconds as "3:07" and as "3분 7초" (whole seconds). */
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const minutes = (s) => `${Math.floor(s / 60)}분 ${s % 60}초`;

/** A Korean name as the object of a sentence: 진료소를, 유도탑을. */
export const withObject = (name) => name + ((name.charCodeAt(name.length - 1) - 0xac00) % 28 > 0 ? '을' : '를');
