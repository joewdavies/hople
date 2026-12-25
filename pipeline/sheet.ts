// Draws the first routes of the schedule for the owner to judge, four to an image,
// each as tall as a phone: cache/sheet-1.png and on. Their table is printed.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { geoAzimuthalEqualArea, geoCircle, geoInterpolate, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import { routeRadiusKm } from '../src/lib/radius.ts';
import { distanceKm, shortestPath } from '../src/lib/rules.ts';
import { cache, root } from './download.ts';
import { candidates, schedule, type Known, type Route } from './generate.ts';

const COUNT = 12;
const PER_IMAGE = 4;
const [W, H] = [1080, 560];

const topology = JSON.parse(readFileSync(`${root}public/data/borders.json`, 'utf8'));
const { countries } = topology.objects;
const land = feature(topology, countries);
const lines = mesh(topology, countries, (a, b) => a !== b);

function map(r: Route, n: number) {
  const radius = routeRadiusKm(distanceKm(r.from, r.to));
  const ring = geoCircle().center([r.from.lon, r.from.lat]).radius(radius / 111.195)();
  const stops = [r.from, ...r.path, r.to];
  const points = { type: 'MultiPoint' as const, coordinates: stops.map((c) => [c.lon, c.lat]) };
  const [lon, lat] = geoInterpolate([r.from.lon, r.from.lat], [r.to.lon, r.to.lat])(0.5);
  // The game's own projection.
  const projection = geoAzimuthalEqualArea().rotate([-lon, -lat]).fitExtent(
    [[60, 110], [W - 60, H - 40]],
    { type: 'GeometryCollection', geometries: [ring, points] } as any,
  );
  projection.clipExtent([[-5, -5], [W + 5, H + 5]]);
  const path = geoPath(projection);
  const at = (c: Known) => projection([c.lon, c.lat])!;
  // Each name goes where it hits no point and no other name.
  const boxes = stops.map((c) => {
    const [x, y] = at(c);
    return [x - 11, y - 11, x + 11, y + 11];
  });
  boxes.push([0, 0, W, 72]);
  const names = stops.map((c, i) => {
    const end = i === 0 || i === stops.length - 1;
    const size = end ? 34 : 29;
    const wide = c.name.length * size * (end ? 0.66 : 0.6);
    const [x, y] = at(c);
    const spots = [
      [x + 15, y - size / 2], [x - 15 - wide, y - size / 2], [x - wide / 2, y - 16 - size], [x - wide / 2, y + 14],
      [x + 11, y - 12 - size], [x + 11, y + 10], [x - 11 - wide, y - 12 - size], [x - 11 - wide, y + 10],
    ];
    const hits = ([l, t]: number[]) =>
      boxes.filter((b) => l! < b[2]! && b[0]! < l! + wide && t! < b[3]! && b[1]! < t! + size).length +
      (l! < 6 || l! + wide > W - 6 || t! + size > H - 4 ? 5 : 0);
    const [l, t] = spots.reduce((a, b) => (hits(b) < hits(a) ? b : a)) as [number, number];
    boxes.push([l, t, l + wide, t + size]);
    return `<text x="${l}" y="${t + size * 0.8}" font-size="${size}" font-weight="${end ? 800 : 600}">${c.name}</text>`;
  });
  const way = stops.map((c) => at(c).join()).join(' ');
  return `<svg width="${W}" height="${H}">
<path d="${path(land)}" fill="#fbfaf4"/><path d="${path(lines)}" fill="none" stroke="#a9b2b5" stroke-width="1.5"/>
<path d="${path(ring)}" fill="#d9480f22" stroke="#d9480f" stroke-width="4"/>
<polyline points="${way}" fill="none" stroke="#d9480f" stroke-width="4" stroke-dasharray="2 9" stroke-linecap="round"/>
<g paint-order="stroke" stroke="#fff" stroke-width="7" stroke-linejoin="round" fill="#1d2b30">${names.join('')}</g>
${stops.map((c, i) => `<circle cx="${at(c)[0]}" cy="${at(c)[1]}" r="${i && c !== r.to ? 7 : 11}" fill="${c === r.to ? '#0b7285' : '#d9480f'}" stroke="#fff" stroke-width="3"/>`).join('')}
<rect width="${W}" height="68" fill="#1d2b30"/><text x="24" y="47" font-size="36" font-weight="700" fill="#fff">${n}. ${r.from.name} → ${r.to.name}</text>
<text x="${W - 24}" y="47" font-size="32" text-anchor="end" fill="#fff">${r.path.length} cities</text></svg>`;
}

const { good } = candidates();
const routes = schedule(good, COUNT);
mkdirSync(cache, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: (H + 12) * PER_IMAGE } });
for (let i = 0; i < COUNT; i += PER_IMAGE) {
  const maps = routes.slice(i, i + PER_IMAGE).map((r, j) => map(r, i + j + 1));
  await page.setContent(
    `<body style="margin:0;background:#1d2b30;font-family:Arial"><style>svg{display:block;background:#cfe3ea;margin-bottom:12px}</style>${maps.join('')}`,
  );
  writeFileSync(`${cache}sheet-${i / PER_IMAGE + 1}.png`, await page.screenshot());
}
await browser.close();

// The live game measures by population, so its figure can differ.
const core = JSON.parse(readFileSync(`${root}public/data/cities/core.json`, 'utf8')).map((c: any[]) => ({
  id: c[0], name: c[1], cc: c[2], lat: c[4], lon: c[5], population: c[6],
}));
for (const r of routes) {
  const km = distanceKm(r.from, r.to);
  const any = shortestPath(core.filter((c: Known) => c.population >= 300_000), r.from, r.to, routeRadiusKm(km));
  console.log(
    `${r.from.name} -> ${r.to.name} | ${Math.round(km)} km | ${r.path.length} (game now: ${any?.length ?? '-'}) | ` +
      `options ${r.options.join(' ')}, choices ${r.choices.join(' ')} | ${r.path.map((c) => `${c.name} ${c.cc}`).join(', ')}`,
  );
}
