import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { DEFAULT_CONFIG, parseConfig } from '../../src/config.js';

/**
 * Snapshots of the compiled CSS and map (docs/06 J3): the landing example, and the ```vrn examples
 * of docs 02 and 05 that compile in creation mode. Examples using `explore` (v1) or `theme from`
 * (milestone J7) are left out. Update with `npx vitest run tests/unit/snapshots.test.ts -u` and
 * review the diff.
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
    if (code.includes('explore ') || /^theme from /m.test(code)) continue;
    blocks.push({ name: `${file.slice(5, 7)}-example-${index}`, code });
  }
  return blocks;
}

function compileSource(code: string) {
  const result = build({ ...DEFAULT_CONFIG, entry: 'main.vrn' }, { readFile: (path) => (path === 'main.vrn' ? code : undefined) });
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

describe('snapshot of examples/landing', () => {
  it('compiles to the recorded CSS and map', async () => {
    const root = new URL('../../examples/landing/', import.meta.url);
    const { config } = parseConfig(readFileSync(new URL('vernis.config.json', root), 'utf8'));
    expect(config).toBeDefined();
    const result = build(config!, { readFile: (path) => readFileSync(new URL(path, root), 'utf8') });
    expect(result.diagnostics).toEqual([]);
    await expect(result.css).toMatchFileSnapshot('__snapshots__/landing/vernis.css');
    await expect(`${JSON.stringify(result.map, null, 2)}\n`).toMatchFileSnapshot('__snapshots__/landing/vernis.map.json');
  });
});
