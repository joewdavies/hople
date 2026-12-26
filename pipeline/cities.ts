// GeoNames, Wikidata and Natural Earth -> public/data/cities/ (see src/lib/shards.ts).
// Row: [id, name, countryCode, region, lat, lon, population, altNames[]]
import assert from 'node:assert/strict';
import {
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { gzipSync } from 'node:zlib';
import { Unzip, UnzipInflate, unzipSync, strFromU8 } from 'fflate';
import { parse } from 'yaml';
import { normalize } from '../src/lib/normalize.ts';
import { CITY_DIR, MAX_PREFIX, shardFile, shardFor } from '../src/lib/shards.ts';
import { cache, download, root } from './download.ts';
import { countries, Grid, km } from './geo.ts';
import { batched, sparql, type Value } from './wikidata.ts';

const BASE = 'https://download.geonames.org/export/dump/';
const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/';
/** Wikipedias an item needs, to be added when GeoNames has no such city. */
const FAMOUS = 15;
/** Rows a shard holds before it is split by the next letter. */
const SHARD_ROWS = 1500;
const CORE_POPULATION = 100_000;
/** From here up, and for national capitals, a city has its name in every language. */
const ALL_LANGUAGES_POPULATION = 500_000;
/** Metropolitan areas, conurbations and the like: never a city of their own. */
const AGGLOMERATIONS = [
  'Q1907114', // metropolitan area
  'Q1768043', // metropolitan statistical area
  'Q245260', // conurbation
  'Q159313', // urban agglomeration
  'Q1132300', // metropolitan region in Germany
  'Q3931970', // metropolitan region in Brazil
  'Q126096593', // polycentric metropolitan area
  'Q3175539', // functional urban area
];
/** Regions and parts of a city: not added, unless also called a city or town. */
const AREAS = [
  'Q82794', // region
  'Q1062177', // capital region
  'Q782614', // autonomous region
  'Q98129123', // federal member state of Somalia
  'Q180673', // ceremonial county of England
  'Q2824648', // province of Vietnam
  'Q2914501', // department of Niger
  'Q620471', // upazila of Bangladesh
  'Q3539870', // district of Uganda
  'Q1639634', // local government area of Nigeria
  'Q1530824', // metropolitan municipality in South Africa
  'Q3333855', // French métropole
  'Q15911903', // state-level new area of China
  'Q23442', // island
  'Q821435', // borough of Berlin
  'Q137773', // ward of Japan
  'Q15195406', // city district in Russia
  'Q15634846', // district of Seoul
  'Q15634883', // district of Manila
  'Q4286337', // city district
  'Q738570', // central business district
  'Q2983893', // quarter
  'Q188509', // suburb
  'Q123705', // neighbourhood
  'Q2583015', // Nazi ghetto
];
const CITY_OR_TOWN = ['Q515', 'Q1549591', 'Q3957', 'Q7930989'];

const table = (text: string) =>
  text
    .split('\n')
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => l.split('\t'));
const unzipped = async (name: string) =>
  table(strFromU8(unzipSync(readFileSync(await download(`${BASE}${name}.zip`)))[`${name}.txt`]!));
const text = async (name: string) => table(readFileSync(await download(BASE + name), 'utf8'));
const geojson = async (name: string) =>
  JSON.parse(readFileSync(await download(`${NE}${name}.geojson`), 'utf8'));
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const coord = (n: number) => +n.toFixed(4);
/** GeoNames says GR, the game says EL. */
const eu = (cc: string) => (cc === 'GR' ? 'EL' : cc);

type City = {
  id: number | string;
  name: string;
  lat: number;
  lon: number;
  pop: number;
  /** GeoNames' country code and admin1 code. */
  iso: string;
  admin1: string;
  cc: string;
  capital: boolean;
  /** National capital. */
  national?: boolean;
  /** Its Wikidata items. */
  qs?: Set<string>;
  alts: Set<string>;
};

const regions = new Map((await text('admin1CodesASCII.txt')).map((r) => [r[0]!, r[1]!]));
// Country -> its own languages, for native-script names.
const languages = new Map(
  (await text('countryInfo.txt')).map((r) => [
    r[0]!,
    new Set((r[15] ?? '').split(',').map((l) => l.split('-')[0]!)),
  ]),
);
// And those Wikidata calls official: countryInfo leaves many out.
await sparql(
  'SELECT ?cc ?code WHERE { ?s wdt:P297 ?cc ; wdt:P37/wdt:P424 ?code } ORDER BY ?cc ?code',
  ([cc, code]) => languages.get(cc!.v)?.add(code!.v.split('-')[0]!),
);
const COMMON = ['en', 'es', 'fr', 'de', 'mul'];
const speaks = (iso: string, lang: string) =>
  COMMON.includes(lang) || !!languages.get(iso)?.has(lang);

