import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkSource } from '../../src/resolve/load.js';

/** Every ```vrn block of the specification must parse and validate (docs/06 J1). */
const DOCS = ['docs/02-langage.md', 'docs/03-garanties.md', 'docs/05-sites-existants-et-design-systems.md'];

function vrnBlocks(file: string): { line: number; code: string }[] {
  const text = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
  const blocks: { line: number; code: string }[] = [];
  const re = /^```vrn\r?\n([\s\S]*?)^```/gm;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    blocks.push({ line: text.slice(0, m.index).split('\n').length, code: m[1]! });
  }
  return blocks;
}

describe.each(DOCS)('examples of %s', (file) => {
  const blocks = vrnBlocks(file);

  it('contains vrn examples', () => {
    expect(blocks.length).toBeGreaterThan(0);
  });

  it.each(blocks.map((b) => [b.line, b.code] as const))('block at line %i is valid', (_line, code) => {
    const { diagnostics } = checkSource(code);
    if (code.includes('explore ')) {
      // docs/02 §8: `explore` is described but refused in v0.
      expect(diagnostics.length).toBeGreaterThan(0);
      expect(diagnostics.every((d) => d.code === 'VRN105')).toBe(true);
    } else {
      expect(diagnostics).toEqual([]);
    }
  });
});
