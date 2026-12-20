/** Levenshtein edit distance. */
export function editDistance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = prev[0]!;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = prev[j]!;
      prev[j] = Math.min(above + 1, prev[j - 1]! + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return prev[b.length]!;
}

/**
 * Closest candidate to `word`, or undefined if none is close enough.
 * Ties are broken by candidate order, so the result is deterministic.
 */
export function closest(word: string, candidates: Iterable<string>): string | undefined {
  const limit = Math.max(1, Math.min(3, Math.floor(word.length / 2)));
  let best: string | undefined;
  let bestDistance = Infinity;
  for (const candidate of candidates) {
    const distance = editDistance(word, candidate);
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return bestDistance <= limit ? best : undefined;
}

/** Formats a list for messages: `a`, `b` or `c`. */
export function orList(items: readonly string[]): string {
  const quoted = items.map((item) => `\`${item}\``);
  if (quoted.length <= 1) return quoted.join('');
  return `${quoted.slice(0, -1).join(', ')} or ${quoted[quoted.length - 1]}`;
}

/** Code-point order, independent of the system locale (principle 11, D-047 point 5). */
export const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** True for an absolute path, POSIX or Windows (`/x`, `\\x`, `C:/x`): `use` and `theme from` take relative paths (R-023). */
export const isAbsolutePath = (path: string): boolean => /^([\\/]|[A-Za-z]:)/.test(path);

/** True for a normalized POSIX path that leaves the configuration folder (`../x`). */
export const leavesProject = (path: string): boolean => path === '..' || path.startsWith('../');