/** Whether a string is a name at all: not a code, a number or a link. */
function clean(name: string): string {
  // "Name (province)" is typed as "Name".
  const s = name.replace(/\s*[(（][^()（）]*[)）]\s*$/, '').trim();
  const junk =
    !/\p{L}/u.test(s) ||
    /https?:|www\.|[<>@_=|\t]|\d{4}|^[A-Z]{2}[- ][A-Z0-9]{1,3}$/.test(s) ||
    s.length > 60 ||
    /^[a-z]$/i.test(s);
  return junk ? '' : s;
}
const addName = (city: City, name: string | undefined) => {
  const s = clean(name ?? '');
  if (s) city.alts.add(s);
};

// --- GeoNames

const cities = new Map<string, City>();
/** Historic, abandoned and destroyed places. */
const gone = new Set<string>();
for (const r of await unzipped('cities500')) {
  if (['PPLH', 'PPLQ', 'PPLW', 'PPLCH'].includes(r[7]!)) {
    gone.add(r[0]!);
    continue;
  }
  const city: City = {
    id: Number(r[0]),
    name: r[1]!,
    lat: coord(+r[4]!),
    lon: coord(+r[5]!),
    pop: Number(r[14]),
    iso: r[8]!,
    admin1: r[10]!,
    cc: eu(r[8]!),
    capital: r[7] === 'PPLC' || r[7] === 'PPLA',
    alts: new Set(),
  };
  addName(city, r[1]);
  addName(city, r[2]);
  cities.set(r[0]!, city);
}
console.log(`cities500: ${cities.size} places, ${gone.size} historic or abandoned dropped`);

// alternateNamesV2 is too big for one string, so it is read as a stream.
// Columns: id, geonameid, isolanguage, name, preferred, short, colloquial, historic
const english = new Map<string, string>();
function alternate(line: string) {
  const [, geonameid, lang, name, preferred, , colloquial, historic] = line.split('\t');
  const city = cities.get(geonameid!);
  if (!city) return;
  // Language codes also mark links, airport codes and postcodes; those never match.
  // Untagged names are mostly spellings and native scripts.
  if (lang !== '' && lang !== 'abbr' && !speaks(city.iso, lang!.split('-')[0]!)) return;
  if (lang === 'en' && preferred === '1' && colloquial !== '1' && historic !== '1')
    english.set(geonameid!, name!);
  addName(city, name);
}
{
  const zip = await download(`${BASE}alternateNamesV2.zip`);
  const decoder = new TextDecoder();
  let rest = '';
  let done = false;
  const unzip = new Unzip((file) => {
    if (file.name !== 'alternateNamesV2.txt') return;
    file.ondata = (error, chunk, final) => {
      if (error) throw error;
      const lines = (rest + decoder.decode(chunk, { stream: !final })).split('\n');
      rest = final ? '' : lines.pop()!;
      lines.forEach(alternate);
      done ||= final;
    };
    file.start();
  });
  unzip.register(UnzipInflate);
  const fd = openSync(zip, 'r');
  const buffer = Buffer.alloc(1 << 20);
  for (let n; (n = readSync(fd, buffer)); ) unzip.push(new Uint8Array(buffer.subarray(0, n)));
  closeSync(fd);
  assert(done, 'alternateNamesV2 was not read to the end');
}
for (const [id, name] of english) cities.get(id)!.name = name;

// --- Wikidata

type Item = { q: string; lat: number; lon: number; sitelinks: number };
const point = (wkt: string) => {
  const m = /^POINT\(([-\d.]+) ([-\d.]+)\)$/i.exec(wkt);
  return m ? { lon: coord(+m[1]!), lat: coord(+m[2]!) } : null;
};
const literals = (ids: string[]) => ids.map((id) => `"${id}"`);
const items = (qs: string[]) => qs.map((q) => `wd:${q}`);

const items_of = async (classes: string[]) => {
  const found = new Set<string>();
  await sparql(
    `SELECT DISTINCT ?i WHERE { VALUES ?k { ${items(classes).join(' ')} } ?i wdt:P31/wdt:P279* ?k . } ORDER BY ?i`,
    ([i]) => found.add(i!.v),
  );
  return found;
};
const direct = async (classes: string[]) => {
  const found = new Set<string>();
  await sparql(
    `SELECT DISTINCT ?i WHERE { VALUES ?k { ${items(classes).join(' ')} } ?i wdt:P31 ?k . } ORDER BY ?i`,
    ([i]) => found.add(i!.v),
  );
  return found;
};
const cityOrTown = await direct(CITY_OR_TOWN);
const agglomerations = await items_of(AGGLOMERATIONS);
const areas = await direct(AREAS);
// Wikidata files towns cut by a border under conurbations (Baarle).
const borderTowns = await direct(['Q902814', 'Q67123843']);
const notACity = (q: string) =>
  (agglomerations.has(q) && !borderTowns.has(q)) || (areas.has(q) && !cityOrTown.has(q));

