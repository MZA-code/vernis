import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { DEFAULT_CONFIG, parseConfig } from '../../src/config.js';

/**
 * Snapshots of the compiled CSS and map (docs/06 J3 and J7): the two examples, and the ```vrn
 * examples of docs 02 and 05. Examples using `explore` (v1) are left out; those using `theme from`
 * compile in integrate mode against tests/data/design-tokens.json. Update with
 * `npx vitest run tests/unit/snapshots.test.ts -u` and review the diff.
 */
const DOCS = ['docs/02-langage.md', 'docs/05-sites-existants-et-design-systems.md'];

function vrnBlocks(file: string): { name: string; code: string }[] {
  const text = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
  const blocks: { name: string; code: string }[] = [];
  const re = /^```vrn\r?\n([\s\S]*?)^```/gm;
  let index = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    index++;
    const code = m[1]!;
    if (code.includes('explore ')) continue;
    blocks.push({ name: `${file.slice(5, 7)}-example-${index}`, code });
  }
  return blocks;
}

const TOKENS = readFileSync(new URL('../data/design-tokens.json', import.meta.url), 'utf8');

function compileSource(code: string) {
  const mode = /^theme from /m.test(code) ? 'integrate' : 'create';
  const files: Record<string, string> = { 'main.vrn': code, 'design-tokens.json': TOKENS };
  const result = build({ ...DEFAULT_CONFIG, entry: 'main.vrn', mode }, { readFile: (path) => files[path] });
  // VRN406 (raw CSS used) is an expected warning.
  expect(result.diagnostics.filter((d) => d.code !== 'VRN406')).toEqual([]);
  return result;
}

describe.each(DOCS)('snapshots of %s', (file) => {
  it.each(vrnBlocks(file).map((b) => [b.name, b.code] as const))('%s', async (name, code) => {
    const { css, map } = compileSource(code);
    await expect(css).toMatchFileSnapshot(`__snapshots__/docs/${name}.css`);
    await expect(`${JSON.stringify(map, null, 2)}\n`).toMatchFileSnapshot(`__snapshots__/docs/${name}.map.json`);
  });
});

describe.each(['landing', 'ds-integration'])('snapshot of examples/%s', (example) => {
  it('compiles to the recorded CSS and map, twice to the same bytes', async () => {
    const root = new URL(`../../examples/${example}/`, import.meta.url);
    const { config } = parseConfig(readFileSync(new URL('vernis.config.json', root), 'utf8'));
    expect(config).toBeDefined();
    const compile = () => build(config!, { readFile: (path) => readFileSync(new URL(path, root), 'utf8') });
    const result = compile();
    expect(result.diagnostics).toEqual([]);
    expect(compile().css).toBe(result.css);
    await expect(result.css).toMatchFileSnapshot(`__snapshots__/${example}/vernis.css`);
    await expect(`${JSON.stringify(result.map, null, 2)}\n`).toMatchFileSnapshot(`__snapshots__/${example}/vernis.map.json`);
  });
});
