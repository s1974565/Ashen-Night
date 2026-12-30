// JSON values in localStorage; a page that may not use it (private mode, sandbox) simply remembers nothing.
export function load<T = unknown>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null; } catch { return null; }
}

/** A stored list; an empty one where nothing or something else is stored. */
export function loadList<T = string>(key: string): T[] {
  const kept = load(key);
  return Array.isArray(kept) ? kept : [];
}

export function store(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* remembers nothing */ }
}

export function forget(key: string) {
  try { localStorage.removeItem(key); } catch { /* remembers nothing */ }
}