// Items with the GeoNames ID of a city: the one nearest to it counts.
const matched = new Map<string, { q: string; at: { lat: number; lon: number } | null }>();
await batched(
  literals([...cities.keys()]),
  10_000,
  (list) =>
    `SELECT ?g ?i ?c WHERE { VALUES ?g { ${list} } ?i wdt:P1566 ?g . OPTIONAL { ?i wdt:P625 ?c } } ORDER BY ?g ?i ?c`,
  ([g, i, c]) => {
    if (agglomerations.has(i!.v) && !cityOrTown.has(i!.v)) return;
    const at = c ? point(c.v) : null;
    const city = cities.get(g!.v)!;
    const best = matched.get(g!.v);
    if (!best || (at && (!best.at || km(city, at) < km(city, best.at))))
      matched.set(g!.v, { q: i!.v, at });
  },
);
console.log(`wikidata: ${matched.size} places matched by GeoNames ID`);

// Ghost town, abandoned, former, destroyed, lost, depopulated and submerged places.
const abandoned = await items_of([
  'Q74047',
  'Q350895',
  'Q22674925',
  'Q14616455',
  'Q2974842',
  'Q12232785',
  'Q20616831',
  'Q21507948',
  'Q22674930',
]);
// Ancient cities and archaeological sites: not worth adding.
const ruins = await items_of(['Q15661340', 'Q839954']);

let dropped = 0;
for (const [id, { q }] of matched) {
  const city = cities.get(id)!;
  if (city.pop || city.capital || !abandoned.has(q)) continue;
  cities.delete(id);
  matched.delete(id);
  gone.add(id);
  dropped++;
}
console.log(`${dropped} empty places dropped as abandoned by Wikidata`);

// Famous settlements that no GeoNames ID ties to a city.
const taken = new Set([...matched.values()].map((m) => m.q));
const candidates = new Map<string, Item>();
await sparql(
  `SELECT ?i ?s ?c WHERE { { SELECT DISTINCT ?i WHERE { ?i wdt:P31/wdt:P279* wd:Q486972 } } ?i wikibase:sitelinks ?s . FILTER(?s >= 8) ?i wdt:P625 ?c . } ORDER BY ?i ?c`,
  ([i, s, c]) => {
    const at = point(c!.v);
    const q = i!.v;
    if (!at || +s!.v < FAMOUS || taken.has(q) || notACity(q) || candidates.has(q))
      return;
    candidates.set(q, { q, sitelinks: +s!.v, ...at });
  },
);
await batched(
  items([...candidates.keys()]),
  10_000,
  (list) => `SELECT ?i WHERE { VALUES ?i { ${list} } ?i wdt:P576 ?d . }`,
  ([i]) => candidates.delete(i!.v),
);
const facts = new Map<string, { g: string[]; iso: string; pop: number }>();
for (const q of candidates.keys()) facts.set(q, { g: [], iso: '', pop: 0 });
const candidateList = items([...candidates.keys()].sort());
const fact = (property: string, take: (f: { g: string[]; iso: string; pop: number }, v: string) => void) =>
  batched(
    candidateList,
    10_000,
    (list) => `SELECT ?i ?v WHERE { VALUES ?i { ${list} } ?i ${property} ?v . } ORDER BY ?i ?v`,
    ([i, v]) => take(facts.get(i!.v)!, v!.v),
  );
await fact('wdt:P1566', (f, v) => f.g.push(v));
// Only codes in use: an item may still name the Soviet Union.
await fact('wdt:P17/wdt:P297', (f, v) => (f.iso ||= languages.has(v) ? v : ''));
await fact('wdt:P1082', (f, v) => (f.pop = Math.max(f.pop, Math.round(+v) || 0)));

