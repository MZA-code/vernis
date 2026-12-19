import { describe, expect, it } from 'vitest';
import { exitCode } from '../../src/report/report.js';
import { buildFixture, listFixtures, position, wanted } from '../fixtures.js';

/** The 15 invalid files of J1 (docs/06 §6.2), in the fixture format of docs/06 §6.1. */
const cases = listFixtures('syntax');

describe('syntax fixtures', () => {
  it('has the 15 cases of docs/06 §6.2', () => {
    expect(cases).toHaveLength(15);
  });

  it.each(cases.map((f) => [f.name, f] as const))('%s', (_, fixture) => {
    const diagnostics = buildFixture(fixture.dir);
    expect(diagnostics.map(position)).toEqual(wanted(fixture.expected));
    expect(exitCode(diagnostics)).toBe(fixture.expected.exit);
    // Every diagnostic carries a message for the agent.
    for (const d of diagnostics) expect(d.message.length).toBeGreaterThan(10);
  });
});
