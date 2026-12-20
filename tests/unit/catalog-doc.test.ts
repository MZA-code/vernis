import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../../src/schema/diagnostics.js';

/**
 * The code table of docs/04 §5 is written by hand: it must list exactly the codes of `CATALOG`,
 * with "avertissement" for the warnings and only for them (R-019).
 */
describe('docs/04 §5 catalog', () => {
  const doc = readFileSync(new URL('../../docs/04-compilateur-et-verificateur.md', import.meta.url), 'utf8');
  const rows = doc.split(/\r?\n/).filter((line) => /^\| `VRN\dxx` \|/.test(line));
  const documented = new Map<string, boolean>();
  for (const row of rows) {
    const [, family, , list] = row.split('|').map((cell) => cell.trim());
    const hundred = family!.slice(4, 5);
    for (const entry of list!.split(' · ')) {
      const match = /^(\d{3}) (.*)$/.exec(entry.trim());
      expect(match, entry).not.toBeNull();
      expect(match![1]!.startsWith(hundred), entry).toBe(true);
      documented.set(`VRN${match![1]}`, /\bavertissement\b/.test(match![2]!));
    }
  }

  it('lists every code of CATALOG and no other', () => {
    expect([...documented.keys()].sort()).toEqual(Object.keys(CATALOG).sort());
  });

  it('marks the warnings, and only them', () => {
    const warnings = Object.entries(CATALOG).filter(([, entry]) => entry.severity === 'warning').map(([code]) => code).sort();
    expect([...documented].filter(([, warning]) => warning).map(([code]) => code).sort()).toEqual(warnings);
  });
});