// Capitals of countries and of their first-level divisions.
type Capital = { q: string; lat: number; lon: number; iso: string; national: boolean };
const capitals = new Map<string, Capital>();
const capital = (national: boolean) => ([i, c, cc]: Value[]) => {
  const at = point(c!.v);
  if (at && languages.has(cc!.v) && !capitals.has(i!.v))
    capitals.set(i!.v, { q: i!.v, iso: cc!.v, national, ...at });
};
await sparql(
  'SELECT ?i ?c ?cc WHERE { ?s wdt:P31 wd:Q3624078 ; wdt:P297 ?cc ; wdt:P36 ?i . FILTER NOT EXISTS { ?s wdt:P576 ?end } ?i wdt:P625 ?c } ORDER BY ?i ?c ?cc',
  capital(true),
);
await sparql(
  'SELECT ?i ?c ?cc WHERE { { SELECT DISTINCT ?i ?cc WHERE { ?k wdt:P279* wd:Q10864048 . ?s wdt:P31 ?k ; wdt:P36 ?i ; wdt:P17/wdt:P297 ?cc . FILTER NOT EXISTS { ?s wdt:P576 ?end } ?i wdt:P31/wdt:P279* wd:Q486972 } } ?i wdt:P625 ?c } ORDER BY ?i ?c ?cc',
  capital(false),
);
console.log(`wikidata: ${capitals.size} capitals`);

// An "ancient" or "lost" city that is also a city with people is a living one
// (Cologne is a "Roman city").
const revived: string[] = [];
for (const q of candidates.keys()) {
  if (!ruins.has(q) && !abandoned.has(q)) continue;
  if (cityOrTown.has(q) && facts.get(q)!.pop >= 1000) revived.push(q);
  else candidates.delete(q);
}

// Labels and aliases of both kinds, in the languages any country needs.
const wantedLanguages = [
  ...new Set([...COMMON, ...[...languages.values()].flatMap((s) => [...s])]),
]
  .filter((l) => /^[a-z]{2,3}$/.test(l))
  .sort();
const labels = new Map<string, Value[]>();
const fetchLabels = (qs: string[]) =>
  batched(
    items(qs.sort()),
    2000,
    (list) =>
      `SELECT ?i ?n WHERE { hint:Query hint:optimizer "None" . VALUES ?i { ${list} } ?i rdfs:label|skos:altLabel ?n FILTER(LANG(?n) IN (${wantedLanguages.map((l) => `"${l}"`).join(', ')})) }`,
    ([i, n]) => {
      if (!labels.get(i!.v)?.push(n!)) labels.set(i!.v, [n!]);
    },
  );
// The revived apart, so that the cached batches of the rest stay as they are.
const late = new Set(revived);
await fetchLabels([...new Set([...taken, ...candidates.keys(), ...capitals.keys()])].filter((q) => !late.has(q)));
await fetchLabels(revived);
// An item's own label, to call a new city by: the list above mixes in aliases,
// and the shortest of those is no name ("K1" for Katlehong).
const own = new Map<string, string>();
await batched(
  items([...new Set([...candidates.keys(), ...capitals.keys()])].sort()),
  10_000,
  (list) =>
    `SELECT ?i ?n WHERE { VALUES ?i { ${list} } ?i rdfs:label ?n FILTER(LANG(?n) IN ("en", "mul")) } ORDER BY ?i ?n`,
  ([i, n]) => {
    if (n!.lang === 'en' || !own.has(i!.v)) own.set(i!.v, clean(n!.v));
  },
);
function label(city: City, q: string, iso = city.iso) {
  (city.qs ??= new Set()).add(q);
  for (const n of (labels.get(q) ?? []).sort((a, b) => compare(a.v, b.v)))
    if (speaks(iso, n.lang)) addName(city, n.v);
}
for (const [id, { q }] of matched) label(cities.get(id)!, q);

// --- Coordinates: Wikidata as a second source, Natural Earth to settle it.

const places: any[] = (await geojson('ne_10m_populated_places')).features.map(
  (f: any) => f.properties,
);
const neNames = (p: any): string[] =>
  [p.NAME, p.NAMEASCII, p.NAME_EN, ...String(p.NAMEALT ?? '').split('|')].filter(Boolean);
const keysOf = (names: Iterable<string>) => new Set([...names].map(normalize).filter(Boolean));
const grid = new Grid<City>();
for (const city of cities.values()) grid.add(city);
/** How far from its point a city may be and still be the same one. */
const reach = (pop: number) => (pop >= 1_000_000 ? 50 : 25);
/** The nearest city within `radius` km that shares a name. */
function named(at: { lat: number; lon: number }, names: Iterable<string>, radius: number) {
  const keys = keysOf(names);
  return grid.near(at, radius).find((c) => [c.name, ...c.alts].some((n) => keys.has(normalize(n))));
}

const settled = new Map<City, { lat: number; lon: number }>();
const neAt = new Map<City, any>();
for (const p of places) {
  const city = cities.get(String(p.GEONAMEID));
  if (city) neAt.set(city, p);
}
const coords: (string | number)[][] = [];
/** Whether a place of the city's own region is among the nearest to a point. */
const among = (city: City, at: { lat: number; lon: number }) =>
  grid
    .near(at, 50)
    .filter((c) => c !== city)
    .slice(0, 5)
    .some((c) => c.iso === city.iso && c.admin1 === city.admin1);
