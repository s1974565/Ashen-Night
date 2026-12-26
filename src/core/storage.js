// JSON values in localStorage; a page that may not use it (private mode, sandbox) simply remembers nothing.
export function load(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

/** Whether anything is stored under a key that begins like this. */
export function holds(prefix) {
  try { return Object.keys(localStorage).some((key) => key.startsWith(prefix)); } catch { return false; }
}

export function store(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* remembers nothing */ }
}

export function forget(key) {
  try { localStorage.removeItem(key); } catch { /* remembers nothing */ }
}
