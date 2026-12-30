// Versions as '0.20.0': which of two is the later one.
const PARTS = /^(\d+)\.(\d+)\.(\d+)$/;

/** Is `version` later than `than`? What is no version is never later. */
export function isLater(version, than) {
  const [a, b] = [version, than].map((text) => PARTS.exec(text)?.slice(1).map(Number));
  if (!a || !b) return false;
  const first = a.findIndex((part, i) => part !== b[i]);
  return first >= 0 && a[first] > b[first];
}
