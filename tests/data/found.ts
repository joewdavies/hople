// "Found" as the game does it: normalize the name, read core.json and the one
// file shardFor() picks, match the key exactly, near the expected point.
// Shared by coverage.test.ts and pipeline/proof.ts.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { normalize } from '../../src/lib/normalize.ts';
import { shardFile, shardFor } from '../../src/lib/shards.ts';

const at = (path: string) =>
  fileURLToPath(new URL(`../../${path}`, import.meta.url));
export const DATA = at('public/data/cities/');

/** A name expected to be found: a row of a fixture. */
export type Want = {
  id: string;
  lat: number;
  lon: number;
  cc: string;
  name: string;
};

/** Fixture lines are id, lat, lon, country, names split by "|". */
export function fixture(set: string): Want[] {
  return readFileSync(at(`tests/data/${set}.tsv`), 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .flatMap((line) => {
      const [id, lat, lon, cc, names] = line.split('\t');
      return names!.split('|').map((name) => ({
        id: id!,
        lat: +lat!,
        lon: +lon!,
        cc: cc!,
        name,
      }));
    });
}

export function awkward(): Want[] {
  const rows = JSON.parse(
    readFileSync(at('tests/data/awkward.json'), 'utf8'),
  ) as [string, number, number, string][];
  return rows.flatMap(([cc, lat, lon, names]) =>
    names
      .split('|')
      .map((name) => ({ id: `${cc} ${lat},${lon}`, lat, lon, cc, name })),
  );
}

type Hit = [lat: number, lon: number, population: number];
type Row = [unknown, string, string, string, number, number, number, string[]];

const files = new Map<string, Map<string, Hit[]>>();
function keys(file: string) {
  let map = files.get(file);
  if (map) return map;
  files.set(file, (map = new Map()));
  for (const [, name, , , lat, lon, pop, alts] of JSON.parse(
    readFileSync(DATA + file, 'utf8'),
  ) as Row[])
    for (const key of new Set([name, ...alts].map(normalize))) {
      const hit: Hit = [lat, lon, pop];
      const list = map.get(key);
      if (list) list.push(hit);
      else map.set(key, [hit]);
    }
  return map;
}

let prefixes: Set<string> | undefined;

function km(aLat: number, aLon: number, bLat: number, bLon: number) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((bLat - aLat) * r) / 2) ** 2 +
    Math.cos(aLat * r) *
      Math.cos(bLat * r) *
      Math.sin(((bLon - aLon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/**
 * Undefined: found. Otherwise why not: "no such name", or how far off the
 * nearest city of that name is.
 */
export function miss(want: Want): string | undefined {
  prefixes ??= new Set(
    JSON.parse(readFileSync(`${DATA}index.json`, 'utf8')) as string[],
  );
  const key = normalize(want.name);
  const prefix = shardFor(key, prefixes);
  const hits = [
    ...(keys('core.json').get(key) ?? []),
    ...(prefix === undefined ? [] : (keys(shardFile(prefix)).get(key) ?? [])),
  ];
  let nearest = Infinity;
  for (const [lat, lon, pop] of hits) {
    const d = km(want.lat, want.lon, lat, lon);
    if (d <= (pop >= 1_000_000 ? 50 : 25)) return;
    nearest = Math.min(nearest, d);
  }
  return hits.length ? `${Math.round(nearest)} km off` : 'no such name';
}

export const built = () => existsSync(`${DATA}index.json`);

/** Lines of `key: 'reason'`, the key an id or "id|name". */
export function explained(): Map<string, string> {
  const path = at('tests/data/explained.yaml');
  if (!existsSync(path)) return new Map();
  return new Map(
    [
      ...readFileSync(path, 'utf8').matchAll(
        /^["']?([^#\s"'][^:\n]*?)["']?:[ \t]+["']?(.*?)["']?\r?$/gm,
      ),
    ].map((m) => [m[1]!, m[2]!]),
  );
}

export const reason = (why: Map<string, string>, w: Want) =>
  why.get(`${w.id}|${w.name}`) ?? why.get(w.id);
