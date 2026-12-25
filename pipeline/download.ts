import { createWriteStream, existsSync, mkdirSync, renameSync } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));
export const cache = `${root}pipeline/cache/`;
export const AGENT = 'hople-pipeline';

/** Returns the path of the cached copy of `url`, downloading it the first time. */
export async function download(url: string): Promise<string> {
  const path = cache + url.split('/').pop();
  if (existsSync(path)) return path;
  mkdirSync(cache, { recursive: true });
  const res = await fetch(url, { headers: { 'User-Agent': AGENT } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  await pipeline(Readable.fromWeb(res.body as any), createWriteStream(`${path}.part`));
  renameSync(`${path}.part`, path);
  return path;
}
