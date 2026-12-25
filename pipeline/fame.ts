// Writes pipeline/fame.json: the cities people have heard of, best known first,
// from Wikipedia (page views, number of languages) and population.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import { Unzip, UnzipInflate } from 'fflate';
import { distanceKm } from '../src/lib/rules.ts';
import { AGENT, cache, download, root } from './download.ts';
import { batched, type Value } from './wikidata.ts';

/** How many cities to keep. The generator sets who may start and who may be passed. */
const KEEP = 1500;
/** A place this near a better known one is a part or suburb of it. */
const SUBURB_KM = 20;
/** The game's languages, each with the same say, so that English does not decide. */
const LANGS = ['en', 'es', 'fr', 'de'];

type Row = [number, string, string, string, number, number, number, string[]];
const rows: Row[] = JSON.parse(readFileSync(`${root}public/data/cities/core.json`, 'utf8'));
const cities = rows.map(([id, name, cc, , lat, lon, population]) => ({
  id, name, cc, lat, lon, population, item: '', languages: 0, titles: {} as Record<string, string>, fame: 0,
}));
const byId = new Map(cities.map((c) => [String(c.id), c]));

// Wikidata knows some big cities by another GeoNames ID, GeoNames has links of its
// own, and the rest are found by name and place.
const byItem = new Map<string, (typeof cities)[number]>();
const link = (id: string, item: string) => {
  const c = byId.get(id);
  if (c) byItem.set(item, c);
};
const decoder = new TextDecoder();
let tail = '';
const unzip = new Unzip((file) => {
  file.ondata = (error, chunk, final) => {
    if (error) throw error;
    const lines = (tail + decoder.decode(chunk, { stream: !final })).split('\n');
    tail = lines.pop()!;
    for (const line of lines) {
      const [, id, kind, item] = line.split('\t');
      if (kind === 'wkdt') link(id!, item!);
    }
  };
  if (file.name === 'alternateNamesV2.txt') file.start();
});
unzip.register(UnzipInflate);
const names = await download('https://download.geonames.org/export/dump/alternateNamesV2.zip');
for await (const chunk of createReadStream(names, { highWaterMark: 1 << 20 })) unzip.push(chunk);
// Rows that came from Wikidata have its number for an ID.
for (const id of byId.keys()) if (id.startsWith('Q')) link(id, id);

/** The same query for batches of values, four at a time. */
const four = (values: string[], ...rest: Parameters<typeof batched> extends [any, ...infer R] ? R : never) => {
  const part = Math.ceil(values.length / 4);
  return Promise.all([0, 1, 2, 3].map((n) => batched(values.slice(n * part, (n + 1) * part), ...rest)));
};
const FACTS =
  `?i wikibase:sitelinks ?n . OPTIONAL { VALUES ?site { ${LANGS.map((l) => `<https://${l}.wikipedia.org/>`).join(' ')} } ` +
  '?a <http://schema.org/about> ?i ; <http://schema.org/isPartOf> ?site ; <http://schema.org/name> ?t }';
// A place can have several items (city, municipality): the one in most languages counts.
const facts = (c: (typeof cities)[number], [item, count, title]: Value[]) => {
  const n = Number(count!.v);
  if (n < c.languages || (n === c.languages && c.item && item!.v > c.item)) return;
  if (item!.v !== c.item) Object.assign(c, { item: item!.v, languages: n, titles: {} });
  if (title?.lang) c.titles[title.lang] = title.v.replaceAll(' ', '_');
};
await four(
  [...byId.keys()].map((id) => `"${id}"`),
  300,
  (list) => `SELECT ?g ?i ?n ?t WHERE { VALUES ?g { ${list} } ?i wdt:P1566 ?g . ${FACTS} }`,
  ([g, ...cells]) => facts(byId.get(g!.v)!, cells),
);
await four(
  [...byItem.keys()].map((item) => `wd:${item}`),
  300,
  (list) => `SELECT ?i ?n ?t WHERE { VALUES ?i { ${list} } ${FACTS} }`,
  (cells) => facts(byItem.get(cells[0]!.v)!, cells),
);
const byName = Map.groupBy(
  cities.filter((c) => c.languages < 25 && c.population >= 200_000),
  (c) => c.name,
);
await four(
  [...byName.keys()].map((name) => JSON.stringify(name)).flatMap((name) => [`${name}@en`, `${name}@mul`]),
  50,
  (list) => `SELECT ?l ?c ?i ?n ?t WHERE { VALUES ?l { ${list} } ?i rdfs:label ?l ; wdt:P625 ?c . ${FACTS} }`,
  ([name, point, ...cells]) => {
    const [lon, lat] = point!.v.match(/-?[\d.]+/g)!.map(Number) as [number, number];
    const near = byName.get(name!.v)!.find((c) => distanceKm(c, { ...c, lat, lon }) < 25);
    if (near) facts(near, cells);
  },
);

