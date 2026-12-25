// node proof.ts: writes the fixtures of tests/unit/coverage.test.ts into
// tests/data/, then checks the built data and writes report.md and
// cache/misses.tsv. Its queries and matching are its own, not the build's.
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { gzipSync } from 'node:zlib';
import { cache, root } from './download.ts';
import {
  awkward,
  built,
  DATA,
  explained,
  fixture,
  miss,
  reason,
  type Want,
} from '../tests/data/found.ts';
import { normalize } from '../src/lib/normalize.ts';

const own = `${cache}proof/`;
const out = `${root}tests/data/`;
/** Wikipedias (sitelinks) a city or town needs to be checked: about 23k. */
const SITELINKS = 25;
const LANGS = ['en', 'es', 'fr', 'de', 'mul'];

async function cached(url: string, init: RequestInit = {}) {
  const path =
    own +
    createHash('sha1')
      .update(url + String(init.body ?? ''))
      .digest('hex');
  if (existsSync(path)) return readFileSync(path, 'utf8');
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, {
      ...init,
      headers: { 'User-Agent': 'hople-proof', ...init.headers },
      signal: AbortSignal.timeout(300_000),
    }).catch((e: Error) => e);
    if (res instanceof Response && res.ok) {
      const text = await res.text();
      mkdirSync(own, { recursive: true });
      writeFileSync(path, text);
      return text;
    }
    const why = res instanceof Response ? await res.text() : res.message;
    if (attempt === 10) throw new Error(why.slice(0, 500));
    console.log(`retry ${attempt}: ${why.slice(0, 80)}`);
    const wait = Number(/retry in (\d+)s/.exec(why)?.[1] ?? attempt * 10);
    await new Promise((done) => setTimeout(done, 1000 * (wait + 1)));
  }
}

const PREFIX = [
  'wd: <http://www.wikidata.org/entity/>',
  'wdt: <http://www.wikidata.org/prop/direct/>',
  'wikibase: <http://wikiba.se/ontology#>',
  'rdfs: <http://www.w3.org/2000/01/rdf-schema#>',
]
  .map((p) => `PREFIX ${p}`)
  .join(' ');

