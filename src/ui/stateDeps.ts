/** State keys a declarative node's expressions actually read.
 *
 * Used by memoized blocks (charts, tables) so a control change elsewhere in the
 * same answer does not re-evaluate every block on the page. The cache is keyed
 * by node identity; parsed specs keep node objects stable across state edits.
 */
const STATE_KEYS = new WeakMap<object, readonly string[]>();

export function stateKeysOf(value: unknown): readonly string[] {
  if (!value || typeof value !== "object") return [];
  const cached = STATE_KEYS.get(value);
  if (cached) return cached;
  const keys = new Set<string>();
  const visit = (entry: unknown, depth: number): void => {
    if (!entry || typeof entry !== "object" || depth > 32) return;
    if (Array.isArray(entry)) {
      for (const item of entry) visit(item, depth + 1);
      return;
    }
    const record = entry as Record<string, unknown>;
    if (typeof record.state === "string") keys.add(record.state);
    for (const key of Object.keys(record)) visit(record[key], depth + 1);
  };
  visit(value, 0);
  const out = Object.freeze([...keys]);
  STATE_KEYS.set(value, out);
  return out;
}

export function sameStateForNode(
  node: unknown,
  previous: Record<string, unknown>,
  next: Record<string, unknown>,
): boolean {
  for (const key of stateKeysOf(node)) {
    if (!Object.is(previous[key], next[key])) return false;
  }
  return true;
}
