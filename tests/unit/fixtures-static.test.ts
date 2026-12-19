import { describe, expect, it } from 'vitest';
import { exitCode } from '../../src/report/report.js';
import { buildFixture, listFixtures, position, wanted } from '../fixtures.js';

/**
 * Static guarantee and policy fixtures (docs/06 J4): every fixture without a page, outside
 * `fixtures/syntax`, in the format of docs/06 §6.1. The closed loop is in tests/render/closed-loop.
 */
const cases = listFixtures('static');

describe('static fixtures', () => {
  it('covers every static rule and every policy rule', () => {
    const codes = new Set(cases.flatMap((f) => f.expected.diagnostics.map((d) => d.code)));
    for (const code of ['VRN400', 'VRN401', 'VRN402', 'VRN405', 'VRN406', 'VRN600', 'VRN601', 'VRN602', 'VRN210', 'VRN211', 'VRN305', 'VRN302', 'VRN303', 'VRN304', 'VRN212']) expect(codes).toContain(code);
  });

  it.each(cases.map((f) => [f.name, f] as const))('%s', (_, fixture) => {
    const diagnostics = buildFixture(fixture.dir);
    expect(diagnostics.map(position)).toEqual(wanted(fixture.expected));
    expect(exitCode(diagnostics)).toBe(fixture.expected.exit);
    for (const d of diagnostics) expect(d.message.length).toBeGreaterThan(20);
  });
});
