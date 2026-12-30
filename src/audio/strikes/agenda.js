// Sounds still to come, started one by one when they are due, so that a long barrage holds no voices for later.

/** @param {{E: object}} ctx engine */
export function createAgenda({ E }) {
  const due = []; // {at: time, play(s too late)}

  return {
    later: (time, play) => due.push({ at: time, play }),
    /** Every frame: play what is due. */
    tend() {
      const now = E.ac.currentTime;
      for (let i = due.length - 1; i >= 0; i--) {
        if (due[i].at > now) continue;
        const [{ at: time, play }] = due.splice(i, 1);
        play(now - time);
      }
    },
    /** The mission stood still for `secs`: so did everything on its way. */
    postpone(secs) { for (const d of due) d.at += secs; },
    clear() { due.length = 0; },
  };
}
