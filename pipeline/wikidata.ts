// Wikidata, every answer cached on disk. Whole-dump searches go to QLever (a
// mirror with seconds of query time an hour to spend), batches of known items to
// Wikidata's own query service.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { AGENT, cache } from './download.ts';

const QLEVER = 'https://qlever.dev/api/wikidata';
const WDQS = 'https://query.wikidata.org/sparql';
const PREFIXES = [
  'wd: <http://www.wikidata.org/entity/>',
  'wdt: <http://www.wikidata.org/prop/direct/>',
  'wikibase: <http://wikiba.se/ontology#>',
  'rdfs: <http://www.w3.org/2000/01/rdf-schema#>',
  'skos: <http://www.w3.org/2004/02/skos/core#>',
]
  .map((p) => `PREFIX ${p}`)
  .join(' ');

async function answer(query: string, endpoint: string): Promise<string> {
  const body = `${PREFIXES} ${query}`;
  const path = `${cache}wd/${createHash('sha1').update(body).digest('hex')}.tsv.gz`;
  if (existsSync(path)) return gunzipSync(readFileSync(path)).toString();
  for (let attempt = 1; ; attempt++) {
    let wait = attempt * 5000;
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'User-Agent': AGENT,
          Accept: 'text/tab-separated-values',
          'Content-Type': 'application/sparql-query',
        },
        body,
        signal: AbortSignal.timeout(300_000),
      });
      if (!res.ok) {
        const why = await res.text();
        // Each client has so many seconds of query time a minute.
        const after = res.headers.get('retry-after') ?? /retry in (\d+)s/.exec(why)?.[1];
        wait = 1000 * (Number(after ?? attempt * 15) + 1);
        throw new Error(`${res.status} ${why.slice(0, 300)}`);
      }
      const text = await res.text();
      // A query over time still answers 200: half a table, then a Java trace.
      if (text.includes('SPARQL-QUERY:')) throw new Error('answer cut short');
      mkdirSync(`${cache}wd`, { recursive: true });
      writeFileSync(`${path}.part`, gzipSync(text));
      renameSync(`${path}.part`, path);
      return text;
    } catch (error) {
      if (attempt === 8) throw error;
      await new Promise((done) => setTimeout(done, wait));
    }
  }
}

export type Value = { v: string; lang: string };

/** A cell of the TSV: an item's "Q1", or a literal's text and language. */
function value(cell: string): Value {
  if (cell.startsWith('<')) return { v: cell.slice(cell.lastIndexOf('/') + 1, -1), lang: '' };
  if (!cell.startsWith('"')) return { v: cell, lang: '' };
  const end = cell.lastIndexOf('"');
  const tail = cell.slice(end + 1);
  return {
    v: cell.slice(1, end).replace(/\\(["\\])/g, '$1'),
    lang: tail.startsWith('@') ? tail.slice(1) : '',
  };
}

/** Calls `row` with every result row of `query`; unbound cells are empty. */
export async function sparql(query: string, row: (cells: Value[]) => void, endpoint = QLEVER) {
  const lines = (await answer(query, endpoint)).split('\n');
  for (let i = 1; i < lines.length; i++) if (lines[i]) row(lines[i]!.split('\t').map(value));
}

/** The same query over many values, in batches. `query` gets "VALUES ?x {…}". */
export async function batched(
  values: string[],
  size: number,
  query: (list: string) => string,
  row: (cells: Value[]) => void,
) {
  for (let i = 0; i < values.length; i += size) {
    await sparql(query(values.slice(i, i + size).join(' ')), row, WDQS);
    if ((i / size) % 10 === 0) console.log(`  wikidata ${i + size}/${values.length}`);
  }
}
