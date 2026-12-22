import { describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { DEFAULT_CONFIG } from '../../src/config.js';
import { applyEdits } from '../../src/fix/apply.js';
import { sortDiagnostics } from '../../src/report/report.js';
import { identity, position, withReason } from '../fixtures.js';

/**
 * Closed loop on short sources, for the fixes that no fixture folder exercises: the first fix of
 * the first diagnostic applies as is and removes it, without a new error (docs/04 §5).
 */
const run = (source: string) =>
  sortDiagnostics(build({ ...DEFAULT_CONFIG, entry: 'main.vrn' }, { readFile: (path) => (path === 'main.vrn' ? source : undefined) }).diagnostics);

const CASES: [string, string, string][] = [
  ['VRN201', 'scale step typo', 'card { stack gap mm }\n'],
  ['VRN201', 'missing separator', 'card {\n  stack gap m part title { text xl }\n}\n'],
  ['VRN201', 'state typo', 'card { state hovr { lift } }\n'],
  ['VRN201', 'weight typo', 'card { text xl strng }\n'],
  ['VRN300', 'theme value typo', 'theme { mood vivd }\ncard { pad m }\n'],
  ['VRN100', 'hash without space', '#note\ncard { pad m }\n'],
  ['VRN104', 'misspelled unit', 'card { width 16rme }\n'],
  ['VRN104', 'absolute unit', 'card { max 6in }\n'],
  ['VRN208', 'misspelled part', 'card {\n  part title { text xl }\n  variant featured { part titel { text 2xl } }\n}\n'],
  ['VRN203', 'duplicate part', 'card {\n  part title { text xl }\n  part title { text l }\n}\n'],
  ['VRN203', 'duplicate variant', 'card {\n  variant big { pad l }\n  variant big { pad xl }\n}\n'],
  ['VRN102', 'nested unclosed blocks', 'card {\n  part title {\n    text xl\n'],
  ['VRN202', 'missing reason in defaults', 'defaults { ensures { relax tap } }\n'],
  ['VRN400', 'literal text size', 'card { text 13px }\n'],
  ['VRN400', 'literal radius', 'card { radius 7px }\n'],
  ['VRN600', 'policy on text size', 'policy { text only s m l }\ncard { text xl }\n'],
  ['VRN601', 'reserved role', 'policy { color danger only in alert }\ncard { text danger }\n'],
  ['VRN211', 'relax in defaults of a policy rule', 'policy { contrast AA }\ndefaults { ensures { relax contrast "brand colors" } }\n'],
  ['VRN305', 'stricter policy than the theme', 'theme { hue 250 }\npolicy { contrast AAA }\n'],
];

describe('fixes on short sources', () => {
  it.each(CASES)('%s %s', (code, _, source) => {
    const before = run(source);
    const first = before[0]!;
    expect(first.code).toBe(code.replace('VRN202', 'VRN210'));
    expect(first.fix.length, first.message).toBeGreaterThan(0);
    const fixed = applyEdits(source, withReason(first.fix[0]!).edits);
    const after = run(fixed);
    expect(after.filter((d) => identity(d) === identity(first)).map(position), fixed).toEqual([]);
    const known = new Set(before.map(identity));
    expect(after.filter((d) => d.severity === 'error' && !known.has(identity(d))).map(position), fixed).toEqual([]);
  });
});
