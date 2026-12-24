import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));
const cache = `${root}pipeline/cache/`;

/** Returns the path of the cached copy of `url`, downloading it the first time. */
export async function download(url: string): Promise<string> {
  const path = cache + url.split('/').pop();
  if (existsSync(path)) return path;
  mkdirSync(cache, { recursive: true });
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  writeFileSync(`${path}.part`, Buffer.from(await res.arrayBuffer()));
  renameSync(`${path}.part`, path);
  return path;
}