for (const [id, { at }] of matched) {
  const city = cities.get(id)!;
  if (!at || km(city, at) <= 25) continue;
  const p = neAt.get(city);
  const third = p && { lat: p.LATITUDE, lon: p.LONGITUDE };
  let move = false;
  let how: string;
  if (third && km(third, city) <= 25) how = 'GeoNames kept: Natural Earth agrees';
  else if (third && km(third, at) <= 25) {
    how = 'moved to Wikidata: Natural Earth agrees';
    move = true;
  } else {
    const own = among(city, city);
    const other = among(city, at);
    move = !own && other;
    how = move
      ? "moved to Wikidata: only its point is in the city's region"
      : own && other
        ? 'GeoNames kept: both points are in its region'
        : own
          ? "GeoNames kept: only its point is in the city's region"
          : 'GeoNames kept: neither point has neighbours of its region';
  }
  if (move) settled.set(city, at);
  coords.push([id, city.name, city.cc, city.lat, city.lon, at.lat, at.lon, Math.round(km(city, at)), how]);
}
for (const [city, at] of settled) Object.assign(city, at);
if (settled.size) {
  grid.cells.clear();
  for (const city of cities.values()) grid.add(city);
}

// An item may carry the GeoNames ID of a namesake or neighbour far away: the
// city at its own point takes its names too.
for (const [id, { q, at }] of matched) {
  const city = cities.get(id)!;
  if (!at || km(city, at) <= reach(city.pop)) continue;
  const here = named(at, [city.name, ...city.alts], 10);
  if (here && here !== city) label(here, q);
}

/** A city added from elsewhere gets the region of its neighbours. */
const admin1 = (at: { lat: number; lon: number }, iso: string) =>
  grid.near(at, 50).find((c) => c.iso === iso && typeof c.id === 'number')?.admin1 ?? '';

// --- Gaps from Wikidata

const ne = countries(await geojson('ne_10m_admin_0_countries_deu'), (p) => {
  const a3 = p.ISO_A3_EH !== '-99' ? p.ISO_A3_EH : p.ADM0_A3;
  const id = a3 === 'GRC' ? 'EL' : p.ISO_A2_EH;
  return /^[A-Z]{2}$/.test(id) ? id : null;
});
const byItem = new Map<string, City>();
for (const [id, { q }] of matched) byItem.set(q, cities.get(id)!);
const added: City[] = [];
let joined = 0;
for (const item of [...candidates.values()].sort(
  (a, b) => b.sitelinks - a.sitelinks || compare(a.q, b.q),
)) {
  const f = facts.get(item.q)!;
  if (f.g.some((g) => gone.has(g))) continue;
  const all = (labels.get(item.q) ?? []).sort((a, b) => compare(a.v, b.v));
  const main = (lang: string) =>
    // The label sorts among the aliases, so take the shortest: the plain name.
    all
      .filter((n) => n.lang === lang && clean(n.v))
      .sort((a, b) => a.v.length - b.v.length)[0]?.v;
  const iso = f.iso || Object.entries({ EL: 'GR' }).find(([k]) => k === ne.at(item))?.[1] || ne.at(item);
  if (!iso) continue;
  const native = [...(languages.get(iso) ?? [])].map(main).find(Boolean);
  const name = own.get(item.q) || main('en') || main('mul') || native;
  if (!name) continue;
  // Its GeoNames ID may point to another place altogether: then only one of
  // the same name counts from afar.
  const linked = f.g.map((g) => cities.get(g)).find(Boolean);
  const keys = keysOf(all.map((n) => n.v));
  const same =
    (linked && km(linked, item) <= reach(linked.pop) ? linked : undefined) ??
    named(
      item,
      all.map((n) => n.v),
      10,
    ) ??
    (linked && [...keysOf([linked.name, ...linked.alts])].some((k) => keys.has(k)) ? linked : undefined);
  if (same) {
    label(same, item.q);
    byItem.set(item.q, same);
    joined++;
    continue;
  }
  // "Zhongli District" is typed, and shown, as "Zhongli".
  const plain = name.replace(/ district$/i, '');
  const city: City = {
    id: item.q,
    name: keys.has(normalize(plain)) ? plain : name,
    lat: item.lat,
    lon: item.lon,
    pop: f.pop,
    iso,
    admin1: admin1(item, iso),
    cc: eu(iso),
    capital: false,
    alts: new Set([name]),
  };
  label(city, item.q);
  byItem.set(item.q, city);
  grid.add(city);
  added.push(city);
}
console.log(`wikidata: ${added.length} settlements added, ${joined} joined by name and distance`);

