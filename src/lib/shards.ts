/**
 * How the city files are named, shared by the game and pipeline/cities.ts, so
 * it imports nothing. In public/data/cities/:
 * - core.json: the major cities, loaded at once.
 * - index.json: the prefixes that have a file.
 * - shardFile(prefix): every city with a name whose normalised key starts so.
 *   A crowded prefix is split by the next letter; its own file then keeps only
 *   the names that are exactly the prefix.
 */
export const CITY_DIR = 'data/cities/';

/** The longest a prefix gets. */
export const MAX_PREFIX = 3;

/** "p-" as "con" and "nul" are no file names on Windows. */
export const shardFile = (prefix: string) =>
  `p-${[...prefix]
    .map((c) =>
      /[a-z0-9]/.test(c) ? c : `_${c.codePointAt(0)!.toString(16)}_`,
    )
    .join('')}.json`;

/** The one prefix whose file holds the cities matching a normalised key. */
export function shardFor(
  key: string,
  prefixes: ReadonlySet<string>,
): string | undefined {
  const chars = [...key];
  for (let n = Math.min(chars.length, MAX_PREFIX); n > 0; n--) {
    const prefix = chars.slice(0, n).join('');
    if (prefixes.has(prefix)) return prefix;
  }
}
