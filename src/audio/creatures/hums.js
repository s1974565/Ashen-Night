// Machines that sound for as long as they stand (rows of SOUND.creatures.hums: nests, furnaces): of each kind the nearest few hum.
/**
 * @param {{E: object, S: object}} ctx engine and SOUND
 */
export function createHums({ E, S }) {
  const H = S.creatures.hums;
  const known = new Map(); // machine -> {type, h: its loop, d: distance, on: one of the nearest this time, due: when a loop may start}
  const near = []; // reused per frame: those within hearing
  const count = {}; // reused per frame: how many of a type hum

  /** A full pool that refuses the loop, or takes it back, is not asked again at once. */
  function sound(e, m) {
    if (E.alive(m.h) || E.ac.currentTime < m.due) return;
    m.due = E.ac.currentTime + S.creatures.humRetry;
    const { sample, level, range, prio, er, fade } = H[m.type];
    m.h = E.loop(sample, { x: e.x, y: e.y, range: S.ranges[range], prio, level, er }, { fadeIn: fade });
  }

  function still(m) {
    E.stopLoop(m.h, H[m.type].fade);
    m.h = null;
  }

  return {
    /** Once per frame for every machine that stands within hearing, `d` away. */
    hear(e, d) {
      if (!H[e.type]) return;
      let m = known.get(e);
      if (!m) known.set(e, m = { type: e.type, h: null, d, on: false, due: 0 });
      m.d = d;
      near.push(m);
    },
    /** After all of them: who hums. Whatever died or was left behind falls silent. */
    tend() {
      for (const type in H) count[type] = 0;
      near.sort((a, b) => a.d - b.d);
      for (const m of near) m.on = count[m.type]++ < H[m.type].max;
      near.length = 0;
      for (const [e, m] of known) {
        if (m.on) sound(e, m);
        else if (m.h) still(m);
        m.on = false;
      }
    },
    clear() {
      for (const m of known.values()) still(m);
      known.clear();
    },
  };
}
