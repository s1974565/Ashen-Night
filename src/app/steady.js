/** fn as it is, but an error in it ends neither the one who calls it nor what comes after: it goes to the console, each one once and not sixty times a second. */
export function steady(fn, tell = (e) => console.error(e)) {
  const told = new Set();
  return (...args) => {
    try {
      fn(...args);
    } catch (e) {
      const what = String(e?.stack ?? e);
      if (told.has(what)) return;
      told.add(what);
      tell(e);
    }
  };
}