// --- Natural Earth populated places, all of them

let neAdded = 0;
for (const p of places.sort((a, b) => a.NE_ID - b.NE_ID)) {
  const at = { lat: coord(p.LATITUDE), lon: coord(p.LONGITUDE) };
  const byId = cities.get(String(p.GEONAMEID)) ?? byItem.get(p.WIKIDATAID);
  let city = byId && km(byId, at) <= reach(byId.pop) ? byId : named(at, neNames(p), 25);
  if (!city) {
    const iso = /^[A-Z]{2}$/.test(p.ISO_A2) ? p.ISO_A2 : ne.at(at) === 'EL' ? 'GR' : ne.at(at);
    const q = /^Q\d+$/.test(p.WIKIDATAID) && !byItem.has(p.WIKIDATAID) ? p.WIKIDATAID : null;
    city = {
      id: q ?? `NE${p.NE_ID}`,
      name: p.NAME_EN || p.NAME,
      ...at,
      pop: Math.max(0, p.POP_MAX),
      iso: iso ?? '',
      admin1: admin1(at, iso),
      cc: eu(iso ?? ''),
      capital: false,
      alts: new Set(),
    };
    grid.add(city);
    added.push(city);
    neAdded++;
  }
  city.capital ||= /capital/i.test(p.FEATURECLA);
  addName(city, city.name);
  neNames(p).forEach((n) => addName(city, n));
}
console.log(`Natural Earth: ${places.length} places, ${neAdded} were missing`);

// --- Capitals: every one is there, under its names

let capitalsAdded = 0;
for (const c of [...capitals.values()].sort((a, b) => compare(a.q, b.q))) {
  const all = (labels.get(c.q) ?? []).sort((a, b) => compare(a.v, b.v));
  const has = byItem.get(c.q);
  let city =
    has && km(has, c) <= reach(has.pop)
      ? has
      : named(c, all.map((n) => n.v), 25);
  if (!city) {
    const name =
      own.get(c.q) ||
      ['en', 'mul', ...(languages.get(c.iso) ?? [])]
        .map((l) => all.find((n) => n.lang === l && clean(n.v))?.v)
        .find(Boolean);
    if (!name) continue;
    city = {
      id: byItem.has(c.q) ? `C${c.q}` : c.q,
      name: clean(name),
      lat: c.lat,
      lon: c.lon,
      pop: 0,
      iso: c.iso,
      admin1: admin1(c, c.iso),
      cc: eu(c.iso),
      capital: true,
      alts: new Set(),
    };
    grid.add(city);
    added.push(city);
    capitalsAdded++;
    if (has) console.log(`  capital apart from its GeoNames place: ${city.name} ${c.iso} ${Math.round(km(has, c))} km`);
  }
  city.capital = true;
  city.national ||= c.national;
  label(city, c.q);
  // The capital's country may not be the place's own (Laayoune).
  label(city, c.q, c.iso);
}
console.log(`capitals: ${capitalsAdded} were missing`);

// A Natural Earth row brings an item no one has asked about (Yurga, which
// GeoNames calls historic).
const unlabelled = new Map(
  added.filter((c) => /^Q/.test(String(c.id)) && !c.qs).map((c) => [String(c.id), c]),
);
await fetchLabels([...unlabelled.keys()]);
for (const [q, city] of unlabelled) label(city, q);

// --- Country codes: the German point of view

const DEPENDENCIES: Record<string, string> = {
  FR: 'GF RE GP MQ YT PF NC PM WF BL MF TF',
  CN: 'HK MO',
  US: 'PR GU VI AS MP UM',
  NL: 'BQ AW CW SX',
  NO: 'SJ BV',
  GB: 'GI BM KY VG TC MS AI FK SH IO PN GS JE GG IM',
  DK: 'GL FO',
  FI: 'AX',
  AU: 'CX CC NF HM',
  NZ: 'CK NU TK',
};
let all = [...cities.values(), ...added];
const changes: string[] = [];
const changed = new Map<string, number>();
for (const city of all) {
  const polygon = ne.at(city);
  const own = city.cc;
  if (!polygon || polygon === own) continue;
  if (own && DEPENDENCIES[polygon]?.split(' ').includes(city.iso)) continue;
  if (own && ne.within(city, own, 5)) continue;
  city.cc = polygon;
  changes.push(`${city.name} ${own}>${polygon}`);
  changed.set(`${own}>${polygon}`, (changed.get(`${own}>${polygon}`) ?? 0) + 1);
}
console.log(
  `country codes changed: ${changes.length}; ` +
    [...changed]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([k, n]) => `${k} ${n}`)
      .join(', '),
);
all = all.filter((c) => c.cc);

