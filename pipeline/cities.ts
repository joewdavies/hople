// GeoNames cities15000 -> public/data/cities.json
// Row: [id, name, countryCode, region, lat, lon, population, altNames[]]
import { closeSync, openSync, readFileSync, readSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { Unzip, UnzipInflate, unzipSync, strFromU8 } from 'fflate';
import { download, root } from './download.ts';

const BASE = 'https://download.geonames.org/export/dump/';
const table = (text: string) =>
  text.split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split('\t'));
const unzipped = async (name: string) =>
  table(strFromU8(unzipSync(readFileSync(await download(`${BASE}${name}.zip`)))[`${name}.txt`]));
const text = async (name: string) => table(readFileSync(await download(BASE + name), 'utf8'));

const regions = new Map((await text('admin1CodesASCII.txt')).map((r) => [r[0], r[1]]));
// Country -> its own languages, for native-script names.
const languages = new Map(
  (await text('countryInfo.txt')).map((r) => [
    r[0],
    new Set((r[15] ?? '').split(',').map((l) => l.split('-')[0])),
  ]),
);

// Sections of a city and historic, abandoned or destroyed places are left out.
const SKIP = new Set(['PPLX', 'PPLH', 'PPLQ', 'PPLW', 'PPLCH']);
const cities = new Map(
  (await unzipped('cities15000'))
    .filter((r) => !SKIP.has(r[7]))
    .map((r) => [
      r[0],
      {
        id: Number(r[0]),
        name: r[1],
        ascii: r[2],
        cc: r[8] === 'GR' ? 'EL' : r[8],
        iso: r[8],
        region: regions.get(`${r[8]}.${r[10]}`) ?? '',
        lat: +(+r[4]).toFixed(4),
        lon: +(+r[5]).toFixed(4),
        pop: Number(r[14]),
        english: '',
        alts: [] as string[],
      },
    ]),
);

// alternateNamesV2 is too big for one string, so it is read as a stream.
// Columns: id, geonameid, isolanguage, name, preferred, short, colloquial, historic
function alternate(line: string) {
  const [, geonameid, lang, name, preferred, , colloquial, historic] = line.split('\t');
  const city = cities.get(geonameid);
  if (!city) return;
  const primary = lang.split('-')[0];
  // Language codes also mark links, airport codes and postcodes; those never match.
  const wanted =
    ['en', 'es', 'fr', 'de', 'abbr'].includes(primary) || languages.get(city.iso)?.has(primary);
  if (!wanted) return;
  if (lang === 'en' && preferred === '1' && colloquial !== '1' && historic !== '1')
    city.english = name;
  city.alts.push(name);
}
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
if (!done) throw new Error('alternateNamesV2 was not read to the end');

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const rows = [...cities.values()]
  .sort((a, b) => b.pop - a.pop)
  .map((c) => {
    const name = c.english || c.name;
    const seen = new Set([fold(name)]);
    const alts = [c.name, c.ascii, ...c.alts].filter(
      (a) => a && !seen.has(fold(a)) && seen.add(fold(a)),
    );
    return [c.id, name, c.cc, c.region, c.lat, c.lon, c.pop, alts];
  });
const json = JSON.stringify(rows);
writeFileSync(`${root}public/data/cities.json`, json);
// The capitals, for the route check.
writeFileSync(
  `${root}pipeline/cache/capitals.json`,
  JSON.stringify((await unzipped('cities15000')).filter((r) => r[7] === 'PPLC').map((r) => +r[0])),
);
console.log(`${rows.length} cities, ${json.length} bytes, ${gzipSync(json).length} gzipped`);
