#!/usr/bin/env node
// Cross-OS determinism check (docs/06 §10): the CSS and map must be byte-identical on Windows,
// macOS and Linux.
//
//   node scripts/determinism.mjs [--out <manifest.json>]
//     Builds both examples with the compiled CLI (dist/cli.js), plain and --minify. Fails if the
//     plain output differs from the committed snapshots, contains CR or a backslash in the map,
//     or if two builds of the same input differ. Writes a manifest of SHA-256 hashes.
//
//   node scripts/determinism.mjs --compare <manifest.json>...
//     Fails unless all manifests (one per OS) have the same hashes.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const EXAMPLES = ['landing', 'ds-integration'];
const OUTPUTS = ['vernis.css', 'vernis.map.json'];

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const errors = [];

function build(example, minify) {
  const args = ['dist/cli.js', 'build', '--config', `examples/${example}/vernis.config.json`];
  if (minify) args.push('--minify');
  execFileSync(process.execPath, args, { cwd: root, stdio: 'pipe' });
  return Object.fromEntries(OUTPUTS.map((name) => [name, readFileSync(`${root}examples/${example}/dist/${name}`)]));
}

function check() {
  const manifest = { platform: process.platform, node: process.version, files: {} };
  for (const example of EXAMPLES) {
    for (const minify of [false, true]) {
      const first = build(example, minify);
      const second = build(example, minify);
      for (const name of OUTPUTS) {
        const key = `${example}/${minify ? 'min/' : ''}${name}`;
        const bytes = first[name];
        manifest.files[key] = sha256(bytes);
        if (!bytes.equals(second[name])) errors.push(`${key}: two builds differ`);
        if (bytes.includes(0x0d)) errors.push(`${key}: contains CR`);
        if (name.endsWith('.json') && bytes.includes(0x5c)) errors.push(`${key}: contains a backslash`);
        if (!minify) {
          const snapshot = readFileSync(`${root}tests/unit/__snapshots__/${example}/${name}`);
          if (!bytes.equals(snapshot)) errors.push(`${key}: differs from tests/unit/__snapshots__/${example}/${name}`);
        }
      }
    }
    build(example, false); // leave the plain output in place
  }
  const out = process.argv[process.argv.indexOf('--out') + 1];
  if (process.argv.includes('--out') && out) writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(JSON.stringify(manifest, null, 2));
}

function compare(paths) {
  if (paths.length < 2) errors.push(`expected at least 2 manifests, got ${paths.length}`);
  const manifests = paths.map((path) => JSON.parse(readFileSync(path, 'utf8')));
  const [reference, ...others] = manifests;
  for (const other of others) {
    const keys = new Set([...Object.keys(reference.files), ...Object.keys(other.files)]);
    for (const key of keys) {
      if (reference.files[key] !== other.files[key]) {
        errors.push(`${key}: ${reference.platform} ${reference.files[key] ?? 'missing'} != ${other.platform} ${other.files[key] ?? 'missing'}`);
      }
    }
  }
  if (errors.length === 0) console.log(`identical on ${manifests.map((m) => m.platform).join(', ')} (${Object.keys(reference.files).length} files)`);
}

const compareAt = process.argv.indexOf('--compare');
if (compareAt >= 0) compare(process.argv.slice(compareAt + 1));
else check();

if (errors.length > 0) {
  for (const error of errors) console.error(`error: ${error}`);
  process.exit(1);
}
