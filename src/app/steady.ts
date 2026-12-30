/** fn as it is, but an error in it ends neither the one who calls it nor what comes after: it goes to the console, each one once and not sixty times a second. */
export function steady<Args extends unknown[]>(fn: (...args: Args) => void, tell = (error: unknown) => console.error(error)) {
  const told = new Set<string>();
  return (...args: Args) => {
    try {
      fn(...args);
    } catch (error) {
      const stack = typeof error === 'object' && error && 'stack' in error ? error.stack : undefined;
      const what = String(stack ?? error);
      if (told.has(what)) return;
      told.add(what);
      tell(error);
    }
  };
}
