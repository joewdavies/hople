// Writes src/data/routes.json from PAIRS and checks it, and the city data.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { normalize } from '../src/lib/normalize.ts';
import { routeRadiusKm } from '../src/lib/radius.ts';
import { root } from './download.ts';

// [from, country, to, country]. Set CANDIDATES=a:XX>b:YY;... to try others without writing.
const PAIRS = [
  ['Lisbon', 'PT', 'Berlin', 'DE'],
  ['Santiago', 'CL', 'Houston', 'US'],
  ['Nairobi', 'KE', 'Oslo', 'NO'],
  ['Singapore', 'SG', 'Ankara', 'TR'],
  ['Tokyo', 'JP', 'Bangkok', 'TH'],
  ['London', 'GB', 'Sydney', 'AU'],
];

type Row = [number, string, string, string, number, number, number, string[]];
const rows: Row[] = JSON.parse(readFileSync(`${root}public/data/cities/core.json`, 'utf8'));
// The cities the game's best score knows (WELL_KNOWN in src/lib/rules.ts).
const known = rows.filter((r) => r[6] >= 300_000);

const rad = Math.PI / 180;
function km(a: Row, b: Row) {
  const h =
    Math.sin(((b[4] - a[4]) * rad) / 2) ** 2 +
    Math.cos(a[4] * rad) * Math.cos(b[4] * rad) * Math.sin(((b[5] - a[5]) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// Rows are sorted by population, so the first match is the biggest; a city shown
// by that name comes before one that merely also has it.
const find = (name: string, cc: string) => {
  const want = normalize(name);
  const there = rows.filter((r) => r[2] === cc);
  const row =
    there.find((r) => normalize(r[1]) === want) ??
    there.find((r) => r[7].some((n) => normalize(n) === want));
  assert(row, `no city ${name}, ${cc}`);
  return row;
};

// Cities most geography fans know: capitals and world-famous cities.
const FAMOUS = [
  'Lisbon:PT Porto:PT Madrid:ES Barcelona:ES Seville:ES Valencia:ES Paris:FR Marseille:FR Lyon:FR London:GB Manchester:GB Dublin:IE',
  'Brussels:BE Amsterdam:NL Berlin:DE Hamburg:DE Munich:DE Frankfurt am Main:DE Zurich:CH Vienna:AT Prague:CZ Warsaw:PL Budapest:HU',
  'Rome:IT Milan:IT Venice:IT Naples:IT Florence:IT Palermo:IT Athens:EL Belgrade:RS Sofia:BG Bucharest:RO Copenhagen:DK Stockholm:SE',
  'Oslo:NO Helsinki:FI Moscow:RU Istanbul:TR Ankara:TR',
  'Casablanca:MA Marrakesh:MA Rabat:MA Algiers:DZ Tunis:TN Tripoli:LY Cairo:EG Alexandria:EG Dakar:SN Lagos:NG Accra:GH Addis Ababa:ET',
  'Nairobi:KE Mombasa:KE Kampala:UG Kigali:RW Dar es Salaam:TZ Lusaka:ZM Harare:ZW Luanda:AO Kinshasa:CD Johannesburg:ZA Pretoria:ZA',
  'Durban:ZA Cape Town:ZA Windhoek:NA Gaborone:BW Maputo:MZ',
  'Dubai City:AE Abu Dhabi:AE Doha:QA Riyadh:SA Jeddah:SA Mecca:SA Muscat:OM Amman:JO Jerusalem:IL Baghdad:IQ Tehran:IR',
  'Tbilisi:GE Baku:AZ Tashkent:UZ Samarkand:UZ Almaty:KZ Kabul:AF Karachi:PK Lahore:PK Islamabad:PK',
  'Delhi:IN Mumbai:IN Kolkata:IN Bengaluru:IN Chennai:IN Hyderabad:IN Kathmandu:NP Dhaka:BD Colombo:LK',
  'Bangkok:TH Chiang Mai:TH Yangon:MM Mandalay:MM Vientiane:LA Phnom Penh:KH Hanoi:VN Ho Chi Minh City:VN Da Nang:VN',
  'Kuala Lumpur:MY Singapore:SG Jakarta:ID Surabaya:ID Manila:PH',
  'Beijing:CN Shanghai:CN Guangzhou:CN Shenzhen:CN Chengdu:CN Chongqing:CN Wuhan:CN Xi’an:CN Nanjing:CN Hong Kong:HK Taipei:TW',
  'Seoul:KR Busan:KR Pyongyang:KP Tokyo:JP Osaka:JP Kyoto:JP Hiroshima:JP Fukuoka:JP Nagoya:JP Sapporo:JP',
  'Sydney:AU Melbourne:AU Brisbane:AU Perth:AU Adelaide:AU Auckland:NZ',
  'New York City:US Washington:US Boston:US Philadelphia:US Chicago:US Detroit:US Atlanta:US Miami:US New Orleans:US Houston:US Dallas:US',
  'Austin:US San Antonio:US Denver:US Phoenix:US Las Vegas:US Los Angeles:US San Diego:US San Francisco:US Portland:US Seattle:US',
  'Toronto:CA Montréal:CA Ottawa:CA Vancouver:CA Calgary:CA Mexico City:MX Guadalajara:MX Monterrey:MX Cancún:MX',
  'Havana:CU Guatemala City:GT San Salvador:SV Tegucigalpa:HN Managua:NI San José:CR Panama City:PA',
  'Bogotá:CO Medellín:CO Cali:CO Cartagena:CO Caracas:VE Quito:EC Guayaquil:EC Lima:PE Cusco:PE Arequipa:PE La Paz:BO Santa Cruz de la Sierra:BO',
  'Santiago:CL Antofagasta:CL Buenos Aires:AR Córdoba:AR Mendoza:AR Rosario:AR Montevideo:UY Asunción:PY',
  'São Paulo:BR Rio de Janeiro:BR Brasília:BR Salvador:BR Recife:BR Fortaleza:BR Manaus:BR Belo Horizonte:BR Porto Alegre:BR Curitiba:BR',
]
  .join(' ')
  .match(/[^:]+:\w\w/g)!
  .map((c) => {
    const [name, cc] = c.trim().split(':');
    return find(name!, cc!);
  })
  .sort((a, b) => b[6] - a[6]);

/** The best route the game shows: bestKnownRoute in src/lib/rules.ts. */
function shown(from: Row, to: Row, radius: number, pool = known) {
  const inside = (a: Row, b: Row) => km(a, b) <= 1.02 * radius;
  let frontier: Row[][] = [[from]];
  let rest = pool.filter((c) => c[0] !== from[0] && c[0] !== to[0]);
  while (frontier.length && !inside(from, to)) {
    const next: Row[][] = [];
    for (const path of frontier)
      rest = rest.filter((c) => {
        if (!inside(path.at(-1)!, c)) return true;
        next.push([...path, c]);
        return false;
      });
    const found = next.find((path) => inside(path.at(-1)!, to));
    if (found) return found.slice(1);
    frontier = next;
  }
  return inside(from, to) ? [] : null;
}

// Hong Kong and Macau count as China.
const country = (r: Row) => (r[2] === 'HK' || r[2] === 'MO' ? 'CN' : r[2]);

/** Cities typed on the best route, the number of best routes and their choices per step. */
function solve(from: Row, to: Row, radius: number) {
  const inside = (a: Row, b: Row) => km(a, b) <= 1.02 * radius;
  const cities = known.filter((c) => c[0] !== from[0] && c[0] !== to[0]);
  // left[id] = cities still to type from there.
  const left = new Map<number, number>();
  let layer = cities.filter((c) => inside(c, to));
  layer.forEach((c) => left.set(c[0], 0));
  for (let n = 1; layer.length; n++) {
    const next = cities.filter((c) => !left.has(c[0]) && layer.some((d) => inside(c, d)));
    next.forEach((c) => left.set(c[0], n));
    layer = next;
  }
  const first = cities.filter((c) => inside(from, c) && left.has(c[0]));
  if (inside(from, to)) return { typed: 0, routes: 1, choices: 0 };
  if (!first.length) return null;
  const typed = 1 + Math.min(...first.map((c) => left.get(c[0])!));
  // Walk every best route, step by step.
  let at = [from];
  let ways = new Map([[from[0], 1]]);
  // ahead[id] = the fewest choices on the way to that city, on the best such way.
  const ahead = new Map([[from[0], Infinity]]);
  for (let step = 1; step <= typed; step++) {
    const next = new Map<number, Row>();
    const count = new Map<number, number>();
    for (const a of at) {
      // Well-known cities in the circle that are closer to the destination.
      const here = cities.filter((c) => inside(a, c) && km(c, to) < km(a, to)).length;
      const choices = Math.min(ahead.get(a[0])!, here);
      for (const c of cities) {
        if (!inside(a, c) || left.get(c[0]) !== typed - step) continue;
        next.set(c[0], c);
        count.set(c[0], (count.get(c[0]) ?? 0) + ways.get(a[0])!);
        ahead.set(c[0], Math.max(ahead.get(c[0]) ?? 0, choices));
      }
    }
    at = [...next.values()];
    ways = count;
  }
  const choices = Math.max(...at.map((c) => ahead.get(c[0])!));
  const routes = [...ways.values()].reduce((a, b) => a + b, 0);
  return { typed, routes, choices };
}

const city = (r: Row) => ({ id: r[0], name: r[1], cc: r[2], lat: r[4], lon: r[5] });
const candidates = process.env.CANDIDATES?.split(';').map((p) =>
  p.split('>').flatMap((c) => c.split(':')),
);
const routes = (candidates ?? PAIRS).map(([a, ac, b, bc]) => {
  const from = find(a, ac);
  const to = find(b, bc);
  const best = solve(from, to, routeRadiusKm(km(from, to)));
  // Lisbon to Berlin stays by the owner's choice: only Seville and Córdoba lead out.
  const path = shown(from, to, routeRadiusKm(km(from, to))) ?? [];
  // Feasible with famous cities alone; the two routes the owner chose are exempt.
  const famous = shown(from, to, routeRadiusKm(km(from, to)), FAMOUS);
  const easy =
    a === 'Lisbon' ||
    a === 'London' ||
    (!!famous && !!best && famous.length <= Math.min(6, best.typed + 1));
  // No route that one country's cities solve: the owner found those impossible.
  const abroad =
    country(from) !== country(to) &&
    path.every((c) => 2 * path.filter((d) => country(d) === country(c)).length <= path.length);
  const ok = !!best && best.routes > 1 && (best.choices >= 3 || a === 'Lisbon') && abroad && easy;
  console.log(
    `${ok ? 'ok ' : 'BAD'} ${a}->${b} ${Math.round(km(from, to))}km ` +
      `r=${Math.round(routeRadiusKm(km(from, to)))} typed=${best?.typed ?? '-'} ` +
      `routes=${best?.routes} choices=${best?.choices} e.g. ${path.map((c) => `${c[1]} ${c[2]}`).join(', ')}` +
      ` | famous: ${famous?.map((c) => c[1]).join(', ') ?? '-'}`,
  );
  if (!candidates) assert(ok, `${a}->${b} breaks the route rules`);
  return { from: city(from), to: city(to) };
});

if (!candidates) {
  assert.equal(routes.length, 6);
  // The endpoints are fixed: the same cities as before.
  const ids = (list: typeof routes) => list.map((r) => [r.from.id, r.to.id]);
  assert.deepEqual(ids(routes), ids(JSON.parse(readFileSync(`${root}src/data/routes.json`, 'utf8'))));
  // Self-check: common names in other languages and old names resolve.
  for (const [alt, cc] of [
    ['Munich', 'DE'], ['München', 'DE'], ['Москва', 'RU'], ['NYC', 'US'],
    ['Saigon', 'VN'], ['Bombay', 'IN'], ['Lisboa', 'PT'], ['Athens', 'EL'],
  ])
    find(alt, cc);
  writeFileSync(`${root}src/data/routes.json`, `${JSON.stringify(routes, null, 2)}\n`);
}