// --- Duplicates: the same name in one country, under 10 km apart

const order = (a: City, b: City) => b.pop - a.pop || compare(String(a.id), String(b.id));
const routeIds = new Set<City['id']>(
  JSON.parse(readFileSync(`${root}src/data/routes.json`, 'utf8')).flatMap((r: any) => [
    r.from.id,
    r.to.id,
    ...r.path,
    ...(r.fewest ?? []),
  ]),
);
const groups = Map.groupBy(all.sort(order), (c) => `${c.cc}|${normalize(c.name)}`);
all = [...groups.values()].flatMap((group) => {
  const kept: City[] = [];
  for (const city of group) {
    const twin = kept.find((k) => km(k, city) < 10);
    if (!twin || routeIds.has(city.id)) kept.push(city);
    else {
      city.alts.forEach((n) => twin.alts.add(n));
      twin.capital ||= city.capital;
      twin.national ||= city.national;
      city.qs?.forEach((q) => (twin.qs ??= new Set()).add(q));
    }
  }
  return kept;
});
console.log(`duplicates merged: ${[...groups.values()].flat().length - all.length}`);

// --- Overrides

type Override = {
  action: 'add' | 'remove' | 'rename' | 'names' | 'move';
  id: number | string;
  was?: string;
  name?: string;
  names?: string[];
  cc?: string;
  lat?: number;
  lon?: number;
  population?: number;
  reason: string;
};
const byId = new Map(all.map((c) => [c.id, c]));
const overrides: Override[] = parse(readFileSync(`${root}pipeline/overrides.yaml`, 'utf8')) ?? [];
for (const o of overrides) {
  const fail = (why: string) => `override ${o.action} ${o.id}: ${why}`;
  assert(o.reason, fail('no reason'));
  if (o.action === 'add') {
    const twin = all.find(
      (c) => c.id === o.id || (normalize(c.name) === normalize(o.name!) && km(c, o as any) < 10),
    );
    assert(!twin, fail(`already there as ${twin?.id}`));
    const city: City = {
      id: o.id,
      name: o.name!,
      lat: o.lat!,
      lon: o.lon!,
      pop: o.population ?? 0,
      iso: o.cc!,
      admin1: admin1(o as any, o.cc!),
      cc: eu(o.cc!),
      capital: false,
      alts: new Set(o.names),
    };
    byId.set(city.id, city);
    all.push(city);
    continue;
  }
  const city = byId.get(o.id);
  assert(city && city.name === o.was, fail(`no city called ${o.was}`));
  if (o.action === 'remove') {
    byId.delete(o.id);
    all.splice(all.indexOf(city), 1);
  } else if (o.action === 'rename') {
    assert(o.name && o.name !== city.name, fail('nothing to rename'));
    city.alts.add(city.name);
    city.name = o.name;
  } else if (o.action === 'names') {
    const known = keysOf([city.name, ...city.alts]);
    assert(
      o.names?.some((n) => !known.has(normalize(n))),
      fail('nothing to add'),
    );
    o.names.forEach((n) => city.alts.add(n));
  } else {
    assert.equal(o.action, 'move', fail('unknown action'));
    assert(km(city, o as any) > 1, fail('already there'));
    city.lat = o.lat!;
    city.lon = o.lon!;
    const line = coords.find((r) => r[0] === String(o.id));
    if (line) line[8] = 'override';
  }
}
console.log(`overrides applied: ${overrides.length}`);

// --- Every language for the big cities and the national capitals

const big = new Map<string, City>();
for (const c of all)
  if (c.national || c.pop >= ALL_LANGUAGES_POPULATION)
    for (const q of c.qs ?? []) big.set(q, c);
const every: [string, string][] = [];
await batched(
  items([...big.keys()].sort()),
  200,
  (list) => `SELECT ?i ?n WHERE { VALUES ?i { ${list} } ?i rdfs:label ?n }`,
  ([i, n]) => every.push([i!.v, n!.v]),
);
for (const [q, name] of every.sort((a, b) => compare(a.join(), b.join()))) addName(big.get(q)!, name);
console.log(`every language: ${big.size} items, ${every.length} labels`);
for (const id of routeIds) assert(byId.has(id), `route city ${id} is gone`);

writeFileSync(
  `${cache}coords.tsv`,
  ['id\tname\tcc\tlat\tlon\twd_lat\twd_lon\tkm\tresolution', ...coords.map((r) => r.join('\t'))].join('\n') + '\n',
);
console.log(
  `coordinates over 25 km apart: ${coords.length}; ` +
    [...Map.groupBy(coords, (r) => r[8] as string)].map(([how, l]) => `${how}: ${l.length}`).join(', '),
);