/** Rows of cells: an item as "Q1", a literal as its text, then "@lang". */
async function sparql(query: string) {
  const text = await cached('https://query.wikidata.org/sparql', {
    method: 'POST',
    headers: {
      Accept: 'text/tab-separated-values',
      'Content-Type': 'application/sparql-query',
    },
    body: `${PREFIX} ${query}`,
  });
  return text
    .split('\n')
    .slice(1)
    .filter(Boolean)
    .map((line) =>
      line.split('\t').map((c) => {
        if (c.startsWith('<'))
          return { v: c.slice(c.lastIndexOf('/') + 1, -1), lang: '' };
        const end = c.lastIndexOf('"');
        if (!c.startsWith('"')) return { v: c, lang: '' };
        return {
          v: c.slice(1, end).replace(/\\(["\\])/g, '$1'),
          lang: c.slice(end + 2),
        };
      }),
    );
}

type Item = { lat: number; lon: number; cc: string };

// Country -> the language codes of its official languages.
const official = new Map<string, Set<string>>();
for (const [cc, code] of await sparql(
  'SELECT ?cc ?code WHERE { ?s wdt:P297 ?cc ; wdt:P37/wdt:P424 ?code }',
))
  official.set(cc!.v, (official.get(cc!.v) ?? new Set()).add(code!.v));
const allLangs = [
  ...new Set([...LANGS, ...[...official.values()].flatMap((s) => [...s])]),
];

const values = (name: string, ids: string[]) =>
  `VALUES ?${name} { ${ids.map((q) => `wd:${q}`).join(' ')} }`;

/** A query over many items, `size` at a time: WDQS stops at 60 s. */
async function batched(
  ids: string[],
  size: number,
  query: (slice: string[]) => string,
) {
  const rows = [];
  for (let n = 0; n < ids.length; n += size)
    for (const row of await sparql(query(ids.slice(n, n + size))))
      rows.push(row);
  return rows;
}

/** The classes and all their subclasses. */
const classes = async (...roots: string[]) =>
  (
    await sparql(
      `SELECT DISTINCT ?k WHERE { hint:Query hint:optimizer "None" . ${values('r', roots)} ?k wdt:P279* ?r }`,
    )
  )
    .map(([k]) => k!.v)
    .sort();

/**
 * Writes a fixture from rows of ?i ?point ?cc. With `types`, an item is kept
 * only if one of its classes is in the set (`wanted`) or none is.
 */
async function wikidata(
  set: string,
  rows: { v: string }[][],
  types?: { set: Set<string>; wanted: boolean },
) {
  // Sorted, so that the first point of an item is always the same one.
  rows.sort((a, b) => (a.map((c) => c.v).join() < b.map((c) => c.v).join() ? -1 : 1));
  const items = new Map<string, Item>();
  for (const [i, point, cc] of rows) {
    const m = /^POINT\(([-\d.]+) ([-\d.]+)\)/i.exec(POINTS[i!.v] ?? point!.v);
    if (m && !items.has(i!.v))
      items.set(i!.v, {
        lat: +(+m[2]!).toFixed(4),
        lon: +(+m[1]!).toFixed(4),
        cc: cc?.v ?? '',
      });
  }
  if (types) {
    const hit = new Set<string>();
    for (const [i, t] of await batched(
      [...items.keys()].sort(),
      1000,
      (slice) => `SELECT ?i ?t WHERE { hint:Query hint:optimizer "None" . ${values('i', slice)} ?i wdt:P31 ?t }`,
    ))
      if (types.set.has(t!.v)) hit.add(i!.v);
    for (const id of items.keys())
      if (hit.has(id) !== types.wanted) items.delete(id);
  }
  const ids = [...items.keys()].sort();
  const names = new Map<string, Map<string, string>>();
  const labels = await batched(
    ids,
    1000,
    (slice) =>
      `SELECT ?i ?l WHERE { hint:Query hint:optimizer "None" . ${values('i', slice)} ?i rdfs:label ?l . FILTER(LANG(?l) IN (${allLangs.map((l) => `"${l}"`).join(',')})) }`,
  );
  // Sorted: the answers come in no fixed order.
  labels.sort((a, b) => (a[1]!.lang + a[1]!.v < b[1]!.lang + b[1]!.v ? -1 : 1));
  for (const [i, l] of labels) {
    const lang = l!.lang;
    if (!LANGS.includes(lang) && !official.get(items.get(i!.v)!.cc)?.has(lang))
      continue;
    const name = l!.v.replace(/\s*\(.*\)$/, '').replaceAll('|', ' ');
    const key = normalize(name);
    const mine = names.get(i!.v) ?? new Map<string, string>();
    if (key && !mine.has(key)) names.set(i!.v, mine.set(key, name));
  }
  write(
    set,
    ids.flatMap((id) => {
      const { lat, lon, cc } = items.get(id)!;
      const mine = names.get(id);
      return mine
        ? [[id, lat, lon, cc, [...mine.values()].join('|')].join('\t')]
        : [];
    }),
  );
}

function write(set: string, lines: string[]) {
  writeFileSync(`${out}${set}.tsv`, `${lines.join('\n')}\n`);
  console.log(`${set}: ${lines.length} places`);
}

/**
 * Items with two points of which the first is wrong: the right one, checked
 * against GeoNames. Lokoja's other point is 135 km north of the first.
 */
const POINTS: Record<string, string> = { Q994085: 'POINT(6.744167 7.801944)' };
const living = 'FILTER NOT EXISTS { ?s wdt:P576 ?end }';
await wikidata(
  'capitals',
  await sparql(
    `SELECT ?i ?p ?cc WHERE { ?s wdt:P31 wd:Q3624078 ; wdt:P297 ?cc ; wdt:P36 ?i . ${living} ?i wdt:P625 ?p }`,
  ),
);
// First-level divisions whose capital is a settlement, not a building.
await wikidata(
  'regional',
  await batched(
    await classes('Q10864048'),
    50,
    (slice) =>
      `SELECT ?i ?p ?cc WHERE { hint:Query hint:optimizer "None" . ${values('k', slice)} ?s wdt:P31 ?k ; wdt:P36 ?i ; wdt:P17/wdt:P297 ?cc . ${living} ?i wdt:P625 ?p }`,
  ),
  { set: new Set(await classes('Q486972')), wanted: true },
);
// Not ghost, abandoned, former, lost or ancient places, nor archaeological sites.
await wikidata(
  'wikidata',
  await batched(
    await classes('Q515', 'Q3957', 'Q7930989'),
    100,
    (slice) =>
      `SELECT ?i ?p ?cc WHERE { hint:Query hint:optimizer "None" . ${values('k', slice)} ?i wdt:P31 ?k ; wikibase:sitelinks ?n . FILTER(?n >= ${SITELINKS}) ?i wdt:P625 ?p . OPTIONAL { ?i wdt:P17/wdt:P297 ?cc } FILTER NOT EXISTS { ?i wdt:P576 ?end } }`,
  ),
  {
    set: new Set(
      await classes(
        'Q74047',
        'Q350895',
        'Q22674925',
        'Q2974842',
        'Q15661340',
        'Q839954',
      ),
    ),
    wanted: false,
  },
);

const places = JSON.parse(
  await cached(
    'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_populated_places.geojson',
  ),
).features.map((f: { properties: Record<string, string> }) => f.properties);
write(
  'places',
  places.map((p: Record<string, string>) =>
    [
      `NE${p.NE_ID}`,
      (+p.LATITUDE!).toFixed(4),
      (+p.LONGITUDE!).toFixed(4),
      p.ISO_A2,
      [...new Set([p.NAME, p.NAME_EN].filter(Boolean))].join('|'),
    ].join('\t'),
  ),
);

// --- Check the built data

if (!built()) {
  console.log('public/data/cities/ is not built yet: no report');
  process.exit();
}
const why = explained();
const report = ['# City list: proof of completeness', ''];
report.push('Written by `node pipeline/proof.ts`.', '', '## Checks', '');
report.push('| check | places | names | missed | explained | unexplained |');
report.push('| --- | --: | --: | --: | --: | --: |');
const misses = ['check\tid\tcc\tlat\tlon\tname\twhy\texplained'];
const categories = new Map<string, number>();
const sets: [string, Want[]][] = [
  ['national capitals', fixture('capitals')],
  ['regional capitals', fixture('regional')],
  ['Natural Earth places', fixture('places')],
  ['Wikidata cities and towns', fixture('wikidata')],
  ['awkward names', awkward()],
];
for (const [set, wanted] of sets) {
  let missed = 0;
  let known = 0;
  for (const w of wanted) {
    const m = miss(w);
    if (!m) continue;
    missed++;
    const reasonFor = set.startsWith('Wikidata') ? reason(why, w) : undefined;
    if (reasonFor) known++;
    const category = `${set}: ${reasonFor ?? (m.endsWith('off') ? 'name found too far away' : m)}`;
    categories.set(category, (categories.get(category) ?? 0) + 1);
    misses.push(
      [set, w.id, w.cc, w.lat, w.lon, w.name, m, reasonFor ?? ''].join('\t'),
    );
  }
  report.push(
    `| ${set} | ${new Set(wanted.map((w) => w.id)).size} | ${wanted.length} | ${missed} | ${known} | ${missed - known} |`,
  );
}
report.push('', '## Misses by category', '');
report.push(
  ...[...categories].sort((a, b) => b[1] - a[1]).map(([c, n]) => `- ${c}: ${n}`),
);
writeFileSync(`${cache}misses.tsv`, `${misses.join('\n')}\n`);

const coords = readFileSync(`${cache}coords.tsv`, 'utf8')
  .trim()
  .split('\n')
  .slice(1)
  .map((line) => line.split('\t'));
report.push('', '## Coordinates', '');
report.push(`GeoNames and Wikidata are over 25 km apart for ${coords.length} places. By resolution:`, '');
report.push(
  ...[...Map.groupBy(coords, (c) => c[8]!)]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([how, list]) => `- ${how}: ${list.length} (over 100 km: ${list.filter((c) => +c[7]! > 100).length})`),
);
report.push('', '## File sizes', '');
const files = readdirSync(DATA).map((name) => ({
  name,
  bytes: statSync(DATA + name).size,
  zipped: gzipSync(readFileSync(DATA + name)).length,
}));
const kb = (n: number) => `${Math.round(n / 1024)} kB`;
const total = (k: 'bytes' | 'zipped') => files.reduce((s, f) => s + f[k], 0);
report.push(
  `- ${files.length} files, ${kb(total('bytes'))}, ${kb(total('zipped'))} gzipped`,
);
for (const f of [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 5))
  report.push(`- ${f.name}: ${kb(f.bytes)}, ${kb(f.zipped)} gzipped`);
writeFileSync(`${root}pipeline/report.md`, `${report.join('\n')}\n`);
console.log(report.join('\n'));
