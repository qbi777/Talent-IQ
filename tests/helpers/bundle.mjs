import { buildSync } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const cache = new Map();

function outFile(name) {
  const dir = path.join(os.tmpdir(), 'tiq-phase7-tests');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, name);
}

export function bundleEntry(relEntry, outName) {
  if (cache.has(outName)) return cache.get(outName);
  const outfile = outFile(outName);
  buildSync({
    entryPoints: [path.join(REPO_ROOT, relEntry)],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile,
    logLevel: 'silent',
  });
  cache.set(outName, outfile);
  return outfile;
}

export function bundleStdin(contents, outName) {
  if (cache.has(outName)) return cache.get(outName);
  const outfile = outFile(outName);
  buildSync({
    stdin: { contents, resolveDir: REPO_ROOT, loader: 'ts' },
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile,
    logLevel: 'silent',
  });
  cache.set(outName, outfile);
  return outfile;
}

export function bundleModules(entries, outName) {
  const contents = entries
    .map((e) => `export * as ${e.as} from ${JSON.stringify(path.join(REPO_ROOT, e.path))};`)
    .join('\n');
  return bundleStdin(contents, outName);
}