// --- Output

all.sort(order);
const labelCount = new Map<string, number>();
for (const c of all) {
  const key = `${c.name}|${c.cc}`;
  labelCount.set(key, (labelCount.get(key) ?? 0) + 1);
}
type Row = [City['id'], string, string, string, number, number, number, string[]];
const entries = all.map((c) => {
  const nameKey = normalize(c.name);
  const seen = new Set(['', nameKey]);
  const alts: [string, string][] = [];
  for (const alt of c.alts) {
    const key = normalize(alt);
    if (!seen.has(key) && seen.add(key)) alts.push([key, alt]);
  }
  const region =
    labelCount.get(`${c.name}|${c.cc}`)! > 1 ? (regions.get(`${c.iso}.${c.admin1}`) ?? '') : '';
  const row: Row = [c.id, c.name, c.cc, region, c.lat, c.lon, c.pop, alts.map((a) => a[1])];
  return { row, nameKey, alts, core: c.pop >= CORE_POPULATION || c.capital || routeIds.has(c.id) };
});

const dir = `${root}public/${CITY_DIR}`;
rmSync(dir, { recursive: true, force: true });
rmSync(`${root}public/data/cities.json`, { force: true });
mkdirSync(dir, { recursive: true });
const sizes = new Map<string, { raw: number; gzip: number }>();
function write(file: string, data: unknown) {
  const json = JSON.stringify(data);
  writeFileSync(dir + file, json);
  sizes.set(file, { raw: Buffer.byteLength(json), gzip: gzipSync(json).length });
}
// Downloaded before anything is typed, so other scripts only for the biggest; the
// shards, fetched as typed, have every name.
const LATIN = /^[\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]*$/u;
write(
  'core.json',
  entries
    .filter((e) => e.core)
    .map(({ row }) =>
      row[6] >= 1_000_000 ? row : [...row.slice(0, 7), row[7].filter((n) => LATIN.test(n))],
    ),
);

// A key of a row, by the row's place in `entries`, which is by population.
type Key = { i: number; key: string; chars: string[] };
const keys: Key[] = entries.flatMap((e, i) =>
  [e.nameKey, ...e.alts.map((a) => a[0])]
    .filter(Boolean)
    .map((key) => ({ i, key, chars: [...key] })),
);
const files = new Map<string, Set<number>>();
function shard(list: Key[], length: number) {
  for (const [prefix, group] of Map.groupBy(list, (k) => k.chars.slice(0, length).join(''))) {
    let own = group;
    if (length < MAX_PREFIX && new Set(group.map((k) => k.i)).size > SHARD_ROWS) {
      own = group.filter((k) => k.key === prefix);
      shard(
        group.filter((k) => k.key !== prefix),
        length + 1,
      );
    }
    if (!own.length) continue;
    const rows = new Map<number, Set<string>>();
    for (const { i, key } of own)
      if (!rows.get(i)?.add(key)) rows.set(i, new Set([key]));
    files.set(prefix, new Set(rows.keys()));
    write(
      shardFile(prefix),
      [...rows]
        .sort((a, b) => a[0] - b[0])
        .map(([i, mine]) => {
          const { row, alts } = entries[i]!;
          return [...row.slice(0, 7), alts.filter((a) => mine.has(a[0])).map((a) => a[1])];
        }),
    );
  }
}
shard(keys, 1);
const prefixes = [...files.keys()].sort(compare);
write('index.json', prefixes);

// Every city must be found by every one of its names.
const set = new Set(prefixes);
for (const { i, key } of keys)
  assert(files.get(shardFor(key, set)!)?.has(i), `${entries[i]!.row[1]}: "${key}" is not in its file`);
assert.equal(new Set(prefixes.map(shardFile).map((f) => f.toLowerCase())).size, prefixes.length);

const total = [...sizes.values()].reduce(
  (a, b) => ({ raw: a.raw + b.raw, gzip: a.gzip + b.gzip }),
  { raw: 0, gzip: 0 },
);
const shardSizes = prefixes.map((p) => sizes.get(shardFile(p))!.gzip).sort((a, b) => a - b);
console.log(
  `rows ${entries.length} (core ${entries.filter((e) => e.core).length}), names ${keys.length}, ` +
    `files ${sizes.size}, raw ${total.raw}, gzip ${total.gzip}, core raw ${sizes.get('core.json')!.raw} ` +
    `gzip ${sizes.get('core.json')!.gzip}, shard gzip max ${shardSizes.at(-1)} ` +
    `p95 ${shardSizes[Math.floor(shardSizes.length * 0.95)]}`,
);
