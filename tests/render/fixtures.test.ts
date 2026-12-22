import { describe, expect, it } from 'vitest';
import { exitCode } from '../../src/report/report.js';
import { listFixtures, position, wanted } from '../fixtures.js';
import { checkFixture } from './helpers.js';

/** Render fixtures (docs/06 J5): every fixture folder with an index.html. The closed loop is in closed-loop.test.ts. */
const cases = listFixtures('render');

describe.concurrent('render fixtures', { timeout: 120_000 }, () => {
  it('covers the defects of docs/06 J5', () => {
    const codes = cases.flatMap((f) => f.expected.diagnostics.map((d) => d.code));
    for (const code of ['VRN500', 'VRN502', 'VRN503', 'VRN504', 'VRN403']) expect(codes).toContain(code);
  });

  it.each(cases.map((f) => [f.name, f] as const))('%s', async (_, fixture) => {
    const diagnostics = await checkFixture(fixture.dir);
    expect(diagnostics.map(position)).toEqual(wanted(fixture.expected));
    expect(exitCode(diagnostics)).toBe(fixture.expected.exit);
    // A fixture whose first diagnostic has a fix is in the closed loop (closed-loop.test.ts).
    expect(Boolean(fixture.expected.closedLoop)).toBe((diagnostics[0]?.fix.length ?? 0) > 0);
    for (const d of diagnostics.filter((d) => d.code.startsWith('VRN5'))) {
      // Render diagnostics carry where, occurrences, measured and expected (docs/04 §5).
      expect(d.where?.pages).toEqual(['index.html']);
      expect(d.where?.selector.length).toBeGreaterThan(0);
      expect(d.occurrences).toBeGreaterThan(0);
      expect(d.measured).toBeDefined();
      expect(d.expected).toBeDefined();
    }
  });
});
