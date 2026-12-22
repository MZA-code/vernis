import { describe, expect, it } from 'vitest';
import { buildFixture } from '../fixtures.js';
import { all, cases, closedLoop } from './closed-loop.js';

describe.concurrent('closed loop (1/2)', { timeout: 180_000 }, () => {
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

  closedLoop(0);
});