// Page views from Wikipedia's hourly dumps (its live service allows too few
// questions): one hour a month for a year, each at another time of day.
const wanted = new Set(cities.flatMap((c) => Object.entries(c.titles).map(([l, t]) => `${l}:${t}`)));

const viewsFile = `${cache}views-${createHash('sha1').update([...wanted].sort().join()).digest('hex').slice(0, 8)}.json`;
const views: Record<string, Record<string, number>> = existsSync(viewsFile)
  ? JSON.parse(readFileSync(viewsFile, 'utf8'))
  : {};

async function hour(url: string) {
  const res = await fetch(url, { headers: { 'User-Agent': AGENT } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const lines = createInterface({ input: Readable.fromWeb(res.body as any).pipe(createGunzip()) });
  const counts: Record<string, number> = {};
  // "en.m Lisbon 41 0": mobile and desktop pages are counted apart.
  for await (const line of lines) {
    if (!LANGS.includes(line.slice(0, 2)) || (line[2] !== ' ' && !line.startsWith('.m ', 2))) continue;
    const [, title, count] = line.split(' ');
    const key = `${line.slice(0, 2)}:${title}`;
    if (wanted.has(key)) counts[key] = (counts[key] ?? 0) + Number(count);
  }
  return counts;
}

const todo = Array.from({ length: 12 }, (_, i) => {
  const month = new Date(Date.UTC(2025, 11 + i, 10, i * 2)).toISOString();
  const [y, m] = month.split('-');
  return `https://dumps.wikimedia.org/other/pageviews/${y}/${y}-${m}/pageviews-${y}${m}10-${month.slice(11, 13)}0000.gz`;
}).filter((url) => !views[url]);
// The dump server allows few connections at a time.
await Promise.all(
  [0, 1, 2].map(async () => {
    for (let url = todo.shift(); url; url = todo.shift()) {
      views[url] = await hour(url);
      writeFileSync(viewsFile, JSON.stringify(views));
      console.log(`  ${url.split('/').pop()}`);
    }
  }),
);

const log2 = (n: number) => Math.log2(n + 1);
for (const c of cities) {
  const seen = LANGS.map((l) =>
    Object.values(views).reduce((n, v) => n + (v[`${l}:${c.titles[l]}`] ?? 0), 0),
  );
  c.fame =
    seen.reduce((n, v) => n + log2(v), 0) / LANGS.length + log2(c.languages) + log2(c.population) / 4;
}

const continents = new Map(
  readFileSync(await download('https://download.geonames.org/export/dump/countryInfo.txt'), 'utf8')
    .split('\n')
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.split('\t'))
    .map((f) => [f[0] === 'GR' ? 'EL' : f[0]!, f[8]!]),
);
const kept: typeof cities = [];
for (const c of cities.sort((a, b) => b.fame - a.fame)) {
  if (kept.length === KEEP) break;
  if (kept.every((k) => distanceKm(k, c) > SUBURB_KM)) kept.push(c);
}
writeFileSync(
  `${root}pipeline/fame.json`,
  `[\n${kept
    .map(({ id, name, cc, lat, lon, population, fame }) =>
      JSON.stringify({
        id, name, cc, continent: continents.get(cc), lat, lon, population, fame: Number(fame.toFixed(2)),
      }),
    )
    .join(',\n')}\n]\n`,
);
console.log(`${kept.length} cities; ${cities.filter((c) => !c.item).length} of ${cities.length} have no article`);
