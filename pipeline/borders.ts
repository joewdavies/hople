// Natural Earth, German point of view -> public/data/borders.json (object "countries")
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import mapshaper from 'mapshaper';
import { download, root } from './download.ts';

const URL =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries_deu.geojson';
const geojson = JSON.parse(readFileSync(await download(URL), 'utf8'));
// Country codes as in the kit's build-world-topo.mjs.
const features = geojson.features.flatMap(({ properties: p, geometry }: any) => {
  const a3 = p.ISO_A3_EH !== '-99' ? p.ISO_A3_EH : p.ADM0_A3;
  const id = a3 === 'GRC' ? 'EL' : p.ISO_A2_EH;
  return /^[A-Z]{2}$/.test(id) ? [{ type: 'Feature', properties: { id }, geometry }] : [];
});
// keep-shapes: small countries never simplify away.
const out = await mapshaper.applyCommands(
  '-i in.geojson name=countries -dissolve id -simplify 5% weighted keep-shapes -o out.json format=topojson id-field=id drop-table quantization=100000',
  { 'in.geojson': { type: 'FeatureCollection', features } },
);
const json = out['out.json'];
writeFileSync(`${root}public/data/borders.json`, json);
const n = JSON.parse(json.toString()).objects.countries.geometries.length;
console.log(`${n} countries, ${json.length} bytes, ${gzipSync(json).length} gzipped`);
