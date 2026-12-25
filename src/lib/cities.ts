import { addRows, buildIndex, type CityRow } from './rules';
import { CITY_DIR, shardFile, shardFor } from './shards';

async function getJson<T>(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(String(response.status));
  return (await response.json()) as T;
}

/** The major cities now, and the rest a file at a time as they are typed. */
export async function loadCities(base: string, get = getJson) {
  const dir = base + CITY_DIR;
  const [core, list] = await Promise.all([
    get<CityRow[]>(`${dir}core.json`),
    get<string[]>(`${dir}index.json`),
  ]);
  const index = buildIndex(core);
  const prefixes = new Set(list);
  const loaded = new Set<string>();
  const loading = new Map<string, Promise<void>>();
  return {
    index,
    /** Grows with every file merged. */
    get version() {
      return loaded.size;
    },
    /**
     * Fetches and merges the file for a normalised key, only once. Undefined:
     * there is nothing to wait for.
     */
    load(key: string): Promise<void> | undefined {
      const prefix = shardFor(key, prefixes);
      if (prefix === undefined || loaded.has(prefix)) return;
      let file = loading.get(prefix);
      if (!file) {
        file = get<CityRow[]>(dir + shardFile(prefix))
          .then((rows) => {
            addRows(index, rows);
            loaded.add(prefix);
          })
          // A failure is forgotten, to be asked for again.
          .finally(() => loading.delete(prefix));
        loading.set(prefix, file);
      }
      return file;
    },
  };
}

export type Cities = Awaited<ReturnType<typeof loadCities>>;
