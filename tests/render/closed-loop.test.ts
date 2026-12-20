import { describe, expect, it } from 'vitest';
import { isUsageError, type Diagnostic } from '../../src/schema/diagnostics.js';
import { applyFix, buildFixture, identity, listFixtures, position, type Fixture } from '../fixtures.js';
import { checkFixture } from './helpers.js';

/**
 * Closed loop of J6 (docs/06 §5 and §6.1): for every fixture marked `closedLoop`, apply every edit
 * of the first fix of the first diagnostic, run the pipeline again (build for syntax and static
 * fixtures, check for render fixtures), and verify that this diagnostic is gone and that no new
 * diagnostic appeared, warnings included: a fix that trades an error for a warning is no fix (R-010).
 * After a usage error (exit 2), the pipeline had stopped: only new errors count, the warnings of the
 * later stages were not computed before.
 */
const all = listFixtures();
const cases = all.filter((f) => f.expected.closedLoop);

const run = (fixture: Fixture, files: Record<string, string> = {}): Promise<Diagnostic[]> | Diagnostic[] =>
  fixture.kind === 'render' ? checkFixture(fixture.dir, files) : buildFixture(fixture.dir, files);

/** Diagnostics of `after` not in `before`; warnings only if `before` went through the whole pipeline. */
function added(before: readonly Diagnostic[], after: readonly Diagnostic[]): Diagnostic[] {
  const known = new Set(before.map(identity));
  const stopped = before.some((d) => d.severity === 'error' && isUsageError(d.code));
  return after.filter((d) => !known.has(identity(d)) && (d.severity === 'error' || !stopped));
}

describe('closed loop', { timeout: 180_000 }, () => {
  it('marks every fixture whose first diagnostic has a fix', async () => {
    // Static and syntax fixtures here; render fixtures are checked in fixtures.test.ts.
    for (const fixture of all.filter((f) => f.kind !== 'render')) {
      const first = buildFixture(fixture.dir)[0];
      expect(Boolean(fixture.expected.closedLoop), fixture.name).toBe(Boolean(first && first.fix.length > 0));
    }
  });

  it('covers every family of fixtures', () => {
    expect(new Set(cases.map((f) => f.kind))).toEqual(new Set(['syntax', 'static', 'render']));
    expect(cases.length).toBeGreaterThanOrEqual(25);
  });

  it.each(cases.map((f) => [f.name, f] as const))('%s', async (_, fixture) => {
    const before = await run(fixture);
    const first = before[0]!;
    const fix = first.fix[0];
    expect(fix, `${first.code} has no fix`).toBeDefined();
    expect(fix!.label.length).toBeGreaterThan(5);
    expect(fix!.edits.length).toBeGreaterThan(0);
    const files = applyFix(fixture.dir, fix!);
    const after = await run(fixture, files);
    const context = JSON.stringify({ fix: fix!.label, files, after: after.map(position) });
    // The diagnostic is gone…
    expect(after.filter((d) => identity(d) === identity(first)).map(position), context).toEqual([]);
    // …and no new diagnostic appeared: error, or warning when the pipeline had not stopped.
    expect(added(before, after).map(position), context).toEqual([]);
  });

  // The other suggestions of docs/04 §4 apply too: `switch at …` for a row, another surface for contrast.
  it.each([
    ['fits/row-overflow-320', 1, /^Replace `row gap m` with `switch at \d+rem gap m`$/],
    ['contrast/muted-on-page-background', 1, /^Add `surface \w+`$/],
  ] as const)('%s, fix %i', async (name, index, label) => {
    const fixture = all.find((f) => f.name === name)!;
    const before = await run(fixture);
    const fix = before[0]!.fix[index]!;
    expect(fix.label).toMatch(label);
    const after = await run(fixture, applyFix(fixture.dir, fix));
    expect(after.filter((d) => identity(d) === identity(before[0]!)).map(position)).toEqual([]);
    expect(added(before, after).map(position)).toEqual([]);
  });
});
